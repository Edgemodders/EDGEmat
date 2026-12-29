// Mask sets (.mlmask): one greyscale mask per layer, white where the layer shows (behavior spec,
// section 4). Exported through REDbridge (WolvenKit's export writes one PNG per layer), scaled to 512
// px and cached. From the masks and each layer's color, a flat color map of the setup in the garment's
// texture (UV) space, each layer's share of it, and which layer shows where.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { once } from "./inFlight";
import type { MicroblendMask } from "./microblend";
import { onDisk } from "./project";
import { writeThumbnail } from "./thumbnail";

export const MaskSize = 512;
/** The pick map's side: which layer shows, sampled on a grid this size. */
export const PickSize = 128;

export type MaskSource = { gamePath: string } | { file: string };

export interface MaskSet {
  /** The game path or file of the .mlmask. */
  source: MaskSource;
  name: string;
  count: number;
  /** One 512 px greyscale PNG per layer, in layer order. */
  files: string[];
}

const sourceText = (s: MaskSource) => ("gamePath" in s ? s.gamePath : s.file);

/** The .mlmask files in a game folder, best match for the setup's file name first. */
export async function maskSetsBeside(bridge: BridgeClient, setupGamePath: string): Promise<string[]> {
  const folder = setupGamePath.slice(0, setupGamePath.lastIndexOf("\\") + 1);
  if (!folder) return [];
  const r = await bridge.search(folder, 500);
  const masks = r.items.map((i) => i.name).filter((n) => n.toLowerCase().endsWith(".mlmask") && n.toLowerCase().startsWith(folder.toLowerCase()));
  return rankMaskSets(setupGamePath, masks);
}

/** Mask set paths ranked by how much of their name they share with the setup's: ml_x_red.mlsetup goes with ml_x_masksset.mlmask. */
export function rankMaskSets(setupPath: string, masks: string[]): string[] {
  const base = (p: string) => (p.split(/[\\/]/).pop() ?? p).toLowerCase().replace(/\.[^.]+$/, "").replace(/_masksset$/, "");
  const s = base(setupPath);
  const common = (m: string) => {
    const b = base(m);
    let i = 0;
    while (i < b.length && i < s.length && b[i] === s[i]) i++;
    return i;
  };
  return [...new Set(masks)].sort((a, b) => common(b) - common(a) || a.localeCompare(b));
}

/** The masks of a mask set, exported once and cached under `dir`\masks. */
export async function loadMaskSet(bridge: BridgeClient, dir: string, source: MaskSource): Promise<MaskSet> {
  const text = sourceText(source);
  const stamp = "file" in source ? `${fs.statSync(source.file).mtimeMs}` : "";
  // "smooth-1": masks stored small are enlarged smoothly (smoothBlocks); older caches had them blocky.
  const key = crypto.createHash("sha1").update(`${text.toLowerCase()}:${stamp}:smooth-1`).digest("hex").slice(0, 20);
  const out = path.join(dir, "masks", key);
  const name = (text.split(/[\\/]/).pop() ?? text).replace(/\.mlmask$/i, "");
  const meta = path.join(out, "maskset.json");
  if (fs.existsSync(meta)) {
    const files = (JSON.parse(fs.readFileSync(meta, "utf8")) as { files: string[] }).files.map((f) => path.join(out, f));
    if (files.every((f) => fs.existsSync(f))) return { source, name, count: files.length, files };
  }

  return once(out, () => exportMaskSet(bridge, dir, source, out, name));
}

/** Exports a mask set's masks into its cache folder `out`. */
async function exportMaskSet(bridge: BridgeClient, dir: string, source: MaskSource, out: string, name: string): Promise<MaskSet> {
  const text = sourceText(source);
  // WolvenKit exports a file that sits in an archive folder; give it one, then export into a raw folder.
  fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(dir, "tmp-mask-"));
  try {
    const archive = path.join(tmp, "archive"), raw = path.join(tmp, "raw");
    const file = path.join(archive, `${name}.mlmask`);
    fs.mkdirSync(archive, { recursive: true });
    if ("gamePath" in source) await bridge.extract(source.gamePath, file);
    else fs.copyFileSync(source.file, file);
    const result = await bridge.exportFile(file, archive, raw);
    const pngs = result.written
      .map((w) => ({ w, i: Number(w.match(/_(\d+)\.png$/i)?.[1]) }))
      .filter((x) => Number.isInteger(x.i))
      .sort((a, b) => a.i - b.i);
    if (!pngs.length) throw new Error(`No mask images came back from ${text}.`);
    fs.mkdirSync(out, { recursive: true });
    const files: string[] = [];
    for (const { w, i } of pngs) {
      const f = `${i}.png`;
      writeThumbnail(path.isAbsolute(w) ? w : onDisk(raw, w), path.join(out, f), MaskSize, "relief", "none");
      smoothBlocks(path.join(out, f));
      files.push(f);
    }
    fs.writeFileSync(path.join(out, "maskset.json"), JSON.stringify({ source: text, files }));
    return { source, name, count: files.length, files: files.map((f) => path.join(out, f)) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * The side of the blocks a mask is made of: WolvenKit's export enlarges a mask the .mlmask keeps small
 * (128 or 256 px on the s1_055 sneakers) to full size by repeating each pixel, so it is k × k blocks of one
 * value. 1 when it is not.
 */
export function blockSide(grey: Uint8Array, side: number): number {
  let k = 1;
  for (let t = 2; t <= side; t *= 2) {
    if (side % t) break;
    for (let y = 0; y < side; y++) {
      const row = y * side, top = (y - (y % t)) * side;
      for (let x = 0; x < side; x++) if (grey[row + x] !== grey[top + x - (x % t)]) return k;
    }
    k = t;
  }
  return k;
}

/**
 * Rewrites a square greyscale mask PNG made of k × k blocks (blockSide) as the small mask enlarged
 * bilinearly, as the game filters it: smooth edges, not stairs. Unchanged when it has no blocks.
 */
export function smoothBlocks(file: string): void {
  const png = PNG.sync.read(fs.readFileSync(file));
  const side = png.width;
  if (png.height !== side) return;
  const grey = new Uint8Array(side * side);
  for (let i = 0; i < grey.length; i++) grey[i] = png.data[i * 4];
  const k = blockSide(grey, side);
  if (k < 2) return;
  const n = side / k;
  const small = (x: number, y: number) => grey[y * k * side + x * k];
  for (let y = 0; y < side; y++) {
    const fy = Math.min(n - 1, Math.max(0, (y + 0.5) / k - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(n - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < side; x++) {
      const fx = Math.min(n - 1, Math.max(0, (x + 0.5) / k - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(n - 1, x0 + 1), tx = fx - x0;
      const v = (small(x0, y0) * (1 - tx) + small(x1, y0) * tx) * (1 - ty) + (small(x0, y1) * (1 - tx) + small(x1, y1) * tx) * ty;
      const p = (y * side + x) * 4;
      png.data[p] = png.data[p + 1] = png.data[p + 2] = Math.round(v);
      png.data[p + 3] = 255;
    }
  }
  fs.writeFileSync(file, PNG.sync.write(png));
}

export interface CompositeLayer {
  shown: boolean;
  /** #rrggbb */
  hex: string;
  opacity: number;
  /** The layer's microblend, when its mask is cached: it cuts the layer's mask (microblend.ts). */
  microblend?: { mask: MicroblendMask; tile: number; offsetU: number; offsetV: number };
}

/** How soft a cut is: the width of the band, round the mask and the microblend's mask adding up to 1, where the layer comes in. */
export const CutSoftness = 0.05;

/** The cut rule's version, in the key of every map it goes into: raise it with any change to the rule, so no cached map of the old one is shown. */
export const CutVersion = "cut2";

/**
 * How much of a layer shows where its mask is `m` and its microblend's mask `a` (both 0 to 1): it comes in where
 * the two add up to 1. The band slides with the mask, so a layer painted whole (1) is solid even where the
 * microblend is black, and one not painted (0) never shows even where it is white. Until 2026-12-16 a whole
 * layer got holes there: pale spots on the Type-66 Avenger's dark fender, which is even in the game (#28).
 */
export const microblendCover =(m: number, a: number) => Math.min(1, Math.max(0, (m + a - 1) / CutSoftness + m));

/** A layer's coverage at map pixel p with mask value m, cut by its microblend tiled over the texture. */
function microblendCut(mb: NonNullable<CompositeLayer["microblend"]>): (p: number, m: number) => number {
  const { size, alpha } = mb.mask;
  if (size === 1) return (_p, m) => microblendCover(m, alpha[0] / 255);
  // Several samples per pixel when the microblend is finer than the map, so its specks are not lost.
  const k = Math.min(4, Math.max(1, Math.ceil((mb.tile * size) / MaskSize)));
  return (p, m) => {
    const y = Math.floor(p / MaskSize), x = p % MaskSize;
    let sum = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const u = ((x + (i + 0.5) / k) / MaskSize) * mb.tile + mb.offsetU;
      const v = ((y + (j + 0.5) / k) / MaskSize) * mb.tile + mb.offsetV;
      const tx = Math.min(size - 1, Math.floor((u - Math.floor(u)) * size)), ty = Math.min(size - 1, Math.floor((v - Math.floor(v)) * size));
      sum += microblendCover(m, alpha[ty * size + tx] / 255);
    }
    return sum / (k * k);
  };
}

export interface Composite {
  /** Each layer's share of the texture where it is what shows, 0 to 1. */
  shares: number[];
  /** PickSize × PickSize, row by row: the index of the layer that shows most at each point. */
  pick: number[];
}

/** How much each shown layer shows at each mask pixel, after the layers above it took their part. */
export interface Coverage {
  /** By layer index: MaskSize × MaskSize weights, 0 to 1, row by row. Only layers that show at all. */
  weights: Map<number, Float32Array>;
  /** What no layer covers, per pixel. */
  remain: Float32Array;
}

/**
 * Each shown layer's coverage through its mask, cut by its microblend when given, times its opacity (up
 * to 1). Top layer first: each takes what the layers above leave. Layers without a mask are left out.
 */
export function coverage(masks: MaskSet, layers: Pick<CompositeLayer, "shown" | "opacity" | "microblend">[]): Coverage {
  const n = MaskSize * MaskSize;
  const read = (f: string) => {
    const png = PNG.sync.read(fs.readFileSync(f));
    const m = new Float32Array(n);
    for (let i = 0; i < n; i++) m[i] = png.data[i * 4] / 255;
    return m;
  };
  const used = layers.map((l, i) => (l.shown && i < masks.files.length ? i : -1)).filter((i) => i >= 0);
  const remain = new Float32Array(n).fill(1);
  const weights = new Map<number, Float32Array>();
  for (const i of [...used].reverse()) {
    const m = read(masks.files[i]);
    const o = Math.min(1, Math.max(0, layers[i].opacity));
    const mb = layers[i].microblend;
    const cover = mb ? microblendCut(mb) : (_p: number, v: number) => v;
    const w = new Float32Array(n);
    let any = false;
    for (let p = 0; p < n; p++) {
      if (m[p] <= 0) continue;
      const v = cover(p, m[p]) * o * remain[p];
      if (v <= 0) continue;
      remain[p] -= v;
      w[p] = v;
      any = true;
    }
    if (any) weights.set(i, w);
  }
  return { weights, remain };
}

/**
 * Lays each shown layer's color over the ones below through its mask, cut by its microblend when given
 * (opacity up to 1), and writes the result to `outFile`: flat colors in texture space, not the game's look
 * (bake.ts draws that). Layers without a mask are left out.
 */
export function compositeSetup(masks: MaskSet, layers: CompositeLayer[], outFile: string): Composite {
  const n = MaskSize * MaskSize;
  const { weights, remain } = coverage(masks, layers);
  const rgb = new Float32Array(n * 3);
  const shares = layers.map(() => 0);
  const best = new Float32Array(PickSize * PickSize);
  const pick = new Array<number>(PickSize * PickSize).fill(-1);
  const step = MaskSize / PickSize;

  for (const [i, w] of weights) {
    const hex = layers[i].hex;
    const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
    let sum = 0;
    for (let p = 0; p < n; p++) {
      const v = w[p];
      if (v <= 0) continue;
      sum += v;
      rgb[p * 3] += c[0] * v; rgb[p * 3 + 1] += c[1] * v; rgb[p * 3 + 2] += c[2] * v;
      const y = Math.floor(p / MaskSize), x = p % MaskSize;
      if (y % step === step / 2 && x % step === step / 2) {
        const q = (y - step / 2) / step * PickSize + (x - step / 2) / step;
        if (v > best[q]) { best[q] = v; pick[q] = i; }
      }
    }
    shares[i] = sum / n;
  }

  const out = new PNG({ width: MaskSize, height: MaskSize });
  for (let p = 0; p < n; p++) {
    // Whatever no layer covers stays a neutral dark grey.
    for (let k = 0; k < 3; k++) out.data[p * 4 + k] = Math.round(Math.min(1, rgb[p * 3 + k] + remain[p] * 0.12) * 255);
    out.data[p * 4 + 3] = 255;
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, PNG.sync.write(out));
  return { shares, pick };
}
