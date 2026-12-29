// A microblend's mask (its alpha channel), for the color map. A layer shows where its own mask and the
// microblend's mask add up to more than 1 (spec, section 5). Measured 2026-10-26 on the slim-fits'
// leather setup against the game: its piping mask sits near 0.65 with the default microblend (a flat
// 0.41) and shows solid; its denim mask sits near 0.55 with lint_01 (black but for specks) and hardly
// shows. Exported through REDbridge once and cached under `dir`\microblends. Nothing here ships with EDGEmat.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { once, putInPlace, tempBeside } from "./inFlight";

export interface MicroblendMask {
  /** Width and height; 1 for a flat microblend. */
  size: number;
  /** 0 to 255, row by row. */
  alpha: Uint8Array;
}

const Folder = "microblends";
const MaxSide = 1024;
const read = new Map<string, MicroblendMask | null>();

const fileFor = (dir: string, gamePath: string) =>
  path.join(dir, Folder, crypto.createHash("sha1").update(gamePath.toLowerCase()).digest("hex").slice(0, 20) + ".png");
/** The microblend's normal (its red and green), cached beside its mask; a `.flat` file when it has none. */
const normalFileFor = (dir: string, gamePath: string) => fileFor(dir, gamePath).replace(/\.png$/, ".normal.png");
const flatFileFor = (dir: string, gamePath: string) => fileFor(dir, gamePath).replace(/\.png$/, ".normal.flat");

export interface MicroblendNormal {
  /** Box-filtered halves down to one texel: X and Y from -1 to 1, two a texel, row by row; green down, as the game's. */
  levels: { size: number; xy: Float32Array }[];
}

const normalsRead = new Map<string, MicroblendNormal | null>();

/** A cached microblend normal, or undefined when it is not cached (loadMicroblends), unreadable or flat. */
export function readMicroblendNormal(dir: string, gamePath: string): MicroblendNormal | undefined {
  if (!gamePath) return undefined;
  const file = normalFileFor(dir, gamePath);
  if (normalsRead.has(file)) return normalsRead.get(file) ?? undefined;
  if (!fs.existsSync(file)) return undefined;
  let n: MicroblendNormal | null = null;
  try {
    const png = PNG.sync.read(fs.readFileSync(file));
    let size = 1;
    while (size * 2 <= Math.min(png.width, png.height)) size *= 2;
    const xy = new Float32Array(size * size * 2);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const o = (Math.floor((y * png.height) / size) * png.width + Math.floor((x * png.width) / size)) * 4;
      xy[(y * size + x) * 2] = png.data[o] / 127.5 - 1;
      xy[(y * size + x) * 2 + 1] = png.data[o + 1] / 127.5 - 1;
    }
    const levels = [{ size, xy }];
    while (levels[levels.length - 1].size > 1) {
      const prev = levels[levels.length - 1], s = prev.size / 2, next = new Float32Array(s * s * 2);
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) for (let k = 0; k < 2; k++) {
        const at = (dx: number, dy: number) => prev.xy[((y * 2 + dy) * prev.size + x * 2 + dx) * 2 + k];
        next[(y * s + x) * 2 + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
      }
      levels.push({ size: s, xy: next });
    }
    n = { levels };
  } catch {
    // Drawn without the microblend's bumps.
  }
  normalsRead.set(file, n);
  return n ?? undefined;
}

/** A cached microblend mask, or undefined when it is not cached yet (or could not be read). */
export function readMicroblend(dir: string, gamePath: string): MicroblendMask | undefined {
  if (!gamePath) return undefined;
  const file = fileFor(dir, gamePath);
  if (read.has(file)) return read.get(file) ?? undefined;
  if (!fs.existsSync(file)) return undefined;
  const png = PNG.sync.read(fs.readFileSync(file));
  const alpha = new Uint8Array(png.width * png.height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = png.data[i * 4];
  const mask = { size: png.width, alpha };
  read.set(file, mask);
  return mask;
}

/**
 * A microblend for the live shader (live.ts) as one PNG: its normal in red and green (128 where it has none,
 * green down as the game's), its mask in blue. Cached beside its mask; undefined when the mask is not cached.
 * `bumpy` says whether it has a normal of its own.
 */
export function microblendLive(dir: string, gamePath: string): { file: string; bumpy: boolean } | undefined {
  if (!gamePath) return undefined;
  const maskFile = fileFor(dir, gamePath), normalFile = normalFileFor(dir, gamePath);
  if (!fs.existsSync(maskFile)) return undefined;
  const bumpy = fs.existsSync(normalFile);
  const file = maskFile.replace(/\.png$/, ".live.png");
  if (fs.existsSync(file)) return { file, bumpy };
  const mask = PNG.sync.read(fs.readFileSync(maskFile));
  const normal = bumpy ? PNG.sync.read(fs.readFileSync(normalFile)) : undefined;
  const side = Math.max(mask.width, normal?.width ?? 1);
  const out = new PNG({ width: side, height: side });
  const at = (png: PNG, x: number, y: number) => (Math.floor((y * png.height) / side) * png.width + Math.floor((x * png.width) / side)) * 4;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const o = (y * side + x) * 4;
    out.data[o] = normal ? normal.data[at(normal, x, y)] : 128;
    out.data[o + 1] = normal ? normal.data[at(normal, x, y) + 1] : 128;
    out.data[o + 2] = mask.data[at(mask, x, y)];
    out.data[o + 3] = 255;
  }
  const png = PNG.sync.write(out);
  fs.writeFileSync(file, png);
  return { file, bumpy };
}

/** Exports and caches the masks and normals of these microblends (game paths) that are not cached yet. One that fails is left out. */
export async function loadMicroblends(bridge: BridgeClient, dir: string, gamePaths: string[]): Promise<void> {
  for (const gamePath of new Set(gamePaths.filter(Boolean))) {
    const file = fileFor(dir, gamePath);
    if (fs.existsSync(file) && (fs.existsSync(normalFileFor(dir, gamePath)) || fs.existsSync(flatFileFor(dir, gamePath)))) continue;
    await once(file, () => exportMicroblend(bridge, dir, gamePath));
  }
}

async function exportMicroblend(bridge: BridgeClient, dir: string, gamePath: string): Promise<void> {
  const file = fileFor(dir, gamePath), normalFile = normalFileFor(dir, gamePath), flatFile = flatFileFor(dir, gamePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = tempBeside(file, ".png");
  const write = (to: string, png: PNG) => {
    const made = tempBeside(to);
    fs.writeFileSync(made, PNG.sync.write(png));
    putInPlace(made, to);
  };
  try {
    await bridge.toPng(gamePath, tmp);
    const src = PNG.sync.read(fs.readFileSync(tmp));
    // Every n-th texel at most MaxSide on a side; a flat one is kept as one pixel.
    const step = Math.max(1, Math.ceil(Math.max(src.width, src.height) / MaxSide));
    const w = Math.floor(src.width / step), h = Math.floor(src.height / step), side = Math.min(w, h);
    const a = (x: number, y: number) => src.data[(y * step * src.width + x * step) * 4 + 3];
    const first = a(0, 0);
    let flat = true;
    for (let y = 0; y < side && flat; y++) for (let x = 0; x < side; x++) if (a(x, y) !== first) { flat = false; break; }
    const size = flat ? 1 : side;
    const out = new PNG({ width: size, height: size });
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4, v = a(x, y);
      out.data[o] = out.data[o + 1] = out.data[o + 2] = v;
      out.data[o + 3] = 255;
    }
    write(file, out);
    // Its normal: red and green, sampled the same way. Flat (every texel near 128) is only marked.
    const n = new PNG({ width: side, height: side });
    let bumpy = false;
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const s = (y * step * src.width + x * step) * 4, o = (y * side + x) * 4;
      const r = src.data[s], g = src.data[s + 1];
      if (Math.abs(r - 128) > 3 || Math.abs(g - 128) > 3) bumpy = true;
      n.data[o] = r;
      n.data[o + 1] = g;
      n.data[o + 2] = 255;
      n.data[o + 3] = 255;
    }
    if (bumpy) write(normalFile, n);
    else fs.writeFileSync(flatFile, "");
  } catch {
    // Without its mask the layer is drawn by its own mask alone.
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
