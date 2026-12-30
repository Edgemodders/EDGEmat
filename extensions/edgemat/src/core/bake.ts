// The bake (M5; design, "Phases"): a layered material's look as the game draws it, as plain maps in the
// mesh's UV space. This first part is the color. Each layer's surface texture, tiled, under its color
// preset, mixed through the layers' coverage (masks and microblends, masks.ts), all in linear light.
//
// Hypotheses, to check against in-game screenshots (behavior spec, section 5):
// - Preset colors are linear. First evidence 2026-11-16: the Cowboy hat's felt preset, 0.465 grey,
//   shows light grey in the game (182 of 255 read as linear, 119 as a screen value).
// - A surface's color texture is detail around a neutral middle: the three measured on 2026-11-16 (felt,
//   plastic, croc leather) average 186 to 188 of 255, 0.5 in linear. So color = preset × 2 × texture.
// - The tiling is the layer's matTile times the surface's own multiplier (describeSetup's `tiling`).
// Not used yet: colorMaskLevels, ratio and normals (later parts of the bake).
//
// The shine (bakeShine): each layer's roughness and metal maps, tiled as the color, through its In preset
// and then its Out preset (each a × x + b, behavior spec section 3, clamped to 0 to 1), mixed by the
// same coverage. The order of In and Out and the clamping are hypotheses, to check against the game.
//
// The bumps (bakeNormal): each layer's normal map, tiled as the color, its X and Y times the layer's
// normal strength preset, mixed by the same coverage, then laid over the material's global normal (a
// garment's folds) by the whiteout blend (behavior spec section 5's hypothesis). A layer's microblend adds
// its own normal (red and green of its texture), tiled as it cuts the mask, at the layer's
// microblendNormalStrength (negative turns it over). Maps keep the game's convention, green
// pointing down (DirectX; test "Normal check", 2026-11-15).
// Surface textures come from the user's game through REDbridge and are cached under `dir`; nothing here
// ships with EDGEmat.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { wholeTexture, wholeTextureFile } from "./images";
import { ownTemplateArchive, templatesByPath, type LevelPreset, type Library, type PresetKind, type Template } from "./library";
import { resize } from "./maps";
import { coverage, CutVersion, MaskSize } from "./masks";
import { readMicroblend, readMicroblendNormal, type MicroblendNormal } from "./microblend";
import type { OpenedSetup } from "./openSetup";
import { onDisk } from "./project";
import { flatTextureValue } from "./surface";

/** The baked map's side, in pixels. */
export const BakeSize = 1024;
/** Sizes a bake can have: the usual one, and larger ones for a part so large that a pixel would span centimetres (EDGEmat #34). */
export type BakeSide = 1024 | 2048 | 4096;
/** The bake size for a side asked for in pixels: the next one up, 4096 at most. */
export const bakeSide = (size?: number): BakeSide => (!size || !(size > 1024) ? 1024 : size <= 2048 ? 2048 : 4096);
/** Surface textures are read at most this size on a side. */
const TextureSide = 512;
/** The same for a larger bake, where one repeat of the surface covers more pixels than TextureSide. */
const FineTextureSide = 1024;
/** How large a surface's textures are read for a layer tiled `tiling` times in a bake of `size`. */
export const textureSide = (size: number, tiling: number): number => (size > BakeSize && size / (tiling || 1) > TextureSide ? FineTextureSide : TextureSide);
/** What no layer covers: a dark grey, as the flat color map shows it. */
export const Uncovered = 0.12;

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** A surface texture in linear light, with its smaller versions for distant (finely tiled) sampling. */
interface Mips {
  levels: { size: number; rgb: Float32Array }[];
}

const mipsRead = new Map<string, Mips | null>();
/** The keys in mipsRead of FineTextureSide textures (about 20 MB each), kept for one render only. */
const fineRead = new Set<string>();

/** Lets go of the large textures read for a larger bake. */
export function releaseFineTextures(): void {
  for (const k of fineRead) mipsRead.delete(k);
  fineRead.clear();
}

/** Box-filtered halves down to one pixel. The texture is made square by sampling, which tiling hides. `raw`: data maps (roughness, metal), kept as stored, not taken to linear light. */
function makeMips(png: PNG, raw = false): Mips {
  let size = 1;
  while (size * 2 <= Math.min(png.width, png.height)) size *= 2;
  const rgb = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sx = Math.floor((x * png.width) / size), sy = Math.floor((y * png.height) / size);
    const o = (sy * png.width + sx) * 4;
    for (let k = 0; k < 3; k++) rgb[(y * size + x) * 3 + k] = raw ? png.data[o + k] / 255 : toLinear(png.data[o + k] / 255);
  }
  const levels = [{ size, rgb }];
  while (levels[levels.length - 1].size > 1) {
    const prev = levels[levels.length - 1], s = prev.size / 2, next = new Float32Array(s * s * 3);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let k = 0; k < 3; k++) {
      const at = (dx: number, dy: number) => prev.rgb[((y * 2 + dy) * prev.size + x * 2 + dx) * 3 + k];
      next[(y * s + x) * 3 + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
    }
    levels.push({ size: s, rgb: next });
  }
  return { levels };
}

/** A surface texture's cached PNG (loadSurfaceTextures), whether it is there yet or not. */
export function surfaceTextureFile(dir: string, gamePath: string, side = TextureSide): string {
  return wholeTextureFile(dir, { gamePath }, side);
}

/** A cached surface texture, or undefined when it is not cached yet (loadSurfaceTextures) or unreadable. */
function readSurfaceTexture(dir: string, gamePath: string, raw = false, side = TextureSide): Mips | undefined {
  const file = wholeTextureFile(dir, { gamePath }, side);
  const key = raw ? `${file}|raw` : file;
  if (side !== TextureSide) {
    if (!fs.existsSync(file)) return readSurfaceTexture(dir, gamePath, raw);
    fineRead.add(key);
  }
  if (mipsRead.has(key)) return mipsRead.get(key) ?? undefined;
  if (!fs.existsSync(file)) return undefined;
  let mips: Mips | null = null;
  try {
    mips = makeMips(PNG.sync.read(fs.readFileSync(file)), raw);
  } catch {
    // Drawn with a neutral texture instead.
  }
  mipsRead.set(key, mips);
  return mips ?? undefined;
}

/**
 * A surface color texture's mean, in linear light (its smallest mip), as the bake multiplies a color preset
 * by it. Undefined when the texture is not cached yet (loadSurfaceTextures) or cannot be read.
 */
export function surfaceMeanLinear(dir: string, gamePath: string): [number, number, number] | undefined {
  const mips = readSurfaceTexture(dir, gamePath);
  const last = mips?.levels[mips.levels.length - 1];
  return last ? [last.rgb[0], last.rgb[1], last.rgb[2]] : undefined;
}

/** A normal map with no bumps: none, or one of the game's flat defaults (a surface's `default_n.xbm`, the engine's `normal.xbm`). */
export function isFlatNormal(texture?: string): boolean {
  return !texture || /(^|\\)surfaces\\materials\\default\\default_n\.xbm$|^engine\\textures\\editor\\normal\.xbm$/i.test(texture);
}

/** The surface textures of these templates (game paths), cached for bakeColor, bakeShine and bakeNormal: color, roughness, metal and normal (not the game's flat defaults). One that fails is left out. `side`: how large (textureSide). */
export async function loadSurfaceTextures(bridge: BridgeClient, lib: Library | undefined, dir: string, templates: string[], side = TextureSide): Promise<void> {
  const byPath = templatesByPath(lib);
  for (const t of new Set(templates.map((p) => p.toLowerCase()))) {
    const textures = byPath.get(t)?.textures;
    // A surface made from a picture (newSurface.ts): its textures are the project's, not in the game.
    const archive = ownTemplateArchive(t);
    for (const texture of [textures?.color, textures?.roughness, textures?.metalness, isFlatNormal(textures?.normal) ? undefined : textures?.normal]) {
      if (!texture || (texture !== textures?.color && flatTextureValue(texture) !== undefined)) continue;
      const own = archive ? onDisk(archive, texture) : undefined;
      await wholeTexture(bridge, dir, { gamePath: texture, ...(own && fs.existsSync(own) ? { from: own } : {}) }, side).catch(() => undefined);
    }
  }
}

/** What a larger bake adds to its cache name, so the usual size keeps the names it had: its side, and how large its textures were read. */
const larger = (S: BakeSide, mips: (Mips | undefined)[]) => (S === BakeSize ? [] : [S, mips.map((m) => m?.levels[0].size)]);

/** Bilinear sample of a mip level at texture coordinates (u, v), wrapping. Writes into `out`. */
function sample(level: Mips["levels"][number], u: number, v: number, out: number[]): void {
  const s = level.size;
  const fx = (u - Math.floor(u)) * s - 0.5, fy = (v - Math.floor(v)) * s - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const wrap = (i: number) => ((i % s) + s) % s;
  const a = (wrap(y0) * s + wrap(x0)) * 3, b = (wrap(y0) * s + wrap(x0 + 1)) * 3;
  const c = (wrap(y0 + 1) * s + wrap(x0)) * 3, d = (wrap(y0 + 1) * s + wrap(x0 + 1)) * 3;
  const r = level.rgb;
  for (let k = 0; k < 3; k++) out[k] = (r[a + k] * (1 - tx) + r[b + k] * tx) * (1 - ty) + (r[c + k] * (1 - tx) + r[d + k] * tx) * ty;
}

/** Bilinear sample of a MaskSize weight map at UV (u, v), clamped at the edges. */
function weightAt(w: Float32Array, u: number, v: number): number {
  const fx = Math.min(MaskSize - 1, Math.max(0, u * MaskSize - 0.5)), fy = Math.min(MaskSize - 1, Math.max(0, v * MaskSize - 0.5));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(MaskSize - 1, x0 + 1), y1 = Math.min(MaskSize - 1, y0 + 1);
  const tx = fx - x0, ty = fy - y0;
  return (w[y0 * MaskSize + x0] * (1 - tx) + w[y0 * MaskSize + x1] * tx) * (1 - ty) + (w[y1 * MaskSize + x0] * (1 - tx) + w[y1 * MaskSize + x1] * tx) * ty;
}

/**
 * The setup's color as the game draws it (hypotheses above), `S` square in texture space, written to
 * the cache under `dir`. Undefined without a mask set. Surface textures not cached yet (loadSurfaceTextures)
 * are drawn neutral, so the colors still come out right, without their grain.
 */
export function bakeColor(o: OpenedSetup, lib: Library | undefined, dir: string, S: BakeSide = BakeSize): string | undefined {
  const { masks, setup, info } = o;
  if (!masks) return undefined;
  lib ??= o.templates;
  const byPath = templatesByPath(lib);
  const layers = info.layers.map((l, i) => {
    const r = setup.layers[i];
    const mb = l.shown ? readMicroblend(dir, r.microblend) : undefined;
    const texture = byPath.get(r.material.toLowerCase())?.textures.color;
    return {
      shown: l.shown,
      opacity: r.opacity,
      microblend: mb && { mask: mb, tile: r.mbTile, offsetU: r.microblendOffsetU, offsetV: r.microblendOffsetV },
      // A color the surface lacks shows white in the game (in-game test R1-A); describeSetup gives it as 1, 1, 1.
      color: (l.color?.rgb ?? [0.5, 0.5, 0.5]).map((c) => Math.max(0, c)),
      tiling: l.tiling || 1,
      offset: [r.offsetU, r.offsetV],
      texture,
      mips: texture ? readSurfaceTexture(dir, texture, false, textureSide(S, l.tiling)) : undefined,
    };
  });

  const stamp = "file" in o.source && fs.existsSync(o.source.file) ? fs.statSync(o.source.file).mtimeMs : "";
  const id = "file" in o.source ? o.source.file : o.source.gamePath;
  const key = crypto.createHash("sha1")
    .update(JSON.stringify(["bake-color-1", CutVersion, id, stamp, masks.files[0], layers.map((l) => [l.shown, l.opacity, l.color, l.tiling, l.offset, l.texture, !!l.mips, l.microblend && [setup.layers[layers.indexOf(l)].microblend, l.microblend.tile, l.microblend.offsetU, l.microblend.offsetV, l.microblend.mask.size]]), ...larger(S, layers.map((l) => l.mips))]))
    .digest("hex").slice(0, 20);
  const file = path.join(dir, "bakes", `${key}.color.png`);
  if (fs.existsSync(file)) return file;

  const { weights, remain } = coverage(masks, layers);
  const rgb = new Float32Array(S * S * 3);
  const texel = [0, 0, 0];
  for (const [i, w] of weights) {
    const l = layers[i];
    const mips = l.mips;
    // The mip level whose texels are about one baked pixel: the tiling spreads the texture over fewer pixels.
    const level = mips ? mips.levels[Math.min(mips.levels.length - 1, Math.max(0, Math.round(Math.log2((l.tiling * mips.levels[0].size) / S))))] : undefined;
    for (let y = 0; y < S; y++) {
      const v = (y + 0.5) / S;
      for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S;
        const cw = weightAt(w, u, v);
        if (cw <= 0) continue;
        if (level) sample(level, u * l.tiling + l.offset[0], v * l.tiling + l.offset[1], texel);
        else texel[0] = texel[1] = texel[2] = 0.5;
        const p = (y * S + x) * 3;
        for (let k = 0; k < 3; k++) rgb[p + k] += cw * l.color[k] * 2 * texel[k];
      }
    }
  }
  const out = new PNG({ width: S, height: S });
  const grey = toLinear(Uncovered);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = y * S + x;
    const left = weightAt(remain, (x + 0.5) / S, (y + 0.5) / S);
    for (let k = 0; k < 3; k++) out.data[p * 4 + k] = Math.round(toScreen(Math.min(1, rgb[p * 3 + k] + left * grey)) * 255);
    out.data[p * 4 + 3] = 255;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(out));
  return file;
}

/**
 * Where a car body's clear coat is (vehicle_destr_blendshape.mt, M5 step 4): what the setup's layers from
 * `min` to `max` cover once every layer above them is laid over (their share of each pixel), as a grey PNG
 * in the mask's size, white where coated. The game's CoatLayerMin and CoatLayerMax, read as an inclusive
 * range of layers (player cars 0 to 0: the paint; a max below the min, as on their LOD bodies, no coat).
 * Undefined without a mask set, or where the range covers nothing. `most`: the largest share, 0 to 1.
 */
export function bakeCoat(o: OpenedSetup, dir: string, min: number, max: number): { file: string; most: number } | undefined {
  const { masks, setup, info } = o;
  if (!masks || max < min) return undefined;
  const layers = info.layers.map((l, i) => {
    const r = setup.layers[i];
    const mb = l.shown ? readMicroblend(dir, r.microblend) : undefined;
    return { shown: l.shown, opacity: r.opacity, microblend: mb && { mask: mb, tile: r.mbTile, offsetU: r.microblendOffsetU, offsetV: r.microblendOffsetV } };
  });
  const stamp = "file" in o.source && fs.existsSync(o.source.file) ? fs.statSync(o.source.file).mtimeMs : "";
  const id = "file" in o.source ? o.source.file : o.source.gamePath;
  const key = crypto.createHash("sha1")
    .update(JSON.stringify(["bake-coat-1", CutVersion, id, stamp, masks.files[0], min, max, layers.map((l, i) => [l.shown, l.opacity, l.microblend && [setup.layers[i].microblend, l.microblend.tile, l.microblend.offsetU, l.microblend.offsetV, l.microblend.mask.size]])]))
    .digest("hex").slice(0, 20);
  const file = path.join(dir, "bakes", `${key}.coat.png`);
  const none = path.join(dir, "bakes", `${key}.nocoat`);
  if (fs.existsSync(none)) return undefined;
  const { weights } = coverage(masks, layers);
  const n = MaskSize * MaskSize;
  const share = new Float32Array(n);
  for (const [i, w] of weights) if (i >= min && i <= max) for (let p = 0; p < n; p++) share[p] += w[p];
  let most = 0;
  for (let p = 0; p < n; p++) most = Math.max(most, Math.min(1, share[p]));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (most < 0.01) {
    fs.writeFileSync(none, "");
    return undefined;
  }
  if (!fs.existsSync(file)) {
    const png = new PNG({ width: MaskSize, height: MaskSize });
    for (let p = 0; p < n; p++) {
      const g = Math.round(Math.min(1, share[p]) * 255);
      png.data.set([g, g, g, 255], p * 4);
    }
    fs.writeFileSync(file, PNG.sync.write(png));
  }
  return { file, most };
}

/** What no layer covers: rough, not metal. */
const UncoveredShine = { roughness: 1, metalness: 0 };
/** Below this nowhere, a metal map is left out (the 3D view then draws no metal at all). */
const SomeMetal = 0.01;

/** A layer's level preset by name; a name the surface lacks (or None) falls back to the surface's default, then to no change. */
export function levelPreset(t: Template | undefined, kind: Extract<PresetKind, "roughLevelsIn" | "roughLevelsOut" | "metalLevelsIn" | "metalLevelsOut">, name: string): LevelPreset {
  const list = t?.[kind] ?? [];
  return list.find((p) => p.name === name) ?? list.find((p) => p.name === t?.defaults[kind]) ?? { name: "", scale: 1, bias: 0 };
}

/**
 * The setup's shine as the game draws it (hypotheses at the top), `S` square in texture space, as
 * grey PNGs in the cache under `dir`: `roughness` (white is rough) and `metalness` (white is metal; left
 * out when nothing is metal). Undefined without a mask set. Textures not cached yet (loadSurfaceTextures)
 * are taken as mid grey.
 */
export function bakeShine(o: OpenedSetup, lib: Library | undefined, dir: string, S: BakeSide = BakeSize): { roughness: string; metalness?: string } | undefined {
  const { masks, setup, info } = o;
  if (!masks) return undefined;
  lib ??= o.templates;
  const byPath = templatesByPath(lib);
  const channel = (texture: string | undefined, fallback: number, side: number) => {
    const flat = texture ? flatTextureValue(texture) : fallback;
    return { texture, flat, mips: flat === undefined && texture ? readSurfaceTexture(dir, texture, true, side) : undefined };
  };
  const layers = info.layers.map((l, i) => {
    const r = setup.layers[i];
    const t = byPath.get(r.material.toLowerCase());
    const mb = l.shown ? readMicroblend(dir, r.microblend) : undefined;
    return {
      shown: l.shown,
      opacity: r.opacity,
      microblend: mb && { mask: mb, tile: r.mbTile, offsetU: r.microblendOffsetU, offsetV: r.microblendOffsetV },
      tiling: l.tiling || 1,
      offset: [r.offsetU, r.offsetV],
      // Without a template the game's defaults: white roughness, black metal.
      rough: { ...channel(t?.textures.roughness, 1, textureSide(S, l.tiling)), levels: [levelPreset(t, "roughLevelsIn", r.roughLevelsIn), levelPreset(t, "roughLevelsOut", r.roughLevelsOut)] },
      metal: { ...channel(t?.textures.metalness, 0, textureSide(S, l.tiling)), levels: [levelPreset(t, "metalLevelsIn", r.metalLevelsIn), levelPreset(t, "metalLevelsOut", r.metalLevelsOut)] },
    };
  });

  const stamp = "file" in o.source && fs.existsSync(o.source.file) ? fs.statSync(o.source.file).mtimeMs : "";
  const id = "file" in o.source ? o.source.file : o.source.gamePath;
  const key = crypto.createHash("sha1")
    .update(JSON.stringify(["bake-shine-1", CutVersion, id, stamp, masks.files[0], layers.map((l, i) => [l.shown, l.opacity, l.tiling, l.offset, l.microblend && [setup.layers[i].microblend, l.microblend.tile, l.microblend.offsetU, l.microblend.offsetV, l.microblend.mask.size], [l.rough.texture, l.rough.flat, !!l.rough.mips, l.rough.levels], [l.metal.texture, l.metal.flat, !!l.metal.mips, l.metal.levels]]), ...larger(S, layers.flatMap((l) => [l.rough.mips, l.metal.mips]))]))
    .digest("hex").slice(0, 20);
  const roughFile = path.join(dir, "bakes", `${key}.roughness.png`);
  const metalFile = path.join(dir, "bakes", `${key}.metalness.png`);
  const noMetal = path.join(dir, "bakes", `${key}.nometal`);
  if (fs.existsSync(roughFile) && (fs.existsSync(metalFile) || fs.existsSync(noMetal))) return { roughness: roughFile, metalness: fs.existsSync(metalFile) ? metalFile : undefined };

  const { weights, remain } = coverage(masks, layers);
  const rough = new Float32Array(S * S), metal = new Float32Array(S * S);
  const texel = [0, 0, 0];
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  for (const [i, w] of weights) {
    const l = layers[i];
    for (const [ch, into] of [[l.rough, rough], [l.metal, metal]] as const) {
      const [inP, outP] = ch.levels;
      const through = (x: number) => clamp01(outP.scale * clamp01(inP.scale * x + inP.bias) + outP.bias);
      const level = ch.mips ? ch.mips.levels[Math.min(ch.mips.levels.length - 1, Math.max(0, Math.round(Math.log2((l.tiling * ch.mips.levels[0].size) / S))))] : undefined;
      const fixed = level ? undefined : through(ch.flat ?? 0.5);
      for (let y = 0; y < S; y++) {
        const v = (y + 0.5) / S;
        for (let x = 0; x < S; x++) {
          const u = (x + 0.5) / S;
          const cw = weightAt(w, u, v);
          if (cw <= 0) continue;
          let value = fixed;
          if (value === undefined) {
            sample(level!, u * l.tiling + l.offset[0], v * l.tiling + l.offset[1], texel);
            value = through(texel[0]);
          }
          into[y * S + x] += cw * value;
        }
      }
    }
  }
  const roughPng = new PNG({ width: S, height: S }), metalPng = new PNG({ width: S, height: S });
  let most = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = y * S + x;
    const left = weightAt(remain, (x + 0.5) / S, (y + 0.5) / S);
    const r = Math.round(clamp01(rough[p] + left * UncoveredShine.roughness) * 255);
    const m = clamp01(metal[p] + left * UncoveredShine.metalness);
    most = Math.max(most, m);
    roughPng.data.set([r, r, r, 255], p * 4);
    metalPng.data.set([Math.round(m * 255), Math.round(m * 255), Math.round(m * 255), 255], p * 4);
  }
  fs.mkdirSync(path.dirname(roughFile), { recursive: true });
  fs.writeFileSync(roughFile, PNG.sync.write(roughPng));
  if (most < SomeMetal) {
    fs.writeFileSync(noMetal, "");
    return { roughness: roughFile };
  }
  fs.writeFileSync(metalFile, PNG.sync.write(metalPng));
  return { roughness: roughFile, metalness: metalFile };
}

/** Bilinear sample of a microblend normal's level at (u, v), wrapping: X and Y from -1 to 1 into out[0] and out[1]. */
function sampleXY(n: MicroblendNormal["levels"][number], u: number, v: number, out: number[]): void {
  const s = n.size;
  const fx = (u - Math.floor(u)) * s - 0.5, fy = (v - Math.floor(v)) * s - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const wrap = (i: number) => ((i % s) + s) % s;
  const a = (wrap(y0) * s + wrap(x0)) * 2, b = (wrap(y0) * s + wrap(x0 + 1)) * 2;
  const c = (wrap(y0 + 1) * s + wrap(x0)) * 2, d = (wrap(y0 + 1) * s + wrap(x0 + 1)) * 2;
  for (let k = 0; k < 2; k++) {
    out[k] = (n.xy[a + k] * (1 - tx) + n.xy[b + k] * tx) * (1 - ty) + (n.xy[c + k] * (1 - tx) + n.xy[d + k] * tx) * ty;
  }
}

/** A layer's normal strength by preset name; a name the surface lacks (or None) falls back to the surface's default, then to 1. */
export function normalStrength(t: Template | undefined, name: string): number {
  const list = t?.normalStrength ?? [];
  return (list.find((p) => p.name === name) ?? list.find((p) => p.name === t?.defaults.normalStrength))?.value ?? 1;
}

/**
 * The setup's bumps as the game draws them (hypotheses at the top), `S` square in texture space, as a
 * normal map in the cache under `dir`, green pointing down as the game's. `global`: the material's global
 * normal (a garment's folds) as a PNG file, the same convention, laid under the layers' bumps. Undefined
 * without a mask set, or when nothing has bumps (no layer's normal map is cached and no global normal).
 */
export function bakeNormal(o: OpenedSetup, lib: Library | undefined, dir: string, global?: string, S: BakeSide = BakeSize): string | undefined {
  const { masks, setup, info } = o;
  if (!masks) return undefined;
  lib ??= o.templates;
  const byPath = templatesByPath(lib);
  const layers = info.layers.map((l, i) => {
    const r = setup.layers[i];
    const t = byPath.get(r.material.toLowerCase());
    const mb = l.shown ? readMicroblend(dir, r.microblend) : undefined;
    const texture = isFlatNormal(t?.textures.normal) ? undefined : t?.textures.normal;
    return {
      shown: l.shown,
      opacity: r.opacity,
      microblend: mb && { mask: mb, tile: r.mbTile, offsetU: r.microblendOffsetU, offsetV: r.microblendOffsetV },
      tiling: l.tiling || 1,
      offset: [r.offsetU, r.offsetV],
      texture,
      strength: normalStrength(t, r.normalStrength),
      mips: texture ? readSurfaceTexture(dir, texture, true, textureSide(S, l.tiling)) : undefined,
      mbNormal: l.shown && r.microblendNormalStrength ? readMicroblendNormal(dir, r.microblend) : undefined,
      mbStrength: r.microblendNormalStrength,
    };
  });
  if (!global && !layers.some((l) => (l.mips && l.strength) || l.mbNormal)) return undefined;

  const stamp = "file" in o.source && fs.existsSync(o.source.file) ? fs.statSync(o.source.file).mtimeMs : "";
  const id = "file" in o.source ? o.source.file : o.source.gamePath;
  const globalStamp = global && fs.existsSync(global) ? `${global}:${fs.statSync(global).mtimeMs}` : "";
  const key = crypto.createHash("sha1")
    .update(JSON.stringify(["bake-normal-2", CutVersion, id, stamp, masks.files[0], globalStamp, layers.map((l, i) => [l.shown, l.opacity, l.tiling, l.offset, l.microblend && [setup.layers[i].microblend, l.microblend.tile, l.microblend.offsetU, l.microblend.offsetV, l.microblend.mask.size], l.texture, !!l.mips, l.strength, l.mbNormal?.levels[0].size, l.mbStrength]), ...larger(S, layers.map((l) => l.mips))]))
    .digest("hex").slice(0, 20);
  const file = path.join(dir, "bakes", `${key}.normal.png`);
  if (fs.existsSync(file)) return file;

  // The layers' bumps: X and Y (from -1 to 1), each layer's times its strength and coverage.
  const nx = new Float32Array(S * S), ny = new Float32Array(S * S);
  const { weights } = coverage(masks, layers);
  const texel = [0, 0, 0];
  for (const [i, w] of weights) {
    const l = layers[i];
    const own = l.mips && l.strength ? l.mips.levels[Math.min(l.mips.levels.length - 1, Math.max(0, Math.round(Math.log2((l.tiling * l.mips.levels[0].size) / S))))] : undefined;
    // The microblend's bumps, tiled as it cuts the mask (masks.ts), at microblendNormalStrength.
    const mbLevels = l.mbNormal?.levels;
    const mb = mbLevels && l.microblend ? { n: mbLevels[Math.min(mbLevels.length - 1, Math.max(0, Math.round(Math.log2((l.microblend.tile * mbLevels[0].size) / S))))], tile: l.microblend.tile, offU: l.microblend.offsetU, offV: l.microblend.offsetV, k: l.mbStrength } : undefined;
    if (!own && !mb) continue;
    for (let y = 0; y < S; y++) {
      const v = (y + 0.5) / S;
      for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S;
        const cw = weightAt(w, u, v);
        if (cw <= 0) continue;
        const p = y * S + x;
        if (own) {
          sample(own, u * l.tiling + l.offset[0], v * l.tiling + l.offset[1], texel);
          nx[p] += cw * l.strength * (texel[0] * 2 - 1);
          ny[p] += cw * l.strength * (texel[1] * 2 - 1);
        }
        if (mb) {
          sampleXY(mb.n, u * mb.tile + mb.offU, v * mb.tile + mb.offV, texel);
          nx[p] += cw * mb.k * texel[0];
          ny[p] += cw * mb.k * texel[1];
        }
      }
    }
  }
  let base: Uint8Array | undefined;
  if (global) {
    try {
      const g = PNG.sync.read(fs.readFileSync(global));
      base = resize({ width: g.width, height: g.height, data: new Uint8Array(g.data.buffer, g.data.byteOffset, g.data.length) }, S, S, false).data;
    } catch {
      // Drawn without the folds.
    }
  }
  const out = new PNG({ width: S, height: S });
  for (let p = 0; p < S * S; p++) {
    // The layers' normal, then laid over the folds by the whiteout blend (X and Y added, Z multiplied).
    let dx = nx[p], dy = ny[p], dz = 1;
    let l = Math.hypot(dx, dy, dz);
    dx /= l; dy /= l; dz /= l;
    if (base) {
      // Global normal maps keep two channels (blue 0), so Z is rebuilt.
      const gx = base[p * 4] / 127.5 - 1, gy = base[p * 4 + 1] / 127.5 - 1, gz = Math.sqrt(Math.max(0, 1 - gx * gx - gy * gy));
      dx += gx; dy += gy; dz *= gz;
      l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
    }
    out.data[p * 4] = Math.round((dx * 0.5 + 0.5) * 255);
    out.data[p * 4 + 1] = Math.round((dy * 0.5 + 0.5) * 255);
    out.data[p * 4 + 2] = Math.round((dz * 0.5 + 0.5) * 255);
    out.data[p * 4 + 3] = 255;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(out));
  return file;
}
