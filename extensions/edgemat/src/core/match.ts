// Match a picture (design, "Match a picture", T1 Suggest): a picture of a texture split into its main
// color regions, and for each region the game surfaces that fit it best, by color, by look and by shine.
// It suggests; it writes no game files (T2 builds the material).
//
// - Regions: k-means in OKLab on a small copy of the picture, lightness weighted down so the shading
//   painted into a texture (Tripo bakes some in) does not split one material in two.
// - Color: a surface preset as the bake draws it: preset × 2 × the surface texture's mean, in linear light
//   (bake.ts's hypothesis, supported in the game by the felt hat and New colors' beige). Not the swatch,
//   which shows a preset as a screen color.
// - Look: three measures of a region's detail, the same on each surface's own color texture (its normal
//   map's relief when the color texture is flat): how strong the detail is, how fine (detail at one pixel
//   against detail at a few), and whether it runs one way (brushed). Measured on one tile of the surface,
//   with no idea how large the picture's detail is in the world, so it is rough. **Unverified** weights.
// - Relief: a surface with raised shapes of its own (studs, tread plate, corrugation) costs more, since a
//   color picture cannot say they are there and they show at once in the game (testing, "Match a picture in
//   the game", 2026-12-22: a studded iron chosen for a plain dumpster). Judged by size: bumps that are left
//   when the normal map is averaged over ReliefCell (1 cm, 3 on cloth), so a weave or a grain is not relief.
// - Bumps, with the part's own normal map (`normal`; EDGEmat #31): how bumpy each region is, against how bumpy each
//   surface is at each of its bumps presets. The owner's rule: the texture comes first (a flat part stays flat), the
//   color is easy to make. So bumps the part lacks cost more than any color miss, a surface a preset can flatten is
//   not bumpy, and a new color costs next to nothing. The part's own map is taken as kept under the surface.
// - Shine: each roughness and metal Out preset as a number, from its texture's mean through the default In
//   preset, then the Out preset (bake.ts's order), against the roughness and metal asked for.
//
// Surface measures are kept in the cache (looks.json), per texture; textures come from the user's game
// through REDbridge (loadSurfaceTextures). Nothing here ships with EDGEmat.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { isFlatNormal, levelPreset, loadSurfaceTextures, normalStrength, surfaceTextureFile } from "./bake";
import { fromLab, plainColorName, swatchHex, toLab, type Lab, type Rgb } from "./colors";
import { hasPiece } from "./patch";
import { searchTemplates, type LevelPreset, type Library, type Progress, type Template } from "./library";
import { imageAsPng } from "./material";
import { presetFor, SameColor } from "./newColor";
import { flatTextureValue, presetOnScreen, setSurfaceMean, shownColor } from "./surface";

export const LookVersion = 8;

/** A picture's or a surface's detail: strength (over its lightness: 0 flat, about 0.1 busy), fineness (0 coarse, 1 fine), direction (0 any way, 1 one way). */
export interface DetailLook { strength: number; fineness: number; direction: number }

/** A region the caller found (EDGEmat #32), in place of the picture's own split. */
export interface GivenRegion {
  /** An image in the picture's UV space, white where this region is painted, grey where it fades; scaled to fit. */
  mask: string;
  /** As regionWords: words its surfaces must fit (all of them, else any of them). */
  words?: string;
  /**
   * paint (default): the clean material. wear: rust, grime, mold, chipped paint: its surface should look like that, so
   * it keeps its own mix of hues, bumps and shine, and a color near the painted one is enough.
   */
  kind?: "paint" | "wear";
}

export interface MatchRequest {
  /** The picture: a PNG, or another image REDbridge reads (JPG, TGA, DDS...). */
  file: string;
  /** Optional: a PNG the size of the picture (or any size; it is scaled), white where the picture is used (a part's UVs). */
  used?: string;
  /**
   * Optional: the part's own normal map (an image as `file`), laid out as the picture is; green up or down, both read
   * the same. Says how flat or bumpy each region is, so each candidate gets a bumps preset and a flat part a flat surface.
   */
  normal?: string;
  /** Most regions to split the picture into: 1 to 6, default 6. */
  regions?: number;
  /**
   * Optional: the regions, 1 to 6, found by the caller, in this order. The first is the base: matched from its own
   * mask's pixels, it covers the whole part. Each next one is a layer over it, cut by its mask. Used pixels no mask
   * covers (a drawing that becomes a decal) take the base and count for nothing. `regions` is not used then.
   */
  given?: GivenRegion[];
  /** Surfaces kept per region: 1 to 12, default 5. */
  candidates?: number;
  /** Optional words that every surface must match, such as "metal" or "leather" (mat_templates' search). */
  words?: string;
  /** Optional words for single regions, in place of `words` there: rust in painted metal (regions numbered from 1, the largest first). */
  regionWords?: { region: number; words: string }[];
  /** Optional: the picture's roughness and metal, 0 to 1 (a model's own, such as Tripo's). */
  roughness?: number;
  metal?: number;
  /**
   * Optional: how many times a layer's tiling repeats across the picture, as the part will wear it (buildFromPicture
   * reads it from the part's size). Then a surface's detail is compared at the size it will be drawn, not at the size
   * that fits best: on a wall 9 m wide a surface's blotches are a tenth of the picture, not its grain (#36).
   */
  tile?: number;
  /** Writes a picture of the regions and, per region, a strip: the region, then each surface in its color. */
  pictures?: boolean;
  /** Also returns the region map (labelMap), for building masks (buildFromPicture). */
  labels?: boolean;
}

/** Each pixel's region (the index in MatchResult.regions), -1 where the picture is not used; at most 1024 a side. */
export interface LabelMap {
  width: number;
  height: number;
  labels: Int16Array;
  /** With given regions: each one's mask at this size (0 to 255), and labels has UncoveredLabel where the picture is used but no mask covers it. */
  masks?: Uint8Array[];
}
/** In a LabelMap: used, but in none of the caller's regions. */
export const UncoveredLabel = -2;

export interface MatchColor { name: string; plain: string; hex: string; distance: number; rgb: Rgb }

export interface MatchCandidate {
  surface: string;
  title: string;
  category: string;
  group: string;
  /** The surface's closest preset, as the bake draws it on this surface. */
  color: MatchColor;
  /** True when no preset looks the same (over SameColor) and a new color comes closer: T2 would add the region's color to a copy (New colors). */
  newColor: boolean;
  /** How the new color would show, when newColor; false when the surface is too dark to reach it. */
  newColorReached?: boolean;
  roughness?: { name: string; value: number };
  metal?: { name: string; value: number };
  /** With `normal`: the bumps preset (normalStrength) that adds about what the part should show; missing when the surface has no bumps. */
  bumps?: { name: string; value: number };
  /** The surface's look, and how far it is from the region's (0 the same; above 1 clearly different). */
  look: DetailLook;
  lookDistance: number;
  /** How strong its raised shapes are (studs, corrugation; ReliefCell and over): 0 none, over ReliefSeen they show. */
  relief: number;
  /** Lower is better: the color's, the look's, the relief's and the shine's distances added, each scaled. */
  score: number;
  why: string;
  /** With pictures: this surface in its color, a small PNG. */
  picture?: string;
}

export interface RegionBumps { tilt: number; add: number }

export interface MatchRegion {
  index: number;
  /** Its share of the picture's used pixels, 0 to 1. */
  share: number;
  color: { hex: string; plain: string; rgb: Rgb };
  look: DetailLook;
  /** With given regions: what the caller says it is. */
  kind?: "paint" | "wear";
  /** With `normal`, not on wear: how bumpy the part's own map is here (degrees of tilt, its seams and bolts aside), and what a surface over it should add. */
  bumps?: RegionBumps;
  /** Other colors in thin strokes (lettering) under a mask the caller gave: this region has one color, so they are lost unless they get a mask of their own. */
  alsoCovers?: { hex: string; plain: string; share: number }[];
  candidates: MatchCandidate[];
  /**
   * It has a pattern that shows (planks, a weave), and no surface listed has one like it: the best of them gives its
   * color without its pattern. A surface made from the picture has it (mat_surface; buildFromPicture's `make`).
   */
  ownPattern?: true;
  /** With pictures: the region's own sample, then each candidate, in one strip. */
  strip?: string;
}

export interface MatchResult {
  picture: { file: string; width: number; height: number };
  regions: MatchRegion[];
  /** With pictures: the picture with each region painted in its color. */
  regionMap?: string;
  /** How many surfaces were scored. */
  surfaces: number;
  notes: string[];
  /** With labels: the region map. */
  labelMap?: LabelMap;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** Perceptual lightness from linear light (OKLab's L for greys). */
const lightness = (r: number, g: number, b: number) => Math.cbrt(0.2126 * r + 0.7152 * g + 0.0722 * b);

// ---- images --------------------------------------------------------------------------------------

interface Rgba { width: number; height: number; data: Uint8Array | Buffer }

/** Box-filtered to at most `side` on the longer side (never enlarged). */
function shrink(img: Rgba, side: number): Rgba {
  const f = Math.max(1, Math.ceil(Math.max(img.width, img.height) / side));
  if (f === 1) return img;
  const w = Math.max(1, Math.floor(img.width / f)), h = Math.max(1, Math.floor(img.height / f));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const acc = [0, 0, 0, 0];
    let n = 0;
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) {
      const o = ((y * f + dy) * img.width + x * f + dx) * 4;
      // Colors weighted by alpha, so see-through pixels do not darken the edges.
      const a = img.data[o + 3];
      acc[0] += img.data[o] * a; acc[1] += img.data[o + 1] * a; acc[2] += img.data[o + 2] * a; acc[3] += a;
      n++;
    }
    const o = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) out[o + k] = acc[3] ? Math.round(acc[k] / acc[3]) : 0;
    out[o + 3] = Math.round(acc[3] / n);
  }
  return { width: w, height: h, data: out };
}

/** Separable box blur of radius r; `wrap` for tiling textures, else the edges are held. */
function blur(v: Float32Array, w: number, h: number, r: number, wrap: boolean): Float32Array {
  const tmp = new Float32Array(v.length), out = new Float32Array(v.length), n = 2 * r + 1;
  const at = (i: number, size: number) => (wrap ? ((i % size) + size) % size : Math.max(0, Math.min(size - 1, i)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let d = -r; d <= r; d++) s += v[y * w + at(x + d, w)];
    tmp[y * w + x] = s / n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let d = -r; d <= r; d++) s += tmp[at(y + d, h) * w + x];
    out[y * w + x] = s / n;
  }
  return out;
}

/**
 * The look of a lightness image, over the pixels `inside` marks (all when undefined). `usual`: the strength is the
 * usual pixel's (from the median), not the mean's: a part's own picture has painted edges, seams and highlights
 * that are not what its material looks like, where a surface's few scratches repeat all over it.
 */
export function lookOf(L: Float32Array, w: number, h: number, inside: Uint8Array | undefined, wrap: boolean, usual = false): DetailLook {
  const each: number[] = [];
  const b1 = blur(L, w, h, 1, wrap), b4 = blur(L, w, h, 4, wrap);
  let sf = 0, sm = 0, jxx = 0, jyy = 0, jxy = 0, n = 0, sl = 0;
  const at = (x: number, y: number) => b1[(wrap ? (y + h) % h : Math.max(0, Math.min(h - 1, y))) * w + (wrap ? (x + w) % w : Math.max(0, Math.min(w - 1, x)))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (inside && !inside[i]) continue;
    const f = L[i] - b1[i], m = b1[i] - b4[i];
    sf += f * f; sm += m * m; sl += L[i];
    if (usual) each.push(Math.hypot(f, m));
    const gx = (at(x + 1, y) - at(x - 1, y)) / 2, gy = (at(x, y + 1) - at(x, y - 1)) / 2;
    jxx += gx * gx; jyy += gy * gy; jxy += gx * gy;
    n++;
  }
  if (!n) return { strength: 0, fineness: 0.5, direction: 0 };
  const rf = Math.sqrt(sf / n), rm = Math.sqrt(sm / n);
  // A spread's median length to its root mean square (1.2 when it is even), never above it.
  const strength = usual ? Math.min(Math.hypot(rf, rm), 1.2 * each.sort((a, b) => a - b)[Math.floor(each.length / 2)]) : Math.hypot(rf, rm);
  // Relative to the lightness: a color preset scales a surface's lightness (L is a cube root of light,
  // and the bake multiplies light), so its detail's strength over its lightness stays the same in any color.
  return {
    strength: r3(strength / Math.max(0.05, sl / n)),
    fineness: r3(rf / (rf + rm + 1e-6)),
    direction: r3(Math.sqrt((jxx - jyy) ** 2 + 4 * jxy * jxy) / (jxx + jyy + 1e-12)),
  };
}

/** How far apart two looks are: 0 the same, above 1 clearly different (**unverified** scale). */
export function lookDistance(a: DetailLook, b: DetailLook): number {
  const s = Math.abs(Math.log((a.strength + 0.004) / (b.strength + 0.004))) / 1.6;
  return r3(s + Math.abs(a.fineness - b.fineness) * 2 + Math.abs(a.direction - b.direction) * 1.5);
}

// ---- surfaces ------------------------------------------------------------------------------------

/** tint: how far its colors spread around its mean, hue and chroma (rust on steel): a new color multiplies them, so they stay. looks: one tile measured at 256, 128 and 64 pixels, since a picture's detail can be at any scale; the closest counts. */
interface TextureMeasure { looks: DetailLook[]; mean: Rgb; tint: number }
/** Colors of its own this far over the region's (OKLab, with the mean taken to a middle grey) clearly show (**unverified**; rusty steel 0.011, an even paint 0.001). */
const TintFull = 0.02;
/** A normal map: its look as shading (looks, as above), and its slopes' strength averaged over a tile's 256, 128, ... 2 cells. */
interface BumpMeasure { looks: DetailLook[]; cells: Record<string, number> }
/** By texture path in lower case. A color texture and a normal map are measured apart: surfaces share either without the other. */
interface LooksFile { version: number; textures: Record<string, TextureMeasure | null>; bumps: Record<string, BumpMeasure | null> }

/** Shapes about twice this size (metres) and over are relief: finer on hard materials, since a weave is what cloth is (**unverified** sizes). */
const ReliefCell = { cloth: 0.03, hard: 0.01 };
/** Relief shows from here, and counts in full at ReliefFull (**unverified**; plain painted iron 0.02, its studs over 0.1). */
export const ReliefSeen = 0.04;
const ReliefFull = 0.1;

/** Detail this strong is a pattern to the eye, and a surface this far from it has another (**unverified**; the crate's planks: 0.025, and 0.9 to the nearest). */
const PatternSeen = 0.015, PatternUnlike = 0.8;

/** Slopes this small are a flat map's noise (1.5 degrees; a Tripo part's flat sheet reads 0.7 to 1.7). */
const FlatSlope = 0.026;
/** A surface may add this much slope more than the part calls for before it counts as bumpier (**unverified**). */
const BumpSlack = 0.01;
/** This much over that, it is clearly bumpier (**unverified**). */
const BumpFull = 0.03;

const degrees = (slope: number) => Math.round((Math.asin(Math.min(1, slope)) * 180) / Math.PI * 100) / 100;
const slopeOf = (deg: number) => Math.sin((deg * Math.PI) / 180);

/** How much bumpier a surface's added tilt is than a region calls for (degrees both): 0 no more, 1 clearly, up to 3. */
export const extraBumps = (added: number, wanted: number) => Math.max(0, Math.min(3, (slopeOf(added) - slopeOf(wanted) - BumpSlack) / BumpFull));

/**
 * How bumpy a region is in a normal map (`xy`, the X and Y slopes): its fine bumps' usual slope. The median, over
 * the map less its own blur, so seams, bolts and panel edges, which stay in the part's own map, do not count.
 * A surface over it adds nothing on a flat part, and half as much on a bumpy one: the grain shows, and the part
 * stays about as bumpy as it was (**unverified** share).
 */
function regionBumps(x: Float32Array, y: Float32Array, xb: Float32Array, yb: Float32Array, inside: Uint8Array): RegionBumps {
  const s: number[] = [];
  for (let i = 0; i < inside.length; i++) if (inside[i]) s.push(Math.hypot(x[i] - xb[i], y[i] - yb[i]));
  s.sort((a, b) => a - b);
  // A spread's median length to its root mean square, as the surfaces are measured.
  const slope = s.length ? s[Math.floor(s.length / 2)] * 1.2 : 0;
  return { tilt: degrees(slope), add: degrees(0.5 * Math.max(0, slope - FlatSlope)) };
}

/** The bumps preset of a surface whose tilt comes closest to `add` (degrees), and that tilt; the surface's own on a tie. Its smallest cells stand for its bumps. */
function closestBumps(t: Template, b: BumpMeasure, add: number): { name: string; value: number; tilt: number } {
  const slope = b.cells[MeasureSide] ?? 0, want = slopeOf(add);
  let best = { name: t.defaults.normalStrength ?? "", value: normalStrength(t, "") };
  const off = (v: number) => Math.abs(slope * Math.abs(v) - want);
  for (const p of t.normalStrength) if (off(p.value) < off(best.value) - 1e-6) best = { name: p.name, value: p.value };
  return { ...best, tilt: degrees(slope * Math.abs(best.value)) };
}

/** The bumps preset for a surface a match did not list (the caller's own choice), or undefined when it has no bumps, or none measured yet. */
export function bumpsFor(dir: string, t: Template, wanted: RegionBumps): string | undefined {
  const key = bumpsOf(t), b = key ? readLooks(dir).bumps[key] ?? measureBumps(dir, key) : undefined;
  return b && t.normalStrength.length ? closestBumps(t, b, wanted.add).name || undefined : undefined;
}

const LooksName = "looks.json";
const MeasureSide = 256;

function readLooks(dir: string): LooksFile {
  try {
    const f = JSON.parse(fs.readFileSync(path.join(dir, LooksName), "utf8")) as LooksFile;
    if (f.version === LookVersion) return f;
  } catch {
    // Measured again.
  }
  return { version: LookVersion, textures: {}, bumps: {} };
}

function readCached(dir: string, gamePath: string): Rgba | undefined {
  const file = surfaceTextureFile(dir, gamePath);
  if (!fs.existsSync(file)) return undefined;
  try {
    return shrink(PNG.sync.read(fs.readFileSync(file)), MeasureSide);
  } catch {
    return undefined;
  }
}

const atScales = (img: Rgba, value: (img: Rgba) => Float32Array, scale = 1) =>
  MeasureScales.map((side) => {
    const s = shrink(img, side);
    const look = lookOf(value(s), s.width, s.height, undefined, true, true);
    return { ...look, strength: r3(look.strength * scale) };
  });

/** How far an image's colors spread around their mean in hue and chroma, over the pixels `inside` marks; `usual`: the usual pixel's, as lookOf's. */
function tintOf(img: Rgba, inside: Uint8Array, usual: boolean): number {
  const mean = [0, 0, 0];
  let n = 0;
  const lin = (i: number, k: number) => toLinear(img.data[i * 4 + k] / 255);
  for (let i = 0; i < inside.length; i++) if (inside[i]) { n++; for (let k = 0; k < 3; k++) mean[k] += lin(i, k); }
  if (!n) return 0;
  const each: number[] = [];
  let sum = 0;
  for (let i = 0; i < inside.length; i++) if (inside[i]) {
    const lab = toLab([0, 1, 2].map((k) => clamp01(toScreen((lin(i, k) / Math.max(1e-4, mean[k] / n)) * 0.18))) as Rgb), d = Math.hypot(lab[1], lab[2]);
    each.push(d); sum += d * d;
  }
  const rms = Math.sqrt(sum / n);
  return r3(usual ? Math.min(rms, 1.2 * each.sort((a, b) => a - b)[Math.floor(n / 2)]) : rms);
}

/** A surface's color texture measured: its look and its mean in linear light. */
function measureColor(dir: string, texture: string): TextureMeasure | undefined {
  const color = readCached(dir, texture);
  if (!color) return undefined;
  const n = color.width * color.height, mean: Rgb = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += toLinear(color.data[i * 4 + k] / 255);
  const looks = atScales(color, (img) => {
    const L = new Float32Array(img.width * img.height);
    for (let i = 0; i < L.length; i++) L[i] = lightness(toLinear(img.data[i * 4] / 255), toLinear(img.data[i * 4 + 1] / 255), toLinear(img.data[i * 4 + 2] / 255));
    return L;
  });
  const avg = mean.map((v) => v / n) as Rgb, s = shrink(color, 64), all = new Uint8Array(s.width * s.height).fill(1);
  return { looks, mean: avg, tint: tintOf(s, all, false) };
}

/**
 * A normal map measured: its X as shading, as the thumbnails show it, a quarter as strong as the map's own
 * swing (scale **unverified**); and how strong its slopes (X and Y) stay when averaged over fewer, larger cells.
 */
function measureBumps(dir: string, texture: string): BumpMeasure | undefined {
  const nm = readCached(dir, texture);
  if (!nm) return undefined;
  const looks = atScales(nm, (img) => Float32Array.from({ length: img.width * img.height }, (_, i) => img.data[i * 4] / 255), 0.25);
  const cells: Record<string, number> = {};
  for (let side = MeasureSide; side >= 2; side /= 2) {
    const s = shrink(nm, side), n = s.width * s.height;
    let sum = 0;
    for (const c of [0, 1]) {
      let mean = 0, q = 0;
      for (let i = 0; i < n; i++) mean += s.data[i * 4 + c] / 127.5 / n;
      for (let i = 0; i < n; i++) q += (s.data[i * 4 + c] / 127.5 - mean) ** 2 / n;
      sum += q;
    }
    cells[side] = r3(Math.sqrt(sum));
  }
  return { looks, cells };
}

/** The normal map of a surface that has bumps, in lower case. */
const bumpsOf = (t: Template) => (t.textures.normal && !isFlatNormal(t.textures.normal) ? t.textures.normal.toLowerCase() : undefined);

/** A surface's relief: its slopes over cells of about ReliefCell, one repeat a metre times its own tiling (useSurface's default), at its default bumps. */
function reliefOf(t: Template, b: BumpMeasure | null | undefined): number {
  if (!b) return 0;
  const across = 1 / Math.max(0.01, t.tiling || 1) / (t.category === "fabric" ? ReliefCell.cloth : ReliefCell.hard);
  const side = 2 ** Math.max(1, Math.min(8, Math.round(Math.log2(Math.max(2, across)))));
  return r3((b.cells[side] ?? 0) * normalStrength(t, ""));
}

const MeasureScales = [256, 128, 64, 32, 16];
/** The scales a surface can match at when the size it will be drawn at is not known. */
const UsualScales = 3;

/** Detail stronger than the picture's costs three times what it did, weaker a little less (tuned by eye on one wall, 2026-12-28; **unverified** beyond the checks). */
const Busier = 3, Plainer = 0.75;
/** Detail this strong shows its grain and direction in full; under it they count less, since there is little to see. */
const ShowsAt = 0.02;

/**
 * How far a surface's look is from a painted region's. Not the same both ways: a surface busier than the paint reads as
 * another material, a plainer one as the same one, cleaner (#36: an even wall came out blotchy).
 */
export function lookFrom(picture: DetailLook, surface: DetailLook): number {
  const s = Math.log((surface.strength + 0.004) / (picture.strength + 0.004)) / 1.6;
  const seen = Math.min(1, Math.min(picture.strength, surface.strength) / ShowsAt);
  return r3((s > 0 ? Busier * s : -Plainer * s) + seen * (Math.abs(picture.fineness - surface.fineness) * 2 + Math.abs(picture.direction - surface.direction) * 1.5));
}

/**
 * A surface's look to compare, and how far it is: at the size it is drawn, `side` pixels a repeat (the nearest scale
 * measured), else the closest of its usual scales.
 */
function closestLook(target: DetailLook, looks: DetailLook[], from: typeof lookFrom, side?: number): { look: DetailLook; distance: number } {
  if (side !== undefined) {
    const at = MeasureScales.reduce((a, s, i) => (Math.abs(Math.log2(s / side)) < Math.abs(Math.log2(MeasureScales[a] / side)) ? i : a), 0);
    return { look: looks[at], distance: from(target, looks[at]) };
  }
  looks = looks.slice(0, UsualScales);
  let best = { look: looks[0], distance: from(target, looks[0]) };
  for (const l of looks.slice(1)) {
    const d = from(target, l);
    if (d < best.distance) best = { look: l, distance: d };
  }
  return best;
}

/** A data map's mean (roughness, metal) from the cache, 0 to 1 as stored; a flat default's value; 0.5 when unknown. */
function dataMean(dir: string, texture: string | undefined, cache: Map<string, number>): number {
  if (!texture) return 0.5;
  const flat = flatTextureValue(texture);
  if (flat !== undefined) return flat;
  const key = texture.toLowerCase();
  const had = cache.get(key);
  if (had !== undefined) return had;
  const img = readCached(dir, texture);
  let m = 0.5;
  if (img) {
    let s = 0;
    for (let i = 0; i < img.width * img.height; i++) s += img.data[i * 4];
    m = s / (img.width * img.height) / 255;
  }
  cache.set(key, m);
  return m;
}

const applyLevel = (p: LevelPreset, x: number) => clamp01(p.scale * x + p.bias);

/** Each Out preset of a surface's roughness or metal as a number (bake.ts's order: In, then Out). */
function shineValues(dir: string, t: Template, kind: "rough" | "metal", cache: Map<string, number>): { name: string; value: number }[] {
  const texture = kind === "rough" ? t.textures.roughness : t.textures.metalness;
  const pin = levelPreset(t, kind === "rough" ? "roughLevelsIn" : "metalLevelsIn", "");
  const x = applyLevel(pin, dataMean(dir, texture, cache));
  return (kind === "rough" ? t.roughLevelsOut : t.metalLevelsOut).map((p) => ({ name: p.name, value: r3(applyLevel(p, x)) }));
}

/** A preset as the game draws it on a surface whose color texture's linear mean is `mean` (presetOnScreen; 0.5 when unknown). */
export function shownPreset(name: string, preset: Rgb, mean: Rgb | undefined): Rgb {
  return shownColor(name) ?? presetOnScreen(preset, mean);
}

/**
 * Tells the swatches every surface color texture mean measured so far (looks.json), so they show a
 * preset as the game draws it on that surface. Cheap; call once the cache folder is known.
 */
export function loadSurfaceMeans(dir: string): number {
  const looks = readLooks(dir);
  let n = 0;
  for (const [texture, m] of Object.entries(looks.textures)) if (m) { setSurfaceMean(texture, m.mean); n++; }
  return n;
}

// ---- regions -------------------------------------------------------------------------------------

/** How much lightness counts against color when splitting into regions: shading changes lightness most. */
const LightnessWeight = 0.5;
const SplitSide = 192;
/** The share of the picture, its flattest parts, that regions are found from (**unverified**). */
const FlatShare = 0.7;
const LookSide = 512;
/** A region with less of itself away from its edges than this is small islands: measured on a larger copy (**unverified**). */
const SmallIslands = 0.25;
/** The region map's side for masks: the game's mask format keeps every pixel of it (measured 2026-12-22), and rust and scratches are a pixel or two wide. */
const LabelSide = 1024;

interface Split { k: number; centers: Lab[]; labels: Int32Array; shares: number[] }

/** k-means in weighted OKLab, seeded by the farthest point, a fixed number of rounds (deterministic). */
function kmeans(px: Float32Array, n: number, k: number): { centers: Float32Array; labels: Int32Array; sse: number } {
  const centers = new Float32Array(k * 3), labels = new Int32Array(n);
  // First center: the mean; each next one: the point farthest from all so far.
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mean[c] += px[i * 3 + c] / n;
  const dist = new Float32Array(n).fill(Infinity);
  let seed = 0, far = -1;
  for (let i = 0; i < n; i++) {
    const d = (px[i * 3] - mean[0]) ** 2 + (px[i * 3 + 1] - mean[1]) ** 2 + (px[i * 3 + 2] - mean[2]) ** 2;
    if (d > far) { far = d; seed = i; }
  }
  // With k = 1 the center is the mean.
  if (k === 1) centers.set(mean, 0);
  else centers.set(px.subarray(seed * 3, seed * 3 + 3), 0);
  for (let j = 1; j < k; j++) {
    let best = 0, bestD = -1;
    for (let i = 0; i < n; i++) {
      const d = (px[i * 3] - centers[(j - 1) * 3]) ** 2 + (px[i * 3 + 1] - centers[(j - 1) * 3 + 1]) ** 2 + (px[i * 3 + 2] - centers[(j - 1) * 3 + 2]) ** 2;
      if (d < dist[i]) dist[i] = d;
      if (dist[i] > bestD) { bestD = dist[i]; best = i; }
    }
    centers.set(px.subarray(best * 3, best * 3 + 3), j * 3);
  }
  let sse = 0;
  for (let round = 0; round < 20; round++) {
    sse = 0;
    const sum = new Float64Array(k * 3), count = new Float64Array(k);
    for (let i = 0; i < n; i++) {
      let bj = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const d = (px[i * 3] - centers[j * 3]) ** 2 + (px[i * 3 + 1] - centers[j * 3 + 1]) ** 2 + (px[i * 3 + 2] - centers[j * 3 + 2]) ** 2;
        if (d < bd) { bd = d; bj = j; }
      }
      labels[i] = bj; sse += bd; count[bj]++;
      for (let c = 0; c < 3; c++) sum[bj * 3 + c] += px[i * 3 + c];
    }
    let moved = 0;
    for (let j = 0; j < k; j++) if (count[j]) for (let c = 0; c < 3; c++) {
      const v = sum[j * 3 + c] / count[j];
      moved += Math.abs(v - centers[j * 3 + c]);
      centers[j * 3 + c] = v;
    }
    if (moved < 1e-5) break;
  }
  return { centers, labels, sse };
}

/** Regions this close (weighted OKLab) are one: a texture's threads, or shading painted over one material (**unverified**). */
const SplitApart = 0.045;
/** A region's color is really in the picture when at least this share of its pixels, not smoothed, are nearest to it (**unverified**). */
const RealShare = 0.5;

/**
 * The picture's regions: k from 1 up to `most`, each more only while it lowers the spread by at least
 * 15% and keeps every two centers SplitApart or more apart; regions under 3% fold into others (**unverified**
 * thresholds). `px` is the smoothed picture, so a texture's fine detail does not split it.
 */
interface Clusters { k: number; centers: Float32Array; labels: Int32Array; sse: number }

/** Points assigned to these centers, the centers moved once, assigned again. */
function settle(px: Float32Array, n: number, from: number[][]): Clusters {
  const k = from.length, labels = new Int32Array(n);
  let centers = Float32Array.from(from.flat()), sse = 0;
  for (let round = 0; round < 2; round++) {
    sse = 0;
    const sum = new Float64Array(k * 3), count = new Float64Array(k);
    for (let i = 0; i < n; i++) {
      const bj = nearestOf(px, i, centers, k);
      labels[i] = bj; count[bj]++;
      for (let c = 0; c < 3; c++) { sse += (px[i * 3 + c] - centers[bj * 3 + c]) ** 2; sum[bj * 3 + c] += px[i * 3 + c]; }
    }
    if (round === 0) centers = centers.map((v, q) => (count[Math.floor(q / 3)] ? sum[q] / count[Math.floor(q / 3)] : v));
  }
  return { k, centers, labels, sse };
}

function nearestOf(px: Float32Array, i: number, centers: Float32Array, k: number): number {
  let bj = 0, bd = Infinity;
  for (let j = 0; j < k; j++) {
    const d = (px[i * 3] - centers[j * 3]) ** 2 + (px[i * 3 + 1] - centers[j * 3 + 1]) ** 2 + (px[i * 3 + 2] - centers[j * 3 + 2]) ** 2;
    if (d < bd) { bd = d; bj = j; }
  }
  return bj;
}

/**
 * Folds away, one at a time, clusters that are no region: under 3% (a seed on a few odd specks), or a blend
 * that only the smoothing made: where the picture itself (`raw`, not smoothed) is that color in under
 * RealShare of the cluster, its pixels being its neighbours' colors.
 */
function pruneClusters(px: Float32Array, raw: Float32Array, n: number, r: Clusters): Clusters {
  while (r.k > 1) {
    const count = new Array(r.k).fill(0), real = new Array(r.k).fill(0);
    for (let i = 0; i < n; i++) {
      count[r.labels[i]]++;
      if (nearestOf(raw, i, r.centers, r.k) === r.labels[i]) real[r.labels[i]]++;
    }
    let worst = -1, least = Infinity;
    for (let j = 0; j < r.k; j++) {
      const small = count[j] < n * 0.03, share = count[j] ? real[j] / count[j] : 0;
      if (!small && share >= RealShare) continue;
      const rank = small ? count[j] / n - 1 : share;
      if (rank < least) { least = rank; worst = j; }
    }
    if (worst < 0) break;
    r = settle(px, n, Array.from({ length: r.k }, (_, j) => [...r.centers.subarray(j * 3, j * 3 + 3)]).filter((_, j) => j !== worst));
  }
  return r;
}

function splitRegions(px: Float32Array, raw: Float32Array, n: number, most: number): Split {
  let chosen: Clusters = { k: 1, ...kmeans(px, n, 1) };
  // A few more seeds than regions asked, since a seed can land on specks and be folded away.
  for (let next = 2; next <= most + 4; next++) {
    const r = pruneClusters(px, raw, n, { k: next, ...kmeans(px, n, next) });
    if (r.k <= chosen.k || r.k > most) continue;
    let closest = Infinity;
    for (let a = 0; a < r.k; a++) for (let b = a + 1; b < r.k; b++) {
      closest = Math.min(closest, Math.hypot(r.centers[a * 3] - r.centers[b * 3], r.centers[a * 3 + 1] - r.centers[b * 3 + 1], r.centers[a * 3 + 2] - r.centers[b * 3 + 2]));
    }
    // 15% less spread at least: rust speckled over paint blends into a run of colors once smoothed, so a
    // stricter rule keeps a dumpster's paint and rust as one (build check, 2026-12-22); SplitApart guards shading.
    if (r.sse > chosen.sse * 0.85 || closest < SplitApart) continue;
    chosen = r;
  }
  const k = chosen.k;
  const counts = new Array(k).fill(0);
  for (let i = 0; i < n; i++) counts[chosen.labels[i]]++;
  const centers: Lab[] = [];
  for (let j = 0; j < k; j++) centers.push([chosen.centers[j * 3] / LightnessWeight, chosen.centers[j * 3 + 1], chosen.centers[j * 3 + 2]]);
  return { k, centers, labels: chosen.labels, shares: counts.map((c) => c / n) };
}

/**
 * The picture in OKLab, each used pixel the mean (in linear light) of the used pixels within r, so a
 * texture's fine detail does not split it into regions. NaN where the picture is not used.
 */
function smoothLab(img: Rgba, r: number, used: (x: number, y: number) => boolean): Float32Array {
  const w = img.width, h = img.height, n = w * h;
  const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], weight = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!used(x, y)) continue;
    for (let k = 0; k < 3; k++) ch[k][i] = toLinear(img.data[i * 4 + k] / 255);
    weight[i] = 1;
  }
  const blurred = ch.map((c) => blur(c, w, h, r, false)), wb = blur(weight, w, h, r, false);
  const out = new Float32Array(n * 3).fill(NaN);
  for (let i = 0; i < n; i++) {
    if (!weight[i] || wb[i] <= 0) continue;
    out.set(toLab([0, 1, 2].map((k) => clamp01(toScreen(blurred[k][i] / wb[i]))) as Rgb), i * 3);
  }
  return out;
}

// ---- lettering -----------------------------------------------------------------------------------

/** A stroke's color is this far (weighted OKLab) from every region found so far (**unverified**, as the next five). */
const LetterApart = 0.08;
/** A pixel no farther than this from its neighbours is inside a stroke or a region, not on an edge between two. */
const LetterFlat = 0.03;
/** The least share of the picture that is a region of its own. */
const LetterShare = 0.01;
/** The share of a stroke's edge that must be sharp, against a color it is no shade of. */
const LetterSharp = 0.5;
/** How far an edge's blend reaches, in pixels, at LabelSide. */
const LetterReach = 4;
/** A color this much darker or lighter than another (its lightness over the other's), or less, may be its shade; past it, black ink on paint. */
const ShadeMost = 0.46;

interface FineMap { width: number; height: number; centers: Lab[]; labels: Int32Array; pure: Uint8Array; found: number }

const Sides = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** 1 for each pixel with the value `v` in the square of radius r around it. */
function within(map: Int32Array, v: number, w: number, h: number, r: number): Uint8Array {
  const rows = new Uint8Array(map.length), out = new Uint8Array(map.length);
  for (let y = 0; y < h; y++) for (let x = -r, c = 0; x < w; x++) {
    if (x + r < w && map[y * w + x + r] === v) c++;
    if (x - r - 1 >= 0 && map[y * w + x - r - 1] === v) c--;
    if (x >= 0 && c) rows[y * w + x] = 1;
  }
  for (let x = 0; x < w; x++) for (let y = -r, c = 0; y < h; y++) {
    if (y + r < h && rows[(y + r) * w + x]) c++;
    if (y - r - 1 >= 0 && rows[(y - r - 1) * w + x]) c--;
    if (y >= 0 && c) out[y * w + x] = 1;
  }
  return out;
}

/**
 * Colors the split missed because they lie in thin strokes (lettering on a sign, a stencil, a stripe): the split
 * looks at a small, smoothed copy, where a stroke is a blend with what is around it. Here the picture as it is:
 * the commonest color inside strokes that is far from every region, taken one at a time while it covers enough and
 * its edges are sharp. Undefined when there is none, so a picture without lettering is split as before.
 */
function findLettering(img: Rgba, isUsed: (x: number, y: number) => boolean, from: Lab[], most: number): FineMap | undefined {
  const w = img.width, h = img.height, n = w * h;
  if (from.length >= most) return undefined;
  const px = smoothLab(img, 0, isUsed);
  for (let i = 0; i < n; i++) px[i * 3] *= LightnessWeight;
  // The islands' outermost pixels are a blend with the padding, dark as ink: left out, and given their neighbours' region at the end.
  let rim: number[] = [];
  const open = Float32Array.from({ length: n }, (_, i) => (px[i * 3] === px[i * 3] ? 1 : 0)), clear = blur(open, w, h, Math.max(w, h) > LabelSide / 2 ? 2 : 1, false);
  for (let i = 0; i < n; i++) if (open[i] && clear[i] < 0.999) { rim.push(i); px[i * 3] = NaN; }
  const used = (i: number) => px[i * 3] === px[i * 3];
  const apart = (i: number, c: ArrayLike<number>, o: number) => {
    const a = px[i * 3] - c[o], b = px[i * 3 + 1] - c[o + 1], d = px[i * 3 + 2] - c[o + 2];
    return Math.sqrt(a * a + b * b + d * d);
  };
  let total = 0;
  const inner = new Uint8Array(n);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (!used(i)) continue;
    total++;
    // A neighbour not used gives NaN, which is not over the limit.
    if ((x && apart(i, px, (i - 1) * 3) > LetterFlat) || (x < w - 1 && apart(i, px, (i + 1) * 3) > LetterFlat)
      || (y && apart(i, px, (i - w) * 3) > LetterFlat) || (y < h - 1 && apart(i, px, (i + w) * 3) > LetterFlat)) continue;
    inner[i] = 1;
  }
  if (!total) return undefined;
  let centers = from.map((c) => [c[0] * LightnessWeight, c[1], c[2]]);
  const label = new Int32Array(n).fill(-1), dist = new Float32Array(n).fill(Infinity);
  const take = (j: number) => { for (let i = 0; i < n; i++) if (used(i)) { const d = apart(i, centers[j], 0); if (d < dist[i]) { dist[i] = d; label[i] = j; } } };
  const assign = () => { dist.fill(Infinity); label.fill(-1); centers.forEach((_, j) => take(j)); };
  assign();
  const reach = Math.max(3, Math.round((LetterReach * Math.max(w, h)) / LabelSide));
  /** One color is the other in more or less light: the same but for a factor (which scales all of OKLab alike). */
  const shade = (a: ArrayLike<number>, i: number) => {
    const k = a[0] / Math.max(1e-6, px[i * 3]);
    return k > ShadeMost && k < 1 / ShadeMost && Math.hypot(a[1] - k * px[i * 3 + 1], a[2] - k * px[i * 3 + 2]) < 0.03 * Math.max(1, k);
  };
  let found = 0;
  const refused: number[][] = [];
  while (centers.length < most && refused.length < 8) {
    // The commonest color among the pixels far from every region: a coarse count of colors, then the mean around it.
    const far: number[] = [], cells = new Map<number, [number, number, number, number]>();
    for (let i = 0; i < n; i++) {
      if (!inner[i] || dist[i] < LetterApart || refused.some((c) => apart(i, c, 0) < LetterApart / 2)) continue;
      far.push(i);
      const key = (Math.round(px[i * 3] / 0.03) * 64 + Math.round(px[i * 3 + 1] / 0.03) + 32) * 64 + Math.round(px[i * 3 + 2] / 0.03) + 32;
      let c = cells.get(key);
      if (!c) cells.set(key, (c = [0, 0, 0, 0]));
      for (let k = 0; k < 3; k++) c[k] += px[i * 3 + k];
      c[3]++;
    }
    // Under a quarter of the least share: too few to be a region even with the edges around them.
    if (far.length < (total * LetterShare) / 4) break;
    let top = [0, 0, 0, 0];
    for (const c of cells.values()) if (c[3] > top[3]) top = c;
    let color = top.slice(0, 3).map((v) => v / top[3]);
    for (let round = 0; round < 3; round++) {
      const m = [0, 0, 0, 0];
      for (const i of far) if (apart(i, color, 0) < LetterApart * 0.75) { for (let k = 0; k < 3; k++) m[k] += px[i * 3 + k]; m[3]++; }
      if (m[3]) color = m.slice(0, 3).map((v) => v / m[3]);
    }
    // What it covers, and how it ends: straight out from a pixel on its edge, another color within `reach`, not its own shade.
    const mine = new Uint8Array(n);
    let area = 0, edge = 0, sharp = 0;
    for (let i = 0; i < n; i++) if (used(i) && apart(i, color, 0) < Math.min(LetterApart, dist[i])) { mine[i] = 1; area++; }
    if (area >= total * LetterShare) for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!mine[i]) continue;
      for (const [dx, dy] of Sides) {
        const nx = x + dx, ny = y + dy, ox = x + dx * reach, oy = y + dy * reach, o = oy * w + ox;
        if (ox < 0 || oy < 0 || ox >= w || oy >= h || mine[ny * w + nx] || !used(ny * w + nx) || !used(o)) continue;
        edge++;
        if (apart(o, color, 0) >= LetterApart && !shade(color, o)) sharp++;
      }
    }
    if (!edge || sharp < edge * LetterSharp) { refused.push(color); continue; }
    centers.push(color); found++;
    take(centers.length - 1);
  }
  if (!found) return undefined;
  // The regions found before took the strokes' blends into their colors: each moves to the mean of the pixels inside it.
  for (let round = 0; round < 2; round++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) if (inner[i]) { const s = sum[label[i]]; for (let k = 0; k < 3; k++) s[k] += px[i * 3 + k]; s[3]++; }
    centers = centers.map((c, j) => (sum[j][3] ? sum[j].slice(0, 3).map((v) => v / sum[j][3]) : c));
    assign();
  }
  // Two that came together are one, and one the others took nearly everything from is gone.
  for (;;) {
    const count = centers.map(() => 0);
    for (const l of label) if (l >= 0) count[l]++;
    const gone = centers.findIndex((c, j) => count[j] < (total * LetterShare) / 2 || centers.some((o, q) => q < j && Math.hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]) < SplitApart));
    if (gone < 0 || centers.length === 1) break;
    centers.splice(gone, 1);
    assign();
  }
  // How far a color is from being a mix of two others, and the share of the second in it.
  const mix = (c: ArrayLike<number>, o: number, A: number[], B: number[]) => {
    const ab = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [c[o] - A[0], c[o + 1] - A[1], c[o + 2] - A[2]];
    const at = clamp01((v[0] * ab[0] + v[1] * ab[1] + v[2] * ab[2]) / Math.max(1e-9, ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2));
    return { at, d: Math.hypot(v[0] - at * ab[0], v[1] - at * ab[1], v[2] - at * ab[2]) };
  };
  // A color no two others mix to is no edge's blend, wherever it is.
  const own = centers.map((c, j) => !centers.some((A, a) => centers.some((B, b) => a < b && a !== j && b !== j && mix(c, 0, A, B).d < LetterApart)));
  // Sure of its region: inside it, with its neighbours. Any other pixel is an edge's, a blend of the two sides that may be
  // the color of a third (dark ink on yellow passes through grey), and so is a stroke too thin to reach its full color:
  // it is read as a mix of two of the regions near it, and takes the one it is more of.
  const pure = new Uint8Array(n), sure = new Int32Array(n).fill(-1), labels = Int32Array.from(label);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (own[label[i]] && dist[i] < LetterFlat * 1.5) sure[i] = label[i];
    if (!inner[i]) continue;
    let same = 0, all = 0;
    for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
      const j = ny * w + nx;
      if (!used(j)) continue;
      all++;
      if (inner[j] && label[j] === label[i]) same++;
    }
    if (same >= all * 0.66) { sure[i] = label[i]; pure[i] = 1; }
  }
  const around = centers.map((_, j) => within(sure, j, w, h, reach * 4));
  for (let i = 0; i < n; i++) {
    if (label[i] < 0 || sure[i] >= 0) continue;
    let best = label[i], bd = Infinity;
    for (let a = 0; a < centers.length; a++) for (let b = a + 1; b < centers.length; b++) {
      const na = around[a][i], nb = around[b][i];
      if (!na && !nb) continue;
      // A stroke so thin that none of it is sure: its color, though not seen near here, may still explain the mix.
      const m = mix(px, i * 3, centers[a], centers[b]), d = m.d + (na && nb ? 0 : LetterFlat);
      if (d < bd) { bd = d; best = m.at > 0.5 ? b : a; }
    }
    labels[i] = best;
  }
  while (rim.length) {
    const next: number[] = [], given: [number, number][] = [];
    for (const i of rim) {
      const x = i % w, y = (i - x) / w, from = Sides.map(([dx, dy]) => (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h ? -1 : labels[i + dy * w + dx])).find((l) => l >= 0);
      if (from === undefined) next.push(i); else given.push([i, from]);
    }
    if (!given.length) break;
    for (const [i, l] of given) labels[i] = l;
    rim = next;
  }
  // Islands of rim alone.
  const whole = rim.length ? smoothLab(img, 0, isUsed) : new Float32Array(0);
  for (const i of rim) labels[i] = nearestCenter([whole[i * 3], whole[i * 3 + 1], whole[i * 3 + 2]], centers.map((c): Lab => [c[0] / LightnessWeight, c[1], c[2]]));
  return { width: w, height: h, centers: centers.map((c): Lab => [c[0] / LightnessWeight, c[1], c[2]]), labels, pure, found };
}

// ---- matching ------------------------------------------------------------------------------------

/** Per region, the closest of the centers in weighted OKLab. */
function nearestCenter(lab: Lab, centers: Lab[]): number {
  let best = 0, bd = Infinity;
  centers.forEach((c, j) => {
    const d = ((lab[0] - c[0]) * LightnessWeight) ** 2 + (lab[1] - c[1]) ** 2 + (lab[2] - c[2]) ** 2;
    if (d < bd) { bd = d; best = j; }
  });
  return best;
}

/** The surfaces a picture is matched to: not the engine's defaults or its debug surfaces (a UV test grid), which are no material to give anything. */
const matchable = (lib: Library): Template[] => lib.templates.filter((t) => t.colors.length && t.textures.color && !/^(default|debug)$/i.test(t.category) && !/debug/i.test(t.name));

/**
 * The surfaces words for a material name, as matchPicture takes them. A word that names a category (metal,
 * fabric, concrete...) means that category, not every name holding it ("nylon metallic").
 */
export function surfacesFor(lib: Library, words: string): Template[] {
  const all = matchable(lib);
  const categories = new Set(all.map((t) => t.category.toLowerCase()));
  const list = words.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inCategory = list.filter((w) => categories.has(w));
  const rest = list.filter((w) => !categories.has(w)).join(" ");
  const pool = inCategory.length ? all.filter((t) => inCategory.includes(t.category.toLowerCase())) : all;
  return rest ? searchTemplates({ ...lib, templates: pool }, rest) : pool;
}

/** Surfaces with a printed or woven motif of several colors. */
const Motif = /camo|neon|che(?:ck|qu)er|houndstooth|plaid|tie_dye|leopard|zebra|sticker|wallpaper|graphics|logos|duct_tape_characters|player_wa_shirt/i;

/** What a motif costs as one of several colors of a picture: it can win when it is clearly the one (a real camo), not by a hair (**unverified**). */
const MotifCost = 0.15;

/** A motif the words do not name ("denim camo" names it). */
const unaskedMotif = (t: Template, words = ""): boolean => {
  const m = Motif.exec(t.name)?.[0].toLowerCase();
  return !!m && !words.toLowerCase().split(/[\s_]+/).some((w) => w.length > 2 && m.includes(w));
};

/** A color this near is enough for wear: rust's own hues say more than its mean (**unverified**). */
export const WearColor = 0.06;

/** The surfaces for a region of the caller's: those its words name, all of them or else any; wear with no surface named takes the game's rust, dirt and grime. */
function surfacesForGiven(lib: Library, g: GivenRegion): Template[] {
  const words = g.words?.trim() ?? "";
  if (words) {
    const all = surfacesFor(lib, words);
    if (all.length) return all;
    const any = new Set(words.split(/\s+/).flatMap((w) => surfacesFor(lib, w)));
    if (any.size) return [...any];
  }
  return g.kind === "wear" ? matchable(lib).filter((t) => /rust|dirt_|dust|grime|stains/i.test(t.name)) : [];
}

async function readPicture(bridge: BridgeClient, file: string): Promise<Rgba> {
  if (!fs.existsSync(file)) throw new Error(`EDGEmat: no picture at ${file}.`);
  const bytes = await imageAsPng(bridge, fs.readFileSync(file), path.extname(file) || ".png");
  return PNG.sync.read(bytes);
}

const sampleTile = 96;

function writePngFile(file: string, w: number, h: number, data: Uint8Array): void {
  const p = new PNG({ width: w, height: h });
  p.data = Buffer.from(data.buffer, data.byteOffset, data.length);
  fs.writeFileSync(file, PNG.sync.write(p));
}

/** A tile of a surface in a color (screen preset), as the bake draws it: the texture × 2 × preset, linear. Repeated twice each way. */
function surfaceTile(dir: string, t: Template, preset: Rgb): Uint8Array {
  const out = new Uint8Array(sampleTile * sampleTile * 4);
  const tex = t.textures.color ? readCached(dir, t.textures.color) : undefined;
  for (let y = 0; y < sampleTile; y++) for (let x = 0; x < sampleTile; x++) {
    const o = (y * sampleTile + x) * 4;
    for (let k = 0; k < 3; k++) {
      let v = 0.5;
      if (tex) {
        const sx = Math.floor(((x * 2) % sampleTile) * tex.width / sampleTile), sy = Math.floor(((y * 2) % sampleTile) * tex.height / sampleTile);
        v = toLinear(tex.data[(sy * tex.width + sx) * 4 + k] / 255);
      }
      out[o + k] = Math.round(clamp01(toScreen(Math.min(1, preset[k] * 2 * v))) * 255);
    }
    out[o + 3] = 255;
  }
  return out;
}

/**
 * The surfaces that fit each color region of a picture best (design, "Match a picture", T1). Reads the
 * picture, splits it, measures each region, scores every surface (or those matching `words`), and keeps
 * the best few per region, one per surface group where it can. Loads the surfaces' textures through the
 * bridge the first time (a minute or two; kept after).
 */
export async function matchPicture(bridge: BridgeClient, lib: Library, dir: string, req: MatchRequest, progress: Progress = () => undefined): Promise<MatchResult> {
  const notes: string[] = [];
  const most = Math.max(1, Math.min(6, Math.round(req.regions ?? 6)));
  const keep = Math.max(1, Math.min(12, Math.round(req.candidates ?? 5)));

  progress("Reading the picture");
  const full = await readPicture(bridge, req.file);
  let usedMask: Rgba | undefined;
  if (req.used) usedMask = await readPicture(bridge, req.used);
  // Without a used mask: a texture laid out for a mesh (Tripo's) is padded with pure black between its
  // islands. When over 5% of the picture is pure black (each channel 6 or under), that is padding, not a
  // material (a part that really is pure black needs the used mask).
  let padding = false;
  if (!usedMask) {
    let black = 0;
    for (let i = 0; i < full.width * full.height; i++) {
      const o = i * 4;
      if (full.data[o + 3] >= 128 && full.data[o] <= 6 && full.data[o + 1] <= 6 && full.data[o + 2] <= 6) black++;
    }
    padding = black > full.width * full.height * 0.05;
    // Made see-through, so the smaller copies (weighted by alpha) do not darken the islands' edges.
    if (padding) for (let i = 0; i < full.width * full.height; i++) {
      const o = i * 4;
      if (full.data[o] <= 6 && full.data[o + 1] <= 6 && full.data[o + 2] <= 6) full.data[o + 3] = 0;
    }
    if (padding) notes.push(`${Math.round((black / (full.width * full.height)) * 100)}% of the picture is pure black, taken as the padding between a texture's islands and left out. Give a used mask to count it.`);
  }
  // See-through outside the used part too, for the same reason.
  if (usedMask) for (let y = 0; y < full.height; y++) for (let x = 0; x < full.width; x++) {
    const ux = Math.min(usedMask.width - 1, Math.floor((x * usedMask.width) / full.width)), uy = Math.min(usedMask.height - 1, Math.floor((y * usedMask.height) / full.height));
    if (usedMask.data[(uy * usedMask.width + ux) * 4] < 128) full.data[(y * full.width + x) * 4 + 3] = 0;
  }
  const isUsed = (img: Rgba, x: number, y: number): boolean => {
    const o = (y * img.width + x) * 4;
    if (img.data[o + 3] < 128) return false;
    if (!usedMask) return true;
    const ux = Math.min(usedMask.width - 1, Math.floor((x * usedMask.width) / img.width)), uy = Math.min(usedMask.height - 1, Math.floor((y * usedMask.height) / img.height));
    return usedMask.data[(uy * usedMask.width + ux) * 4] >= 128;
  };

  // Regions from a small copy.
  const small = shrink(full, SplitSide);
  const smallLab = smoothLab(small, 2, (x, y) => isUsed(small, x, y));
  // Only from its flatter parts: smoothing blends the two sides of an edge, and those blends are no color of
  // the picture's (a brown between red paint and dark metal took the real rust's place, seen in the game 2026-12-22).
  const flat: { i: number; slope: number }[] = [];
  for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) {
    const i = y * small.width + x;
    if (Number.isNaN(smallLab[i * 3])) continue;
    let slope = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, j = ny * small.width + nx;
      if (nx < 0 || ny < 0 || nx >= small.width || ny >= small.height || Number.isNaN(smallLab[j * 3])) continue;
      slope = Math.max(slope, Math.hypot((smallLab[i * 3] - smallLab[j * 3]) * LightnessWeight, smallLab[i * 3 + 1] - smallLab[j * 3 + 1], smallLab[i * 3 + 2] - smallLab[j * 3 + 2]));
    }
    flat.push({ i, slope });
  }
  flat.sort((a, b) => a.slope - b.slope || a.i - b.i);
  const pts: number[] = [];
  for (const { i } of flat.slice(0, Math.max(16, Math.ceil(flat.length * FlatShare)))) pts.push(smallLab[i * 3] * LightnessWeight, smallLab[i * 3 + 1], smallLab[i * 3 + 2]);
  const n = pts.length / 3;
  // The same places in the picture as it is, for telling a real color from a blend.
  const kept = flat.slice(0, n);
  const raw = new Float32Array(n * 3);
  kept.forEach(({ i }, q) => {
    const x = Math.min(full.width - 1, Math.floor((((i % small.width) + 0.5) * full.width) / small.width)), y = Math.min(full.height - 1, Math.floor(((Math.floor(i / small.width) + 0.5) * full.height) / small.height));
    const o = (y * full.width + x) * 4, lab = full.data[o + 3] < 128 ? undefined : toLab([full.data[o] / 255, full.data[o + 1] / 255, full.data[o + 2] / 255]);
    for (let c = 0; c < 3; c++) raw[q * 3 + c] = lab ? lab[c] * (c ? 1 : LightnessWeight) : pts[q * 3 + c];
  });
  // The caller's regions: each mask's strength at a size, and which region a pixel is (the topmost mask over half white).
  const given = req.given?.length ? req.given : undefined;
  if (given && given.length > 6) throw new Error(`EDGEmat: at most 6 regions can be given; this gives ${given.length}.`);
  const givenFull = given && await Promise.all(given.map((g) => readPicture(bridge, g.mask)));
  const givenAt = (img: Rgba, side: number) => {
    const masks = givenFull!.map((m) => {
      const s = shrink(m, side), v = new Uint8Array(img.width * img.height);
      for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
        const o = (Math.min(s.height - 1, Math.floor(((y + 0.5) * s.height) / img.height)) * s.width + Math.min(s.width - 1, Math.floor(((x + 0.5) * s.width) / img.width))) * 4;
        v[y * img.width + x] = Math.round((s.data[o] * s.data[o + 3]) / 255);
      }
      return v;
    });
    const labels = new Int32Array(img.width * img.height).fill(-1), pure = new Uint8Array(labels.length);
    for (let i = 0; i < labels.length; i++) {
      if (!isUsed(img, i % img.width, Math.floor(i / img.width))) continue;
      labels[i] = UncoveredLabel;
      for (let j = masks.length - 1; j >= 0; j--) if (masks[j][i] >= 128) { labels[i] = j; break; }
      const j = labels[i];
      // Pure: all this region, nothing of another over it, so the others' colors do not tint it.
      if (j >= 0 && masks[j][i] >= 242 && masks.every((m, k) => k <= j || m[i] <= 13)) pure[i] = 1;
    }
    return { masks, labels, pure };
  };
  if (n < 16) throw new Error("EDGEmat: the picture has almost nothing to match: it is see-through, or the used mask leaves too little.");
  const split: Split = given ? { k: given.length, centers: given.map((): Lab => [0, 0, 0]), labels: new Int32Array(0), shares: [] } : splitRegions(Float32Array.from(pts), raw, n, most);
  // Lettering and other thin strokes, from the picture as it is.
  const sharpPicture = shrink(full, LabelSide);
  const strokes = given ? undefined : findLettering(sharpPicture, (x, y) => isUsed(sharpPicture, x, y), split.centers, most);
  if (strokes) { split.centers = strokes.centers; split.k = strokes.centers.length; }

  // Each region's color and look, on a larger copy, so fine detail survives.
  const big = shrink(full, LookSide);
  const bw = big.width, bh = big.height, bn = bw * bh;
  const mine = given && givenAt(big, LookSide);
  const L = new Float32Array(bn), label = new Int32Array(bn).fill(-1);
  const sums = split.centers.map(() => ({ rgb: [0, 0, 0], n: 0, Ls: [] as number[] }));
  // Labels from the smoothed picture (the same smoothing at this size), so a thread takes its region's label.
  const bigLab = smoothLab(big, Math.max(2, Math.round((2 * Math.max(bw, bh)) / Math.max(small.width, small.height))), (x, y) => isUsed(big, x, y));
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = y * bw + x, o = i * 4;
    L[i] = lightness(toLinear(big.data[o] / 255), toLinear(big.data[o + 1] / 255), toLinear(big.data[o + 2] / 255));
    if (mine) {
      if (mine.labels[i] >= 0) sums[label[i] = mine.labels[i]].Ls.push(L[i]);
      continue;
    }
    if (strokes) {
      const j = strokes.labels[Math.min(strokes.height - 1, Math.floor(((y + 0.5) * strokes.height) / bh)) * strokes.width + Math.min(strokes.width - 1, Math.floor(((x + 0.5) * strokes.width) / bw))];
      if (j >= 0) sums[label[i] = j].Ls.push(L[i]);
      continue;
    }
    if (Number.isNaN(bigLab[i * 3])) continue;
    const j = nearestCenter([bigLab[i * 3], bigLab[i * 3 + 1], bigLab[i * 3 + 2]], split.centers);
    label[i] = j;
    sums[j].Ls.push(L[i]);
  }
  if (mine) {
    const empty = sums.flatMap((s, j) => (s.Ls.length ? [] : [j + 1]));
    if (empty.length) throw new Error(`EDGEmat: the mask of region ${empty.join(", ")} covers nothing of the picture's used part (or is too fine to see at ${LookSide} pixels, or lies wholly under a later one).`);
  }
  const counts = split.centers.map((_, j) => { let c = 0; for (let i = 0; i < bn; i++) if (label[i] === j) c++; return c; });
  const counted = Math.max(1, counts.reduce((a, b) => a + b, 0));
  // A region's color: the linear mean of its pixels between its 10th and 90th lightness, so shadows and highlights painted in count less.
  const bounds = sums.map((s) => {
    const sorted = s.Ls.slice().sort((a, b) => a - b);
    return sorted.length ? [sorted[Math.floor(sorted.length * 0.1)], sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))]] : [0, 1];
  });
  for (let i = 0; i < bn; i++) {
    const j = label[i];
    if (j < 0 || L[i] < bounds[j][0] || L[i] > bounds[j][1]) continue;
    const o = i * 4;
    sums[j].rgb[0] += toLinear(big.data[o] / 255); sums[j].rgb[1] += toLinear(big.data[o + 1] / 255); sums[j].rgb[2] += toLinear(big.data[o + 2] / 255);
    sums[j].n++;
  }
  if (given || strokes) {
    // A given region's color (or a stroke's): from its pure pixels on the larger copy, between their 10th and 90th lightness as above.
    // On a thin region (under half of it two pixels in from its edge) only from those two in, or one, whichever still
    // leaves enough, and the middle half by lightness, so what blend is left counts little. A painted edge is blended with its neighbour, and thin lettering is mostly edge (black letters
    // on a yellow sign came out brown, EDGEmat #32).
    const img = sharpPicture, w = img.width, h = img.height, at = strokes ?? givenAt(img, LabelSide);
    split.centers.forEach((_, j) => {
      const pure = Float32Array.from(at.labels, (l, i) => (l === j && at.pure[i] ? 1 : 0));
      let area = 0;
      for (const l of at.labels) if (l === j) area++;
      const inner = blur(pure, w, h, 2, false), thin = inner.reduce((a, v) => a + (v > 0.999 ? 1 : 0), 0) < area * 0.5, trim = thin ? 0.25 : 0.1;
      for (const step of thin ? [2, 1, 0] : [0]) {
        const core = step === 2 ? inner : step ? blur(pure, w, h, step, false) : pure, px: { l: number; rgb: Rgb }[] = [];
        for (let i = 0; i < core.length; i++) if (core[i] > 0.999) {
          const rgb = [0, 1, 2].map((k) => toLinear(img.data[i * 4 + k] / 255)) as Rgb;
          px.push({ l: lightness(...rgb), rgb });
        }
        if (px.length < Math.max(20, area * 0.05)) continue;
        px.sort((a, b) => a.l - b.l);
        const middle = px.slice(Math.floor(px.length * trim), Math.max(1, Math.ceil(px.length * (1 - trim))));
        sums[j].rgb = [0, 1, 2].map((k) => middle.reduce((a, p) => a + p.rgb[k], 0));
        sums[j].n = middle.length;
        break;
      }
    });
  }
  // A given mask that holds a second color in strokes (cream letters on a dark band): one region gets one color, so
  // the caller is told, and can give that color a mask of its own.
  const others = given && sums.map((s, j) => {
    if (given[j].kind === "wear" || !s.n) return [];
    const at = givenAt(sharpPicture, LabelSide), w = sharpPicture.width, own = s.rgb.map((v) => clamp01(toScreen(v / s.n))) as Rgb;
    const inside = findLettering(sharpPicture, (x, y) => at.labels[y * w + x] === j, [toLab(own)], 3);
    if (!inside) return [];
    const count = inside.centers.map(() => 0);
    let all = 0;
    for (const l of inside.labels) if (l >= 0) { count[l]++; all++; }
    return inside.centers.flatMap((c, q) => (q && count[q] ? [{ hex: swatchHex(fromLab(c)), plain: plainColorName(fromLab(c)), share: r3(count[q] / all) }] : []));
  });
  others?.forEach((o, j) => { if (o.length) notes.push(`Region ${j + 1}'s mask also covers ${o.map((c) => `${c.plain} (${c.hex}, ${Math.round(c.share * 100)}% of it)`).join(" and ")} in thin strokes, such as lettering. A region gets one color, so give that a mask of its own to keep it.`); });
  // What a region's detail is measured on: its lightness and, with the part's own normal map, its X and Y slopes with
  // their blur (its larger shapes). At `side`, or finer for a region of small islands, whose edges would be all of it.
  const normalMap = req.normal ? await readPicture(bridge, req.normal) : undefined;
  interface Detail { img: Rgba; w: number; h: number; L: Float32Array; label: Int32Array; slopes?: { x: Float32Array; y: Float32Array; xb: Float32Array; yb: Float32Array } }
  const detailAt = (img: Rgba, L: Float32Array, label: Int32Array, side: number): Detail => {
    const w = img.width, h = img.height;
    if (!normalMap) return { img, w, h, L, label };
    const nm = shrink(normalMap, side), x = new Float32Array(w * h), y = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = (Math.min(nm.height - 1, Math.floor(((Math.floor(i / w) + 0.5) * nm.height) / h)) * nm.width + Math.min(nm.width - 1, Math.floor((((i % w) + 0.5) * nm.width) / w))) * 4;
      x[i] = nm.data[o] / 127.5 - 1; y[i] = nm.data[o + 1] / 127.5 - 1;
    }
    return { img, w, h, L, label, slopes: { x, y, xb: blur(x, w, h, 8, false), yb: blur(y, w, h, 8, false) } };
  };
  const coarse = detailAt(big, L, label, LookSide);
  let finer: Detail | undefined;
  const fineDetail = (): Detail => {
    if (finer) return finer;
    const img = shrink(full, LabelSide), w = img.width, h = img.height, fl = new Float32Array(w * h), lab = new Int32Array(w * h).fill(-1);
    for (let i = 0; i < w * h; i++) {
      const x = i % w, y = Math.floor(i / w), o = i * 4;
      fl[i] = lightness(toLinear(img.data[o] / 255), toLinear(img.data[o + 1] / 255), toLinear(img.data[o + 2] / 255));
      if (isUsed(img, x, y)) lab[i] = label[Math.min(bh - 1, Math.floor((y * bh) / h)) * bw + Math.min(bw - 1, Math.floor((x * bw) / w))];
    }
    if (given) lab.set(givenAt(img, LabelSide).labels);
    else if (strokes) lab.set(strokes.labels);
    return (finer = detailAt(img, fl, lab, LabelSide));
  };
  /** The region's pixels whose 9×9 neighbourhood is all the region, so its edges do not count as detail. */
  const insideOf = (d: Detail, j: number): { inside: Uint8Array; count: number } => {
    const core = blur(Float32Array.from(d.label, (l) => (l === j ? 1 : 0)), d.w, d.h, 4, false), inside = new Uint8Array(core.length);
    let count = 0;
    for (let i = 0; i < core.length; i++) if (core[i] > 0.999) { inside[i] = 1; count++; }
    return { inside, count };
  };
  const regions = split.centers.map((_, j) => {
    let d = coarse, { inside, count } = insideOf(coarse, j);
    // Of the larger picture's own pixels only: a picture this size already has no more to show.
    if (count < counts[j] * SmallIslands && Math.max(full.width, full.height) > LookSide) {
      const f = insideOf(fineDetail(), j);
      if (f.count > count) { d = finer!; ({ inside, count } = f); }
    }
    if (count < 200) inside = Uint8Array.from(d.label, (l) => (l === j ? 1 : 0));
    const s = sums[j];
    const rgb = (s.n ? s.rgb.map((v) => clamp01(toScreen(v / s.n))) : [0.5, 0.5, 0.5]) as Rgb;
    const n = d.slopes, bumps = n && given?.[j].kind !== "wear" ? regionBumps(n.x, n.y, n.xb, n.yb, inside) : undefined;
    // For the pictures: the same at the smaller size.
    const shown = d === coarse ? inside : Uint8Array.from(label, (l) => (l === j ? 1 : 0));
    return { j, bumps, share: counts[j] / counted, rgb, look: lookOf(d.L, d.w, d.h, inside, false, true), tint: tintOf(d.img, inside, true), inside: shown, side: Math.max(d.w, d.h) };
  });
  if (!given) regions.sort((a, b) => b.share - a.share);

  // The surfaces to score.
  const every = matchable(lib);
  let common = every;
  if (req.words?.trim()) {
    const found = surfacesFor(lib, req.words);
    if (found.length) common = found;
    else notes.push(`No surface matches "${req.words}": every surface was scored.`);
  }
  // A region with words of its own is scored on the surfaces those name.
  const pools = regions.map((_, i) => {
    const words = req.regionWords?.find((w) => w.region === i + 1)?.words.trim();
    if (!words && given && (given[i].words?.trim() || given[i].kind === "wear")) {
      const found = surfacesForGiven(lib, given[i]);
      if (given[i].words?.trim() && !surfacesFor(lib, given[i].words!).length) notes.push(`Region ${i + 1}: no surface matches all of "${given[i].words}"${found.length ? ": the nearest kinds were scored" : ""}.`);
      return found.length ? new Set(found) : undefined;
    }
    if (!words) return undefined;
    const found = surfacesFor(lib, words);
    if (!found.length) notes.push(`Region ${i + 1}: no surface matches "${words}".`);
    return found.length ? new Set(found) : undefined;
  });
  const lost = (req.regionWords ?? []).filter((w) => w.region < 1 || w.region > regions.length);
  if (lost.length) notes.push(`The picture has ${regions.length} region${regions.length === 1 ? "" : "s"}: the words for ${lost.map((w) => w.region).join(", ")} were not used.`);
  const inCommon = new Set(common);
  const templates = every.filter((t) => inCommon.has(t) || pools.some((p) => p?.has(t)));

  // Their textures and measures (once; kept in the cache).
  const looks = readLooks(dir);
  // So a color looked up later on a surface (colorOrNew) is judged as it is here, whoever calls the core.
  for (const [texture, m] of Object.entries(looks.textures)) if (m) setSurfaceMean(texture, m.mean);
  const todo = templates.filter((t) => !(t.textures.color!.toLowerCase() in looks.textures) || (bumpsOf(t) && !(bumpsOf(t)! in looks.bumps)));
  if (todo.length) {
    progress(`Reading ${todo.length} surfaces' textures (once)`);
    let done = 0;
    for (const t of todo) {
      await loadSurfaceTextures(bridge, lib, dir, [t.path]);
      const key = t.textures.color!.toLowerCase(), bumps = bumpsOf(t);
      if (!(key in looks.textures)) {
        const measured = measureColor(dir, key);
        looks.textures[key] = measured ?? null;
        if (measured) setSurfaceMean(key, measured.mean);
      }
      if (bumps && !(bumps in looks.bumps)) looks.bumps[bumps] = measureBumps(dir, bumps) ?? null;
      progress("Reading surfaces' textures", ++done, todo.length);
    }
    fs.writeFileSync(path.join(dir, LooksName), JSON.stringify(looks));
  }
  const missing = templates.filter((t) => !looks.textures[t.textures.color!.toLowerCase()]).length;
  if (missing) notes.push(`${missing} surfaces' color textures could not be read: they are scored by color as their swatches show it, with no look.`);

  progress("Scoring surfaces");
  const dataCache = new Map<string, number>();
  const surfaces = templates.map((t) => {
    const color = looks.textures[t.textures.color!.toLowerCase()] ?? undefined;
    const bumps = bumpsOf(t) ? looks.bumps[bumpsOf(t)!] : undefined;
    // A flat color texture: the detail is all in the bumps, so their look stands for the surface's.
    // Not with the part's own normal map: then the bumps are matched as bumps.
    const inBumps = !normalMap && !!color && !!bumps && color.looks[0].strength < 0.01;
    const m = color ? { mean: color.mean, tint: color.tint, looks: inBumps ? bumps.looks : color.looks, inBumps } : undefined;
    const relief = reliefOf(t, bumps);
    const colors = t.colors.map((c) => {
      const shown = shownPreset(c.name, c.rgb, m?.mean);
      return { name: c.name, rgb: c.rgb, shown, lab: toLab(shown) };
    });
    const rough = req.roughness !== undefined ? shineValues(dir, t, "rough", dataCache) : [];
    const metal = req.metal !== undefined ? shineValues(dir, t, "metal", dataCache) : [];
    return { t, m, relief, bumps, colors, rough, metal };
  });

  const result: MatchRegion[] = regions.map((r, index) => {
    const target = toLab(r.rgb);
    const pool = pools[index] ?? inCommon;
    const wear = given?.[index].kind === "wear";
    const scored = surfaces.filter(({ t }) => pool.has(t)).map(({ t, m, relief: ownRelief, bumps, colors, rough, metal }) => {
      let best = colors[0], bd = Infinity;
      for (const c of colors) {
        const d = Math.hypot(c.lab[0] - target[0], c.lab[1] - target[1], c.lab[2] - target[2]);
        if (d < bd) { bd = d; best = c; }
      }
      const near = m ? closestLook(r.look, m.looks, wear ? lookDistance : lookFrom, req.tile && r.side / (req.tile * (t.tiling || 1))) : undefined;
      const look = near?.look ?? { strength: 0, fineness: 0.5, direction: 0 };
      const ld = near ? near.distance : 1;
      const nearest = <T extends { value: number }>(list: T[], v?: number) => (v === undefined || !list.length ? undefined : list.reduce((a, b) => (Math.abs(b.value - v) < Math.abs(a.value - v) ? b : a)));
      // The part's shine is its paint's: wear keeps its surface's own.
      const ro = wear ? undefined : nearest(rough, req.roughness), me = wear ? undefined : nearest(metal, req.metal);
      // Scaled so 1 is "clearly off" in each: color 0.1 in OKLab, look 1, shine 0.4. A new color costs a little, as it is a change.
      // How close a new color comes: exact, unless the surface is too dark for it; then the nearer of that and the preset.
      const made = bd > (wear ? WearColor : SameColor) ? presetFor(r.rgb, m?.mean) : undefined;
      const madeLab = made && !made.reached ? toLab(presetOnScreen(made.preset, m?.mean)) : undefined;
      const md = madeLab ? Math.hypot(madeLab[0] - target[0], madeLab[1] - target[1], madeLab[2] - target[2]) : 0;
      const newColor = !!made && md < bd - SameColor;
      // A new color costs next to nothing, a little more the farther it is from any the surface comes in (dark grey gold).
      const colorTerm = wear ? (newColor ? 0.4 + Math.min(0.6, bd) + Math.min(0.9, md / 0.1) : Math.min(1.3, bd / 0.2)) : newColor ? 0.05 + 0.5 * Math.min(0.3, bd) + Math.min(1.1, md / 0.1) : Math.min(1.3, bd / 0.1);
      // The bumps preset that adds what the part calls for, and what is still too much (or too little) of it.
      const bu = r.bumps && bumps ? closestBumps(t, bumps, r.bumps.add) : undefined;
      const extra = bu && r.bumps ? extraBumps(bu.tilt, r.bumps.add) : 0;
      const bumpTerm = r.bumps ? 1.5 * extra + 0.3 * clamp01((slopeOf(r.bumps.add) - slopeOf(bu?.tilt ?? 0)) / 0.1) : 0;
      const own = normalStrength(t, ""), relief = bu && own ? r3((ownRelief * Math.abs(bu.value)) / Math.abs(own)) : ownRelief;
      const shineTerm = (ro ? Math.abs(ro.value - req.roughness!) / 0.4 : 0) + (me ? Math.abs(me.value - req.metal!) / 0.4 : 0);
      // A look read from bumps is a guess at how they shade (scale unverified), so it counts half, and no more than "clearly off".
      const reliefTerm = 0.6 * clamp01((relief - ReliefSeen) / (ReliefFull - ReliefSeen));
      // Colors of its own the region lacks (rust, heat tints) stay under a new color.
      const tintExtra = m && !wear ? Math.max(0, m.tint - r.tint - 0.002) / TintFull : 0;
      // Wear the other way round: a surface plainer than the painted wear is less like it; and a painting's detail says little of a real rust's.
      const tintShort = wear ? 0.5 * clamp01((Math.min(r.tint, TintFull) - (m?.tint ?? 0)) / TintFull) : 0;
      // One region can be a motif (a plaid); one of several is most likely a plain color.
      const motifTerm = regions.length > 1 && unaskedMotif(t, `${req.words ?? ""} ${req.regionWords?.find((w) => w.region === index + 1)?.words ?? ""} ${given?.[index].words ?? ""}`) ? MotifCost : 0;
      const score = r3(colorTerm + (wear ? 0.4 * Math.min(1.5, ld) : m?.inBumps ? 0.4 * Math.min(1, ld) : 0.8 * ld) + reliefTerm + bumpTerm + Math.min(1.5, tintExtra) + tintShort + shineTerm + motifTerm);
      return { t, m, relief, best, bd, look, ld, ro, me, bu, extra, tintExtra, newColor, score };
    });
    scored.sort((a, b) => a.score - b.score);
    // One per surface group first, so the list is not five versions of one leather; then the rest.
    const picked: typeof scored = [], groups = new Set<string>();
    for (const s of scored) {
      if (picked.length >= keep) break;
      const g = `${s.t.category}/${s.t.group}`;
      if (groups.has(g)) continue;
      groups.add(g); picked.push(s);
    }
    for (const s of scored) if (picked.length < keep && !picked.includes(s)) picked.push(s);
    picked.sort((a, b) => a.score - b.score);

    const candidates = picked.map((s): MatchCandidate => {
      const reach = s.newColor ? presetFor(r.rgb, s.m?.mean ?? [0.5, 0.5, 0.5]) : undefined;
      const why = [
        s.newColor ? `no color the same (nearest ${r3(s.bd)}); a new one would be added` : s.bd < 0.02 ? "color the same to the eye" : `color close (${r3(s.bd)})`,
        !s.m ? "look unknown" : s.ld < 0.3 ? "look alike" : s.ld < 0.7 ? "look somewhat alike" : "look differs",
        s.m?.inBumps ? "its detail is in its bumps" : "",
        s.relief > ReliefSeen ? "it has raised shapes of its own" : "",
        s.tintExtra > 0.3 ? "it has other colors of its own" : "",
        s.extra > 0 ? "bumpier than the part" : s.bu ? (s.bu.value ? `bumps at ${r3(s.bu.value)}` : "its bumps turned off") : "",
        s.ro ? `roughness ${s.ro.value} (${s.ro.name})` : "",
        s.me ? `metal ${s.me.value} (${s.me.name})` : "",
        reach && !reach.reached ? "too dark to reach the color in full" : "",
      ].filter(Boolean).join("; ");
      return {
        surface: s.t.path, title: s.t.title, category: s.t.category, group: s.t.group,
        color: { name: s.best.name, plain: plainColorName(s.best.shown), hex: swatchHex(s.best.shown), distance: r3(s.bd), rgb: s.best.rgb },
        newColor: s.newColor,
        ...(reach ? { newColorReached: reach.reached } : {}),
        ...(s.ro ? { roughness: s.ro } : {}), ...(s.me ? { metal: s.me } : {}),
        ...(s.bu?.name ? { bumps: { name: s.bu.name, value: s.bu.value } } : {}),
        look: s.look, lookDistance: s.ld, relief: s.relief, score: s.score, why,
      };
    });
    const ownPattern = !wear && r.look.strength >= PatternSeen && candidates.every((c) => lookDistance(r.look, c.look) >= PatternUnlike)
      // Slivers of painted edges and shadow have strong detail too, but no pattern, and no piece to make a surface from.
      && hasPiece(r.inside, bw, bh);
    return { index, share: r3(r.share), ...(ownPattern ? { ownPattern } : {}), color: { hex: swatchHex(r.rgb), plain: plainColorName(r.rgb), rgb: r.rgb.map(r3) as Rgb }, look: r.look, ...(given ? { kind: given[index].kind ?? "paint" } : {}), ...(r.bumps ? { bumps: r.bumps } : {}), ...(others?.[index].length ? { alsoCovers: others[index] } : {}), candidates };
  });

  const out: MatchResult = { picture: { file: req.file, width: full.width, height: full.height }, regions: result, surfaces: templates.length, notes };
  if (req.labels && given) {
    const sharp = shrink(full, LabelSide), at = givenAt(sharp, LabelSide);
    out.labelMap = { width: sharp.width, height: sharp.height, labels: Int16Array.from(at.labels), masks: at.masks };
  } else if (req.labels) {
    // For masks: each pixel's region from the picture as it is, not smoothed, so fine detail (rust speckled
    // over paint, scratches) stays in the masks; the regions themselves were found on the picture smoothed.
    const order = new Map(regions.map((r, i) => [r.j, i]));
    const sharp = sharpPicture, sn = sharp.width * sharp.height;
    const fine = smoothLab(sharp, 0, (x, y) => isUsed(sharp, x, y));
    const labels = new Int16Array(sn);
    for (let i = 0; i < sn; i++) labels[i] = strokes ? order.get(strokes.labels[i]) ?? -1 : Number.isNaN(fine[i * 3]) ? -1 : order.get(nearestCenter([fine[i * 3], fine[i * 3 + 1], fine[i * 3 + 2]], split.centers)) ?? -1;
    out.labelMap = { width: sharp.width, height: sharp.height, labels };
  }
  if (strokes) notes.push(`${strokes.found === 1 ? "One color was" : `${strokes.found} colors were`} found in thin strokes, such as lettering: ${strokes.found === 1 ? "it is a region" : "they are regions"} of its own.`.replace("they are regions of its own", "they are regions of their own"));
  if (!given && regions.length === 1 && most > 1) notes.push("The picture reads as one material: one region.");

  if (req.pictures) {
    progress("Drawing pictures");
    const folder = path.join(dir, "match");
    fs.mkdirSync(folder, { recursive: true });
    const id = crypto.createHash("sha1").update(`${req.file}:${fs.statSync(req.file).mtimeMs}:${JSON.stringify({ ...req, labels: undefined })}`).digest("hex").slice(0, 12);
    // The region map: each region painted in its color, the unused parts dark.
    const map = new Uint8Array(bn * 4);
    const colorOf = new Map(regions.map((r) => [r.j, r.rgb]));
    for (let i = 0; i < bn; i++) {
      const c = label[i] >= 0 ? colorOf.get(label[i])! : ([0.08, 0.08, 0.08] as Rgb);
      for (let k = 0; k < 3; k++) map[i * 4 + k] = Math.round(c[k] * 255);
      map[i * 4 + 3] = 255;
    }
    out.regionMap = path.join(folder, `${id}-regions.png`);
    writePngFile(out.regionMap, bw, bh, map);
    const byPath = new Map(templates.map((t) => [t.path, t]));
    result.forEach((region, ri) => {
      const r = regions[ri];
      // The region's sample: the square of its inside pixels around their middle.
      let cx = 0, cy = 0, cn = 0;
      for (let i = 0; i < bn; i++) if (r.inside[i]) { cx += i % bw; cy += Math.floor(i / bw); cn++; }
      cx = cn ? cx / cn : bw / 2; cy = cn ? cy / cn : bh / 2;
      // The nearest inside pixel to the middle, in case the region is ring-shaped.
      let best = 0, bd = Infinity;
      for (let i = 0; i < bn; i++) if (r.inside[i]) { const d = (i % bw - cx) ** 2 + (Math.floor(i / bw) - cy) ** 2; if (d < bd) { bd = d; best = i; } }
      const side = Math.min(sampleTile, bw, bh), x0 = Math.max(0, Math.min(bw - side, (best % bw) - side / 2)), y0 = Math.max(0, Math.min(bh - side, Math.floor(best / bw) - side / 2));
      const tiles = 1 + region.candidates.length, gap = 4, W = tiles * sampleTile + (tiles - 1) * gap;
      const strip = new Uint8Array(W * sampleTile * 4);
      for (let y = 0; y < sampleTile; y++) for (let x = 0; x < sampleTile; x++) {
        const sx = Math.floor(x0 + (x * side) / sampleTile), sy = Math.floor(y0 + (y * side) / sampleTile), so = (sy * bw + sx) * 4, o = (y * W + x) * 4;
        // Only the region's own pixels; the rest (other regions, padding) a flat dark grey.
        const mine = label[sy * bw + sx] === r.j;
        for (let k = 0; k < 3; k++) strip[o + k] = mine ? big.data[so + k] : 20;
        strip[o + 3] = 255;
      }
      region.candidates.forEach((c, ci) => {
        const t = byPath.get(c.surface)!;
        const mean = looks.textures[t.textures.color!.toLowerCase()]?.mean;
        const preset = c.newColor ? presetFor(region.color.rgb, mean ?? [0.5, 0.5, 0.5]).preset : c.color.rgb;
        const tile = surfaceTile(dir, t, shownColor(c.color.name) && !c.newColor ? (shownColor(c.color.name)!.map(toLinear).map((v, k) => v / (2 * (mean?.[k] ?? 0.5))) as Rgb) : preset);
        c.picture = path.join(folder, `${id}-r${ri + 1}-c${ci + 1}.png`);
        writePngFile(c.picture, sampleTile, sampleTile, tile);
        const left = (ci + 1) * (sampleTile + gap);
        for (let y = 0; y < sampleTile; y++) strip.set(tile.subarray(y * sampleTile * 4, (y + 1) * sampleTile * 4), (y * W + left) * 4);
      });
      region.strip = path.join(folder, `${id}-r${ri + 1}.png`);
      writePngFile(region.strip, W, sampleTile, strip);
    });
  }
  progress("Done");
  return out;
}
