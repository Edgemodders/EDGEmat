// A piece of one region of a picture, for a surface made from it (design, "Match a picture", T3): the largest
// square that is nearly all that region, the few pixels of others in it filled from their neighbours, and the
// shading painted into it evened out, since a shadow in one corner would show in every repeat.

import { resize, type Image } from "./maps";

export interface Patch {
  image: Image;
  /** Its side as a share of the picture's: 1 / share repeats across the picture show it at its own size. */
  share: number;
  /** How much of it is the region's own pixels, 0 to 1. */
  pure: number;
}

/** A square smaller than this share of the picture shows its repeats, and has too little to be a surface (**unverified**). */
export const SmallestPatch = 0.06;
/** At least this much of the square is the region's own. */
const LeastPure = 0.87;
/** The picture's working size. */
const MostSide = 2048;

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toScreen = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** The best square of `inside` (w × h, 1 where the region is): large, and nearly all the region. In the map's pixels; undefined when none is pure enough. */
function bestSquare(inside: Uint8Array, w: number, h: number): { x: number; y: number; side: number; pure: number } | undefined {
  const sum = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    row += inside[y * w + x] ? 1 : 0;
    sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
  }
  let best: { x: number; y: number; side: number; pure: number } | undefined, bestScore = 0;
  for (let side = Math.min(w, h); side >= 16; side = Math.min(side - 1, Math.floor(side * 0.93))) {
    // No smaller square can score more.
    if (side <= bestScore) break;
    let most = 0, at = [0, 0], off = Infinity;
    for (let y = 0; y + side <= h; y += 2) for (let x = 0; x + side <= w; x += 2) {
      const n = sum[(y + side) * (w + 1) + x + side] - sum[y * (w + 1) + x + side] - sum[(y + side) * (w + 1) + x] + sum[y * (w + 1) + x];
      const d = Math.abs(x + side / 2 - w / 2) + Math.abs(y + side / 2 - h / 2);
      if (n > most || (n === most && d < off)) { most = n; at = [x, y]; off = d; }
    }
    const pure = most / (side * side), score = side * pure ** 3;
    if (pure >= LeastPure && score > bestScore) { bestScore = score; best = { x: at[0], y: at[1], side, pure }; }
  }
  return best;
}

/** Pixels not in `own` take the mean of their filled neighbours, ring by ring. */
function fill(img: Image, own: Uint8Array): void {
  const { width: w, height: h, data } = img, have = Uint8Array.from(own);
  for (;;) {
    const ring: [number, number, number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (have[i]) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || !have[ny * w + nx]) continue;
        const o = (ny * w + nx) * 4;
        r += data[o]; g += data[o + 1]; b += data[o + 2]; n++;
      }
      if (n) ring.push([i, r / n, g / n, b / n]);
    }
    if (!ring.length) return;
    for (const [i, r, g, b] of ring) { data.set([r, g, b, 255].map(Math.round), i * 4); have[i] = 1; }
  }
}

/**
 * The shading over a picture taken out: each pixel's light over the light around it (about a third of the side),
 * and the whole brought to `mean` (linear), the region's color. The pattern's own contrast stays.
 */
function even(img: Image, mean?: number[]): void {
  const n = img.width, S = Math.min(64, n), small = resize(img, S, S, false), count = S * S;
  let v = new Float32Array(count);
  for (let i = 0; i < count; i++) v[i] = 0.2126 * toLinear(small.data[i * 4] / 255) + 0.7152 * toLinear(small.data[i * 4 + 1] / 255) + 0.0722 * toLinear(small.data[i * 4 + 2] / 255);
  const all = v.reduce((a, b) => a + b, 0) / count, r = Math.max(1, Math.round(S / 6));
  // A mean over the part of the window inside the picture, twice each way: no edge of its own.
  for (let pass = 0; pass < 4; pass++) {
    const out = new Float32Array(count), across = pass % 2 === 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0, k = 0;
      for (let d = -r; d <= r; d++) {
        const p = (across ? x : y) + d;
        if (p < 0 || p >= S) continue;
        s += v[across ? y * S + p : p * S + x]; k++;
      }
      out[y * S + x] = s / k;
    }
    v = out;
  }
  const lin = new Float32Array(n * n * 3), sums = [0, 0, 0];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = Math.max(0, Math.min(S - 1, ((x + 0.5) * S) / n - 0.5)), fy = Math.max(0, Math.min(S - 1, ((y + 0.5) * S) / n - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(S - 1, x0 + 1), y1 = Math.min(S - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    const around = (v[y0 * S + x0] * (1 - tx) + v[y0 * S + x1] * tx) * (1 - ty) + (v[y1 * S + x0] * (1 - tx) + v[y1 * S + x1] * tx) * ty;
    const gain = Math.max(0.5, Math.min(2, (all + 0.002) / (around + 0.002)));
    for (let k = 0; k < 3; k++) { const c = toLinear(img.data[(y * n + x) * 4 + k] / 255) * gain; lin[(y * n + x) * 3 + k] = c; sums[k] += c; }
  }
  const to = sums.map((s, k) => (mean ? Math.max(0.67, Math.min(1.5, (mean[k] + 1e-4) / (s / (n * n) + 1e-4))) : 1));
  for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) img.data[i * 4 + k] = Math.round(Math.max(0, Math.min(1, toScreen(lin[i * 3 + k] * to[k]))) * 255);
}

/** The best square to cut from a region (`inside`: 1 where it is; its rim is taken off), or undefined when it lies nowhere in one large enough piece. */
function bestPiece(inside: Uint8Array, w: number, h: number): { x: number; y: number; side: number; pure: number; inside: Uint8Array } | undefined {
  // Not its outermost pixels: they are blended with what is beside them, and a dark rim repeated reads as blots.
  const rim = Math.max(1, Math.round(Math.max(w, h) / 500));
  for (let round = 0; round < rim; round++) {
    const was = Uint8Array.from(inside);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (was[i] && ((x && !was[i - 1]) || (x < w - 1 && !was[i + 1]) || (y && !was[i - w]) || (y < h - 1 && !was[i + w]))) inside[i] = 0;
    }
  }
  const best = bestSquare(inside, w, h);
  return best && best.side / Math.max(w, h) >= SmallestPatch ? { ...best, inside } : undefined;
}

/** Whether a region (1 where it is, w × h over the whole picture) has a piece large enough to make a surface from. */
export const hasPiece = (inside: Uint8Array, w: number, h: number): boolean => !!bestPiece(Uint8Array.from(inside), w, h);

/**
 * The patch of a region: `picture`, its `labels` (w × h, over the whole picture) and the region's number.
 * `color`: the region's, as a screen color 0 to 1. Undefined when it lies nowhere in one large enough piece.
 */
export function regionPatch(picture: Image, labels: ArrayLike<number>, w: number, h: number, region: number, color?: readonly number[]): Patch | undefined {
  const best = bestPiece(Uint8Array.from(labels, (l) => (l === region ? 1 : 0)), w, h);
  if (!best) return undefined;
  const { inside } = best;
  // The picture in UV space is a square, whatever its pixels: the patch is cut from it as the map shows it.
  const scale = Math.min(MostSide, Math.max(picture.width, picture.height)) / Math.max(w, h), side = Math.max(16, Math.round(best.side * scale));
  const image: Image = { width: side, height: side, data: new Uint8Array(side * side * 4) }, own = new Uint8Array(side * side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const u = (best.x + ((x + 0.5) * best.side) / side) / w, v = (best.y + ((y + 0.5) * best.side) / side) / h;
    const px = Math.min(picture.width - 1, Math.floor(u * picture.width)), py = Math.min(picture.height - 1, Math.floor(v * picture.height));
    const o = (py * picture.width + px) * 4, i = y * side + x;
    image.data.set([picture.data[o], picture.data[o + 1], picture.data[o + 2], 255], i * 4);
    own[i] = inside[Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))];
  }
  if (own.some((v) => v)) fill(image, own);
  even(image, color?.map(toLinear));
  return { image, share: best.side / Math.max(w, h), pure: best.pure };
}
