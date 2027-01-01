// Match a picture, T2 Build (design, "Match a picture"): a picture of a part's texture made into that
// part's layered material. The picture is matched (matchPicture, T1), each region takes its chosen surface
// (the caller's, else the best), the regions become the layers' masks (a texture laid out for the mesh, such
// as Tripo's, so its UVs place them), a color no preset has close is made on a copy of the surface (New
// colors), and layerPart writes the setup, the mask set, its .mi and the part's entry. The result is baked
// as View in 3D draws it and compared with the picture, region by region.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import { bakeColor, bakeNormal, loadSurfaceTextures } from "./bake";
import type { BridgeClient } from "./bridgeClient";
import { toLab, type Rgb } from "./colors";
import { importMaskSet } from "./importImage";
import { dropOwnTemplate, findTemplate, type Library, type Progress } from "./library";
import { composeMaterial } from "./compose";
import { DefaultMicroblend } from "./edit";
import { bumpsFor, extraBumps, lookDistance, UncoveredLabel, WearColor, lookOf, matchPicture, ReliefSeen, type DetailLook, type LabelMap, type MatchRegion, type MatchRequest, type MatchResult } from "./match";
import { loadMicroblends, readMicroblend } from "./microblend";
import { readPng, writePng } from "./maps";
import { imageAsPng } from "./material";
import { colorOrNew, ownSurfaceFiles, ownSurfacePath, SameColor } from "./newColor";
import { writeSurface } from "./newSurface";
import { regionPatch, type Patch } from "./patch";
import { MaskSize } from "./masks";
import { openSetup, withSetup } from "./openSetup";
import { layeredFileName, layerPart, partFolder, partTile, partUsed, useSurface, type LayerPartResult, type PartLayer } from "./parts";
import { onDisk } from "./project";

export interface RegionChoice {
  /** The region, 1 for the largest (as matchPicture numbers them, from 1). */
  region: number;
  /** The surface: a game path from the match, or words. Not with `make`. */
  surface?: string;
  /**
   * A surface made from this region of the picture (writeSurface, on its largest piece), for when no game surface looks
   * like it. Its colors are the picture's own, so `color` is not used. Only for a picture laid out for the part.
   */
  make?: boolean;
  /** A preset's name, words or #rrggbb. Default: the match's color for that region on that surface. */
  color?: string;
  roughness?: string;
  metal?: string;
  bumps?: string;
}

export interface BuildRequest extends MatchRequest {
  /** The mesh's game path (its copy in the project, or in a Desk entry's folder). */
  mesh: string;
  /** The part: the material entry it uses now. */
  part: string;
  /** On the part itself, in every appearance that uses it. Else a new appearance (`appearance`, copied from `from`). */
  onPart?: boolean;
  appearance?: string;
  from?: string;
  /** Per region, a surface other than the best; regions not named take the best. */
  choices?: RegionChoice[];
  /** Make a color no preset has close on a copy of the surface (New colors). Default true. */
  newColors?: boolean;
  /** How many times each surface repeats across the part's UV square. Default: from the part's size. */
  tile?: number;
  /**
   * Surfaces to try per region, 1 to 4 (default 1: the best only). Above 1, a region that comes out far from
   * the picture tries its next candidates and keeps the closest; each try writes and bakes again (seconds each).
   */
  tries?: number;
  /**
   * mesh (default): the picture is laid out for the part's UVs (a Tripo part's texture), so its regions
   * become masks. tile: a picture that repeats (a photo of a surface): the regions above the base are
   * scattered by the game microblend whose pattern looks most like the region's, at the region's share, as
   * Compose does; not compared with the picture, which is not in the part's UV space.
   */
  layout?: "mesh" | "tile";
}

export interface BuiltLayer {
  index: number;
  region: number;
  share: number;
  surface: string;
  color?: string;
  /** The color was made on a copy of the surface. */
  newColor?: boolean;
  /** The surface was made from the picture (writeSurface); it repeats at the picture's own scale. */
  made?: boolean;
  /** With layout tile: the microblend that scatters the layer. */
  microblend?: string;
}

export interface BuildResult extends LayerPartResult {
  match: MatchResult;
  mask: string;
  layerList: BuiltLayer[];
  /**
   * How far the bake is from the picture, as mean OKLab distance (under 0.02 looks the same, over 0.1 clearly differs):
   * overall and per region. `color`: how far apart the two mean colors are, the grain aside. With `normal`, `bumps`: the
   * tilt the surface adds, and the tilt the part calls for (degrees; 0 on a flat part).
   */
  difference?: { overall: number; regions: RegionDifference[] };
  /** The bake (View in 3D's color map) and a picture of the original beside it, in the cache. */
  bake?: string;
  compare?: string;
}

export interface RegionDifference { region: number; distance: number; color: number; bumps?: { added: number; wanted: number } }

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Unused pixels (-1) take the region of the nearest used pixel, so a mask has no holes along the islands' edges. */
function fillLabels(labels: Int16Array, w: number, h: number): Int16Array {
  // Used, but in no region the caller gave: the base's.
  const out = Int16Array.from(labels, (l) => (l === UncoveredLabel ? 0 : l));
  let frontier: number[] = [];
  for (let i = 0; i < out.length; i++) if (out[i] >= 0) frontier.push(i);
  if (!frontier.length) return out.fill(0);
  while (frontier.length) {
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % w, y = (i - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (out[j] < 0) { out[j] = out[i]; next.push(j); }
      }
    }
    frontier = next;
  }
  return out;
}

/**
 * The label map for cutting a surface's piece: a picture often goes on where the part shows nothing of it, and that is
 * as good to cut from, so those pixels take the region nearest in color. Not its padding: black, see-through, or one
 * even color (a generated model's texture is empty there).
 */
function spreadLabels(picture: { width: number; height: number; data: Uint8Array }, map: LabelMap, regions: MatchRegion[]): Int16Array {
  const { width: w, height: h } = map, labs = regions.map((r) => toLab(r.color.rgb));
  const at = (x: number, y: number) => (Math.min(picture.height - 1, Math.floor(((y + 0.5) * picture.height) / h)) * picture.width + Math.min(picture.width - 1, Math.floor(((x + 0.5) * picture.width) / w))) * 4;
  return Int16Array.from(map.labels, (l, i) => {
    if (l !== -1) return l;
    const x = i % w, y = (i - x) / w, o = at(x, y), d = picture.data;
    if (d[o + 3] < 128 || (d[o] <= 6 && d[o + 1] <= 6 && d[o + 2] <= 6)) return -1;
    const near = [[-4, 0], [4, 0], [0, -4], [0, 4]].map(([dx, dy]) => at(Math.max(0, Math.min(w - 1, x + dx)), Math.max(0, Math.min(h - 1, y + dy))));
    if (near.every((p) => d[p] === d[o] && d[p + 1] === d[o + 1] && d[p + 2] === d[o + 2])) return -1;
    const lab = toLab([d[o] / 255, d[o + 1] / 255, d[o + 2] / 255]);
    let best = -1, bd = Infinity;
    labs.forEach((c, j) => { const e = Math.hypot(lab[0] - c[0], lab[1] - c[1], lab[2] - c[2]); if (e < bd) { bd = e; best = j; } });
    return best;
  });
}

/** The label map for the caller's masks: where the picture is said not to be used but a mask covers it, that mask's region (a used mask is often coarser than they are). */
function coveredLabels(masks: Uint8Array[], labels: Int16Array): Int16Array {
  return Int16Array.from(labels, (l, i) => {
    if (l !== -1) return l;
    for (let j = masks.length - 1; j >= 0; j--) if (masks[j][i] >= 128) return j;
    return -1;
  });
}

/** A region's mask as the caller gave it, fades and all; where no mask covers the padding, reaching past the islands' edges as fillLabels does. */
function givenMaskPng(given: Uint8Array, labels: Int16Array, filled: Int16Array, w: number, h: number, region: number): Buffer {
  const png = new PNG({ width: w, height: h });
  for (let i = 0; i < w * h; i++) {
    const g = labels[i] === -1 ? (filled[i] === region ? 255 : 0) : given[i];
    png.data.set([g, g, g, 255], i * 4);
  }
  return PNG.sync.write(png);
}

/** A layer's mask: white where `region` is, its edge softened by half a pixel or so, not stair-stepped, with single pixels still showing.
 * It reaches two pixels under the regions of the layers above it, so where two soft edges meet the base does not show between them. */
function maskPng(labels: Int16Array, w: number, h: number, region: number | "all"): Buffer {
  const v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = region === "all" || labels[i] === region ? 1 : 0;
  if (region !== "all") for (let round = 0; round < 2; round++) {
    const grow: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (v[i] || labels[i] <= region) continue;
      if ((x && v[i - 1]) || (x < w - 1 && v[i + 1]) || (y && v[i - w]) || (y < h - 1 && v[i + w])) grow.push(i);
    }
    for (const i of grow) v[i] = 1;
  }
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const weight = (dx ? 1 : 4) * (dy ? 1 : 4);
      s += v[ny * w + nx] * weight; n += weight;
    }
    const g = Math.round((s / n) * 255);
    png.data.set([g, g, g, 255], (y * w + x) * 4);
  }
  return PNG.sync.write(png);
}

/** The picture scaled to w × h (nearest pixel), as screen RGB 0 to 1. */
async function scaled(bridge: BridgeClient, file: string, w: number, h: number): Promise<{ rgb: Float32Array }> {
  const src = PNG.sync.read(await imageAsPng(bridge, fs.readFileSync(file), path.extname(file) || ".png"));
  const rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(src.width - 1, Math.floor((x * src.width) / w)), sy = Math.min(src.height - 1, Math.floor((y * src.height) / h));
    for (let k = 0; k < 3; k++) rgb[(y * w + x) * 3 + k] = src.data[(sy * src.width + sx) * 4 + k] / 255;
  }
  return { rgb };
}

/**
 * Builds a part's layered material from a picture of its texture (design, "Match a picture", T2). `archive`
 * is the project's (or the Desk entry's) source\archive; `folder` where the files go.
 */
export async function buildFromPicture(bridge: BridgeClient, lib: Library, dir: string, archive: string, req: BuildRequest, folder = partFolder(req.mesh), progress: Progress = () => undefined): Promise<BuildResult> {
  if (!req.onPart && !req.appearance?.trim()) throw new Error("EDGEmat: name the new appearance, or pass onPart to change the part itself.");
  // The tiling the part will wear, read once: the match compares each surface's detail at that size (#36). Not for a
  // picture that repeats, which is not laid out on the part.
  const laidOut = req.layout !== "tile";
  for (const c of req.choices ?? []) {
    if (!c.make && !c.surface) throw new Error(`EDGEmat: the choice for region ${c.region} names no surface.`);
    if (c.make && !laidOut) throw new Error("EDGEmat: one region of a picture that repeats cannot be made a surface: make one of the whole picture (writeSurface; mat_surface) and put it on the part.");
  }
  const own = req.tile === undefined && laidOut ? await partTile(bridge, archive, req.mesh, req.part) : undefined;
  if (own?.known) req = { ...req, tile: own.tile };
  // Only the texels the part shows: a generated model's texture is often half empty, and the empty part is no material.
  const shown = laidOut && !req.used ? await partUsed(bridge, dir, archive, req.mesh, req.part) : undefined;
  if (shown) req = { ...req, used: shown.file };
  const match = await matchPicture(bridge, lib, dir, { ...req, tile: laidOut ? req.tile : undefined, labels: true, pictures: false }, progress);
  if (own?.known) match.notes.push(own.note);
  if (shown) match.notes.push(`The part shows ${Math.round(shown.share * 100)}% of the picture (its UVs): only that was matched and compared.`);
  const map = match.labelMap!;
  delete match.labelMap;
  // The pieces surfaces are made from, cut before anything is written: a region with none large enough stops here.
  const patches = new Map<number, Patch>();
  const makes = (req.choices ?? []).filter((c) => c.make && match.regions[c.region - 1]);
  if (makes.length) {
    const picture = readPng(await imageAsPng(bridge, fs.readFileSync(req.file), path.extname(req.file) || ".png"));
    const labels = spreadLabels(picture, map, match.regions);
    for (const c of makes) {
      const r = match.regions[c.region - 1], patch = regionPatch(picture, labels, map.width, map.height, r.index, r.color.rgb);
      if (!patch) throw new Error(`EDGEmat: region ${c.region} (${r.color.plain}) lies in no piece of the picture large enough to make a surface from. Choose a game surface for it.`);
      patches.set(c.region, patch);
    }
  }
  // The surface copies this build adds to the project, so those of a try that is not kept can go again.
  const made = new Set<string>();
  let best = await buildOnce(bridge, lib, dir, archive, req, folder, progress, match, map, made, patches);
  const tries = Math.max(1, Math.min(4, Math.round(req.tries ?? 1)));
  if (tries === 1 || !best.difference || match.regions.length < 1) return best;

  // The search: each region that came out far from the picture (and that the caller did not choose) tries its
  // next candidates, one at a time, the rest as they are; a candidate stays when its region comes out closer.
  const chosen = new Map<number, RegionChoice>((req.choices ?? []).map((c) => [c.region, c]));
  const fixed = new Set(chosen.keys());
  const surfaceOf = (region: number) => chosen.get(region)?.surface ?? match.regions[region - 1].candidates[0].surface;
  const tried: string[] = [];
  let last = best;
  // Bumps the part lacks count as color does: clearly bumpier is as far as a color clearly off.
  // Wear by its mean color: a real rust's grain is never the painted one's, pixel by pixel.
  const offOf = (d: RegionDifference) => (match.regions[d.region - 1]?.kind === "wear" ? d.color : d.distance) + (d.bumps ? 0.1 * extraBumps(d.bumps.added, d.bumps.wanted) : 0);
  const far = best.difference.regions.filter((r) => offOf(r) > FarRegion && !fixed.has(r.region)).sort((a, b) => offOf(b) - offOf(a));
  for (const { region } of far) {
    const r = match.regions[region - 1];
    let bestDistance = offOf(best.difference!.regions[region - 1]);
    // Without the part's normal map the comparison is color only, so it cannot tell that a candidate brings raised shapes: none that has more than the first's.
    const reliefNow = r.candidates.find((c) => c.surface === surfaceOf(region))?.relief ?? 0;
    for (const alt of r.candidates.filter((c) => c.surface !== surfaceOf(region) && c.relief <= Math.max(ReliefSeen, reliefNow)).slice(0, tries - 1)) {
      progress(`Region ${region}: trying ${alt.title}`);
      const attempt = await buildOnce(bridge, lib, dir, archive, { ...req, choices: [...[...chosen.values()].filter((c) => c.region !== region), { region, surface: alt.surface }] }, folder, () => undefined, match, map, made, patches);
      last = attempt;
      const at = attempt.difference?.regions[region - 1], d = at && r3(offOf(at));
      tried.push(`region ${region}: ${alt.title} ${d ?? "?"}`);
      if (d !== undefined && d < bestDistance) {
        bestDistance = d;
        best = attempt;
        chosen.set(region, { region, surface: alt.surface });
      }
    }
  }
  // The files on disk are the last attempt's: write the best again when it was not the last.
  if (last !== best) best = await buildOnce(bridge, lib, dir, archive, { ...req, choices: [...chosen.values()] }, folder, () => undefined, match, map, made, patches);
  dropUnused(archive, made, best);
  if (tried.length) best.notes.push(`Tried other surfaces where a region came out far from the picture (over ${FarRegion}): ${tried.join("; ")}.`);
  progress("Done");
  return best;
}

/** Deletes the surface copies made for tries that were not kept. Only files this build made: a copy the project had before is never in `made`. */
function dropUnused(archive: string, made: Set<string>, kept: BuildResult): void {
  const used = new Set(kept.layerList.map((l) => l.surface.toLowerCase()));
  for (const surface of made) {
    if (used.has(surface.toLowerCase())) continue;
    const file = onDisk(archive, surface);
    fs.rmSync(file, { force: true });
    dropOwnTemplate(surface);
    // The folders made for it, up to the project's own, while they are empty.
    for (let d = path.dirname(file); d.length > archive.length && !fs.readdirSync(d).length; d = path.dirname(d)) fs.rmdirSync(d);
  }
}

/** A region this far from the picture (mean OKLab distance) tries other candidates when `tries` allows (**unverified** threshold). */
const FarRegion = 0.06;

/** One build: each region's surface, the masks, the material, and its bake against the picture. */
async function buildOnce(bridge: BridgeClient, lib: Library, dir: string, archive: string, req: BuildRequest, folder: string, progress: Progress, match: MatchResult, map: LabelMap, made: Set<string>, patches: Map<number, Patch>): Promise<BuildResult> {
  const notes: string[] = [];
  const regions: MatchRegion[] = match.regions;

  // Each region's surface: the caller's choice, else the best candidate.
  progress("Choosing a surface per region");
  const layers: (PartLayer & { region: number; share: number; newColor?: boolean; made?: boolean })[] = [];
  // A surface of the caller's that the match did not list: its bumps to the part's too.
  const ownBumps = (r: MatchRegion, surface: string) => {
    const t = r.bumps && findTemplate(lib, surface);
    return t && bumpsFor(dir, t, r.bumps!);
  };
  for (const r of regions) {
    const pick = req.choices?.find((c) => c.region === r.index + 1);
    if (pick?.make) {
      const s = await madeFrom(bridge, lib, dir, archive, req, patches.get(r.index + 1)!, r);
      notes.push(`Region ${r.index + 1}: a surface made from the picture, ${s.surface}, repeating ${s.tile} times across it.`);
      layers.push({ region: r.index + 1, share: r.share, surface: s.surface, made: true, roughness: pick.roughness ?? s.roughness, metal: pick.metal, bumps: pick.bumps ?? s.bumps, tile: s.tile });
      continue;
    }
    const best = r.candidates[0];
    const fromMatch = pick ? r.candidates.find((c) => c.surface.toLowerCase() === pick.surface!.toLowerCase()) : best;
    const surface = pick?.surface ?? best.surface;
    if (r.ownPattern && fromMatch) notes.push(`Region ${r.index + 1}: its pattern is not on ${fromMatch.title}, nor on any surface listed for it: the color matches, the pattern is missing. A surface made from the picture has it (a choice with make).`);
    // The color: the caller's; else the match's preset for that surface when one is close; else the region's own color.
    const preset = fromMatch && !fromMatch.newColor ? fromMatch.color.name : undefined;
    const color = pick?.color ?? preset ?? r.color.hex;
    const shine = { roughness: pick?.roughness ?? fromMatch?.roughness?.name, metal: pick?.metal ?? fromMatch?.metal?.name, bumps: pick?.bumps ?? fromMatch?.bumps?.name ?? ownBumps(r, surface), tile: req.tile };
    if (color !== preset && req.newColors !== false) {
      // A color in words or hex: the surface's own when one is close, else made on a copy (New colors).
      const copy = ownSurfacePath(surface), had = fs.existsSync(onDisk(archive, copy));
      const c = await colorOrNew(bridge, lib, dir, archive, surface, color, r.kind === "wear" ? WearColor : SameColor);
      if (c.added && !had) made.add(copy);
      notes.push(...c.notes.map((n) => `Region ${r.index + 1}: ${n}`));
      layers.push({ region: r.index + 1, share: r.share, surface: c.surface, color: c.color, ...(c.added ? { newColor: true } : {}), ...shine });
    } else {
      layers.push({ region: r.index + 1, share: r.share, surface, color, ...shine });
    }
  }

  // One region: one surface on the part (useSurface's one-layer setup), no mask set of our own.
  if (layers.length === 1) {
    if (!req.onPart) throw new Error(`EDGEmat: ${req.given ? "one region was given" : "the picture reads as one material"}, so there is nothing to layer: put it on the part itself (onPart), or use mat_apply's surface.`);
    progress("Writing the material");
    const l = layers[0];
    const one = await useSurface(bridge, lib, archive, req.mesh, req.part, { surface: l.surface, color: l.color, roughness: l.roughness, metal: l.metal, bumps: l.bumps, tile: l.tile }, folder, dir);
    const single: BuildResult = {
      written: one.written, setup: one.setup ?? "", mi: one.mi, materialEntry: req.part, match, mask: "",
      layerList: [{ index: 0, region: 1, share: r3(l.share), surface: l.surface, ...(l.color ? { color: l.color } : {}), ...(l.newColor ? { newColor: true } : {}), ...(l.made ? { made: true } : {}) }],
      notes: [...match.notes, ...notes, ...one.notes, `${req.given ? "One region given" : "The picture reads as one material"}: one surface on the part, no layers.`],
    };
    await compare(bridge, lib, dir, archive, req, single, map, regions.length, layers.map((x) => x.surface));
    progress("Done");
    return single;
  }

  // A picture that repeats: Compose, each layer above the base scattered by a microblend at its region's share.
  if (req.layout === "tile") {
    progress("Choosing a microblend per layer");
    const picked = await microblendsFor(bridge, lib, dir, map, regions.length);
    progress("Writing the material");
    const raw = path.join(path.dirname(archive), "raw");
    const strip = (l: (typeof layers)[number]): PartLayer => ({ surface: l.surface, color: l.color, roughness: l.roughness, metal: l.metal, bumps: l.bumps, tile: l.tile });
    const c = await composeMaterial(bridge, lib, dir, archive, raw, {
      mesh: req.mesh, part: req.part, appearance: req.appearance, onPart: req.onPart, from: req.from, newColors: false,
      base: strip(layers[0]), layers: layers.slice(1).map((l, i) => ({ ...strip(l), coverage: l.share, microblend: picked[i] })),
    }, folder);
    progress("Done");
    return {
      written: c.written, setup: c.setup, mi: c.mi, materialEntry: c.materialEntry, ...(c.appearance ? { appearance: c.appearance } : {}), match, mask: c.mask,
      layerList: layers.map((l, index) => ({ index, region: l.region, share: r3(l.share), surface: l.surface, ...(l.color ? { color: l.color } : {}), ...(l.newColor ? { newColor: true } : {}), ...(index ? { microblend: picked[index - 1] } : {}) })),
      notes: [...match.notes, ...notes, ...c.notes, "A picture that repeats: the layers above the base are scattered by microblends at their regions' shares, and the result is not compared with the picture (it is not in the part's UV space)."],
    };
  }

  // The masks: layer 0 (the largest region) everywhere, each layer above where its region is.
  progress("Writing the masks");
  const labels = map.masks ? coveredLabels(map.masks, map.labels) : map.labels;
  const filled = fillLabels(labels, map.width, map.height);
  const pngs = [maskPng(filled, map.width, map.height, "all"), ...regions.slice(1).map((_, i) => (map.masks ? givenMaskPng(map.masks[i + 1], labels, filled, map.width, map.height, i + 1) : maskPng(filled, map.width, map.height, i + 1)))];
  const mask = `${folder}\\${layeredFileName(req.part, req.onPart ? undefined : req.appearance)}.mlmask`;
  await importMaskSet(bridge, pngs, onDisk(archive, mask));

  progress("Writing the material");
  const strip = (l: (typeof layers)[number]): PartLayer => ({ surface: l.surface, color: l.color, roughness: l.roughness, metal: l.metal, bumps: l.bumps, tile: l.tile });
  const r = await layerPart(bridge, lib, archive, { mesh: req.mesh, part: req.part, appearance: req.appearance, onPart: req.onPart, from: req.from, base: strip(layers[0]), layers: layers.slice(1).map(strip), mask }, folder);
  const copies = layers.flatMap((l) => ownSurfaceFiles(archive, l.surface));
  const result: BuildResult = {
    ...r,
    written: [...new Set([mask, ...r.written, ...copies])],
    match,
    mask,
    layerList: layers.map((l, index) => ({ index, region: l.region, share: r3(l.share), surface: l.surface, ...(l.color ? { color: l.color } : {}), ...(l.newColor ? { newColor: true } : {}), ...(l.made ? { made: true } : {}) })),
    notes: [...match.notes, ...notes, ...r.notes],
  };

  progress("Comparing the bake with the picture");
  await compare(bridge, lib, dir, archive, req, result, map, regions.length, layers.map((l) => l.surface));
  progress("Done");
  return result;
}

/** A region's surface made from its own piece of the picture, with the finish the model gives and, with the part's normal map, the bumps the part calls for. */
async function madeFrom(bridge: BridgeClient, lib: Library, dir: string, archive: string, req: BuildRequest, patch: Patch, r: MatchRegion): Promise<{ surface: string; tile: number; roughness?: string; bumps?: string }> {
  const s = await writeSurface(bridge, archive, { name: `${path.basename(req.file, path.extname(req.file)).replace(/^own-|_d\d*$/gi, "")} ${r.color.plain}`, image: writePng(patch.image), metal: (req.metal ?? 0) >= 0.5, made: { file: req.file } });
  await loadSurfaceTextures(bridge, lib, dir, [s.surface]);
  const tens = req.roughness === undefined ? undefined : Math.max(1, Math.min(9, Math.round(req.roughness * 10))) * 10;
  return { surface: s.surface, tile: Math.round((1 / patch.share) * 100) / 100, ...(tens ? { roughness: `rough_${tens}` } : {}), ...(r.bumps ? { bumps: bumpsFor(dir, s.template, r.bumps) } : {}) };
}

/** Each game microblend's pattern, measured as a picture's detail is (lookOf on its alpha, at most 128 a side); cached for the session. */
const microblendLooks = new Map<string, DetailLook | null>();

/**
 * For each region above the first, the microblend whose pattern looks most like the way that region lies in
 * the picture (its mask's detail: how strong, how fine, which way). **Unverified** that this picks what a
 * modder would.
 */
async function microblendsFor(bridge: BridgeClient, lib: Library, dir: string, map: LabelMap, regionCount: number): Promise<string[]> {
  const paths = lib.microblends.map((m) => m.path).filter((p) => p.toLowerCase() !== DefaultMicroblend.toLowerCase());
  await loadMicroblends(bridge, dir, paths.filter((p) => !microblendLooks.has(p)));
  for (const p of paths) {
    if (microblendLooks.has(p)) continue;
    const m = readMicroblend(dir, p);
    if (!m || m.size <= 1) { microblendLooks.set(p, null); continue; }
    const step = Math.max(1, Math.ceil(m.size / 128)), s = Math.floor(m.size / step);
    const v = new Float32Array(s * s);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      let sum = 0;
      for (let dy = 0; dy < step; dy++) for (let dx = 0; dx < step; dx++) sum += m.alpha[(y * step + dy) * m.size + x * step + dx];
      v[y * s + x] = sum / (step * step) / 255;
    }
    microblendLooks.set(p, lookOf(v, s, s, undefined, true));
  }
  const used = Uint8Array.from(map.labels, (l) => (l >= 0 ? 1 : 0));
  const out: string[] = [];
  for (let region = 1; region < regionCount; region++) {
    const mine = Float32Array.from(map.labels, (l) => (l === region ? 1 : 0));
    const look = lookOf(mine, map.width, map.height, used, false);
    let best = "", bd = Infinity;
    for (const p of paths) {
      const ml = microblendLooks.get(p);
      if (!ml) continue;
      const d = lookDistance(look, ml);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best) throw new Error("EDGEmat: no microblend could be read from the game to scatter the layers.");
    out.push(best);
  }
  return out;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** A white mask in the cache, for baking a one-surface setup. */
function allOver(dir: string): string {
  const file = path.join(dir, "match", "all-over.png");
  if (!fs.existsSync(file)) {
    const png = new PNG({ width: MaskSize, height: MaskSize });
    png.data.fill(255);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, PNG.sync.write(png));
  }
  return file;
}

/** The bake against the picture: View in 3D's color map in the mesh's UV space, as the picture is. Fills result.difference, bake and compare. */
async function compare(bridge: BridgeClient, lib: Library, dir: string, archive: string, req: BuildRequest, result: BuildResult, map: LabelMap, regionCount: number, surfaces: string[]): Promise<void> {
  try {
    await loadSurfaceTextures(bridge, lib, dir, surfaces);
    let opened = await openSetup(bridge, lib, dir, { file: onDisk(archive, result.setup) }, result.mask || undefined);
    // One surface on the part has no mask set: it covers everything.
    if (!result.mask) opened = withSetup({ ...opened, masks: { source: { file: allOver(dir) }, name: "all over", count: 1, files: [allOver(dir)] } }, opened.setup, lib, dir);
    const bakedFile = bakeColor(opened, lib, dir);
    if (bakedFile) {
      const baked = PNG.sync.read(fs.readFileSync(bakedFile));
      const w = map.width, h = map.height;
      const pic = await scaled(bridge, req.file, w, h);
      const sums = Array.from({ length: regionCount }, () => ({ d: 0, n: 0, p: [0, 0, 0], b: [0, 0, 0], s: 0 }));
      const bumpsFile = req.normal ? bakeNormal(opened, lib, dir) : undefined;
      const bumps = bumpsFile ? PNG.sync.read(fs.readFileSync(bumpsFile)) : undefined;
      let all = 0, count = 0;
      const side = new PNG({ width: w * 2 + 8, height: h });
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const bx = Math.min(baked.width - 1, Math.floor((x * baked.width) / w)), by = Math.min(baked.height - 1, Math.floor((y * baked.height) / h));
        const bo = (by * baked.width + bx) * 4;
        const b: Rgb = [baked.data[bo] / 255, baked.data[bo + 1] / 255, baked.data[bo + 2] / 255];
        const p: Rgb = [pic.rgb[i * 3], pic.rgb[i * 3 + 1], pic.rgb[i * 3 + 2]];
        for (let k = 0; k < 3; k++) {
          side.data[(y * side.width + x) * 4 + k] = Math.round(p[k] * 255);
          side.data[(y * side.width + w + 8 + x) * 4 + k] = baked.data[bo + k];
        }
        side.data[(y * side.width + x) * 4 + 3] = 255;
        side.data[(y * side.width + w + 8 + x) * 4 + 3] = 255;
        const j = map.labels[i];
        // Nothing shows what lies outside the part's own pieces: greyed out, so only what counts is looked at.
        if (j === -1) for (const o of [x, w + 8 + x]) side.data.set([40, 40, 44], (y * side.width + o) * 4);
        if (j < 0) continue;
        const pl = toLab(p), bl = toLab(b);
        const d = Math.hypot(pl[0] - bl[0], pl[1] - bl[1], pl[2] - bl[2]);
        sums[j].d += d; sums[j].n++;
        for (let k = 0; k < 3; k++) { sums[j].p[k] += toLinear(p[k]); sums[j].b[k] += toLinear(b[k]); }
        if (bumps) sums[j].s += (bumps.data[bo] / 127.5 - 1) ** 2 + (bumps.data[bo + 1] / 127.5 - 1) ** 2;
        all += d; count++;
      }
      result.difference = { overall: r3(count ? all / count : 0), regions: sums.map((s, i): RegionDifference => {
        const mean = (v: number[]) => toLab(v.map((x) => toScreen(x / Math.max(1, s.n))) as Rgb), p = mean(s.p), b = mean(s.b);
        const wanted = result.match.regions[i]?.bumps?.add;
        return {
          region: i + 1, distance: r3(s.n ? s.d / s.n : 0), color: r3(Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2])),
          ...(wanted !== undefined ? { bumps: { added: Math.round((Math.asin(Math.min(1, Math.sqrt(s.s / Math.max(1, s.n)))) * 18000) / Math.PI) / 100, wanted } } : {}),
        };
      }) };
      const out = path.join(dir, "match");
      fs.mkdirSync(out, { recursive: true });
      const id = crypto.createHash("sha1").update(`${req.file}:${result.setup}:${Date.now()}`).digest("hex").slice(0, 12);
      result.bake = bakedFile;
      result.compare = path.join(out, `${id}-built.png`);
      fs.writeFileSync(result.compare, PNG.sync.write(side));
    } else result.notes.push("The bake could not be drawn (no mask set read), so it was not compared with the picture.");
  } catch (e) {
    result.notes.push(`Not compared with the picture: ${e instanceof Error ? e.message : String(e)}`);
  }
}
