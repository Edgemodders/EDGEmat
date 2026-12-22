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
import { bakeColor, loadSurfaceTextures } from "./bake";
import type { BridgeClient } from "./bridgeClient";
import { toLab, type Rgb } from "./colors";
import { importMaskSet } from "./importImage";
import type { Library, Progress } from "./library";
import { matchPicture, type MatchRegion, type MatchRequest, type MatchResult } from "./match";
import { imageAsPng } from "./material";
import { colorOrNew } from "./newColor";
import { openSetup } from "./openSetup";
import { layeredFileName, layerPart, partFolder, useSurface, type LayerPartResult, type PartLayer } from "./parts";
import { onDisk } from "./project";

export interface RegionChoice {
  /** The region, 1 for the largest (as matchPicture numbers them, from 1). */
  region: number;
  /** The surface: a game path from the match, or words. */
  surface: string;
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
}

export interface BuiltLayer {
  index: number;
  region: number;
  share: number;
  surface: string;
  color?: string;
  /** The color was made on a copy of the surface. */
  newColor?: boolean;
}

export interface BuildResult extends LayerPartResult {
  match: MatchResult;
  mask: string;
  layerList: BuiltLayer[];
  /** How far the bake is from the picture, as mean OKLab distance (under 0.02 looks the same, over 0.1 clearly differs): overall and per region. */
  difference?: { overall: number; regions: { region: number; distance: number }[] };
  /** The bake (View in 3D's color map) and a picture of the original beside it, in the cache. */
  bake?: string;
  compare?: string;
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** Unused pixels (-1) take the region of the nearest used pixel, so a mask has no holes along the islands' edges. */
function fillLabels(labels: Int16Array, w: number, h: number): Int16Array {
  const out = Int16Array.from(labels);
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

/** A layer's mask: white where `region` is, softened one pixel so its edge is not stair-stepped. */
function maskPng(labels: Int16Array, w: number, h: number, region: number | "all"): Buffer {
  const v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) v[i] = region === "all" || labels[i] === region ? 1 : 0;
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      s += v[ny * w + nx]; n++;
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
  const match = await matchPicture(bridge, lib, dir, { ...req, labels: true, pictures: false }, progress);
  const map = match.labelMap!;
  delete match.labelMap;
  let best = await buildOnce(bridge, lib, dir, archive, req, folder, progress, match, map);
  const tries = Math.max(1, Math.min(4, Math.round(req.tries ?? 1)));
  if (tries === 1 || !best.difference || match.regions.length < 1) return best;

  // The search: each region that came out far from the picture (and that the caller did not choose) tries its
  // next candidates, one at a time, the rest as they are; a candidate stays when its region comes out closer.
  const chosen = new Map<number, RegionChoice>((req.choices ?? []).map((c) => [c.region, c]));
  const fixed = new Set(chosen.keys());
  const surfaceOf = (region: number) => chosen.get(region)?.surface ?? match.regions[region - 1].candidates[0].surface;
  const tried: string[] = [];
  let last = best;
  const far = best.difference.regions.filter((r) => r.distance > FarRegion && !fixed.has(r.region)).sort((a, b) => b.distance - a.distance);
  for (const { region } of far) {
    const r = match.regions[region - 1];
    let bestDistance = best.difference!.regions[region - 1].distance;
    for (const alt of r.candidates.filter((c) => c.surface !== surfaceOf(region)).slice(0, tries - 1)) {
      progress(`Region ${region}: trying ${alt.title}`);
      const attempt = await buildOnce(bridge, lib, dir, archive, { ...req, choices: [...[...chosen.values()].filter((c) => c.region !== region), { region, surface: alt.surface }] }, folder, () => undefined, match, map);
      last = attempt;
      const d = attempt.difference?.regions[region - 1]?.distance;
      tried.push(`region ${region}: ${alt.title} ${d ?? "?"}`);
      if (d !== undefined && d < bestDistance) {
        bestDistance = d;
        best = attempt;
        chosen.set(region, { region, surface: alt.surface });
      }
    }
  }
  // The files on disk are the last attempt's: write the best again when it was not the last.
  if (last !== best) best = await buildOnce(bridge, lib, dir, archive, { ...req, choices: [...chosen.values()] }, folder, () => undefined, match, map);
  if (tried.length) best.notes.push(`Tried other surfaces where a region came out far from the picture (over ${FarRegion}): ${tried.join("; ")}.`);
  progress("Done");
  return best;
}

/** A region this far from the picture (mean OKLab distance) tries other candidates when `tries` allows (**unverified** threshold). */
const FarRegion = 0.06;

/** One build: each region's surface, the masks, the material, and its bake against the picture. */
async function buildOnce(bridge: BridgeClient, lib: Library, dir: string, archive: string, req: BuildRequest, folder: string, progress: Progress, match: MatchResult, map: { width: number; height: number; labels: Int16Array }): Promise<BuildResult> {
  const notes: string[] = [];
  const regions: MatchRegion[] = match.regions;

  // Each region's surface: the caller's choice, else the best candidate.
  progress("Choosing a surface per region");
  const layers: (PartLayer & { region: number; share: number; newColor?: boolean })[] = [];
  for (const r of regions) {
    const pick = req.choices?.find((c) => c.region === r.index + 1);
    const best = r.candidates[0];
    const fromMatch = pick ? r.candidates.find((c) => c.surface.toLowerCase() === pick.surface.toLowerCase()) : best;
    const surface = pick?.surface ?? best.surface;
    // The color: the caller's; else the match's preset for that surface when one is close; else the region's own color.
    const preset = fromMatch && !fromMatch.newColor ? fromMatch.color.name : undefined;
    const color = pick?.color ?? preset ?? r.color.hex;
    const shine = { roughness: pick?.roughness ?? fromMatch?.roughness?.name, metal: pick?.metal ?? fromMatch?.metal?.name, bumps: pick?.bumps, tile: req.tile };
    if (color !== preset && req.newColors !== false) {
      // A color in words or hex: the surface's own when one is close, else made on a copy (New colors).
      const c = await colorOrNew(bridge, lib, dir, archive, surface, color);
      notes.push(...c.notes.map((n) => `Region ${r.index + 1}: ${n}`));
      layers.push({ region: r.index + 1, share: r.share, surface: c.surface, color: c.color, ...(c.added ? { newColor: true } : {}), ...shine });
    } else {
      layers.push({ region: r.index + 1, share: r.share, surface, color, ...shine });
    }
  }

  // One region: one surface on the part (useSurface's one-layer setup), no mask set of our own.
  if (layers.length === 1) {
    if (!req.onPart) throw new Error("EDGEmat: the picture reads as one material, so there is nothing to layer: put it on the part itself (onPart), or use mat_apply's surface.");
    progress("Writing the material");
    const l = layers[0];
    const one = await useSurface(bridge, lib, archive, req.mesh, req.part, { surface: l.surface, color: l.color, roughness: l.roughness, metal: l.metal, bumps: l.bumps, tile: l.tile }, folder, dir);
    const single: BuildResult = {
      written: one.written, setup: one.setup ?? "", mi: one.mi, materialEntry: req.part, match, mask: "",
      layerList: [{ index: 0, region: 1, share: r3(l.share), surface: l.surface, ...(l.color ? { color: l.color } : {}), ...(l.newColor ? { newColor: true } : {}) }],
      notes: [...match.notes, ...notes, ...one.notes, "The picture reads as one material: one surface on the part, no layers."],
    };
    await compare(bridge, lib, dir, archive, req, single, map, regions.length, layers.map((x) => x.surface));
    progress("Done");
    return single;
  }

  // The masks: layer 0 (the largest region) everywhere, each layer above where its region is.
  progress("Writing the masks");
  const filled = fillLabels(map.labels, map.width, map.height);
  const pngs = [maskPng(filled, map.width, map.height, "all"), ...regions.slice(1).map((_, i) => maskPng(filled, map.width, map.height, i + 1))];
  const mask = `${folder}\\${layeredFileName(req.part, req.onPart ? undefined : req.appearance)}.mlmask`;
  await importMaskSet(bridge, pngs, onDisk(archive, mask));

  progress("Writing the material");
  const strip = (l: (typeof layers)[number]): PartLayer => ({ surface: l.surface, color: l.color, roughness: l.roughness, metal: l.metal, bumps: l.bumps, tile: l.tile });
  const r = await layerPart(bridge, lib, archive, { mesh: req.mesh, part: req.part, appearance: req.appearance, onPart: req.onPart, from: req.from, base: strip(layers[0]), layers: layers.slice(1).map(strip), mask }, folder);
  const copies = layers.map((l) => l.surface).filter((s) => /\\edgemat\\[^\\]+\.mltemplate$/i.test(s) && fs.existsSync(onDisk(archive, s)));
  const result: BuildResult = {
    ...r,
    written: [...new Set([mask, ...r.written, ...copies])],
    match,
    mask,
    layerList: layers.map((l, index) => ({ index, region: l.region, share: r3(l.share), surface: l.surface, ...(l.color ? { color: l.color } : {}), ...(l.newColor ? { newColor: true } : {}) })),
    notes: [...match.notes, ...notes, ...r.notes],
  };

  progress("Comparing the bake with the picture");
  await compare(bridge, lib, dir, archive, req, result, map, regions.length, layers.map((l) => l.surface));
  progress("Done");
  return result;
}

/** The bake against the picture: View in 3D's color map in the mesh's UV space, as the picture is. Fills result.difference, bake and compare. */
async function compare(bridge: BridgeClient, lib: Library, dir: string, archive: string, req: BuildRequest, result: BuildResult, map: { width: number; height: number; labels: Int16Array }, regionCount: number, surfaces: string[]): Promise<void> {
  try {
    await loadSurfaceTextures(bridge, lib, dir, surfaces);
    const opened = await openSetup(bridge, lib, dir, { file: onDisk(archive, result.setup) }, result.mask || undefined);
    const bakedFile = bakeColor(opened, lib, dir);
    if (bakedFile) {
      const baked = PNG.sync.read(fs.readFileSync(bakedFile));
      const w = map.width, h = map.height;
      const pic = await scaled(bridge, req.file, w, h);
      const sums = Array.from({ length: regionCount }, () => ({ d: 0, n: 0 }));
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
        if (j < 0) continue;
        const pl = toLab(p), bl = toLab(b);
        const d = Math.hypot(pl[0] - bl[0], pl[1] - bl[1], pl[2] - bl[2]);
        sums[j].d += d; sums[j].n++;
        all += d; count++;
      }
      result.difference = { overall: r3(count ? all / count : 0), regions: sums.map((s, i) => ({ region: i + 1, distance: r3(s.n ? s.d / s.n : 0) })) };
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
