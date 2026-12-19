// Compose a material (design, "Compose a material"): a whole layered material from a recipe in words, on a
// part of a mesh, as a new appearance. Each layer is a game surface, a color, a finish, and a coverage in words
// ("all", "light wear", "scratches"). Wear needs no painted mask: a layer's mask is one flat value for the
// whole part, and its microblend places it, since a layer shows where its mask and its microblend add up past 1
// (behavior spec, section 5). The flat value is chosen so the microblend lets through the share asked for. A
// color no surface has is made with New colors. The setup, its .mi and the new appearance are layerPart's.
// The planner that turns a description into a recipe is an assistant (EDGEchat, REDagent) reading the tools.

import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { DefaultMicroblend, patchFromWords } from "./edit";
import { searchMicroblends, type Library } from "./library";
import { microblendCover } from "./masks";
import { loadMicroblends, readMicroblend, type MicroblendMask } from "./microblend";
import { colorOrNew } from "./newColor";
import { layeredFileName, layerPart, oneLayer, partFolder, type LayerPartResult, type PartLayer } from "./parts";
import { onDisk } from "./project";

export interface ComposeLayer extends PartLayer {
  /**
   * How much of the part the layer covers: "all" (the default), "most", "half", "patches", "light wear",
   * "scratches" or "specks", a share from 0 to 1, or a percentage ("30%"). Anything short of all needs a
   * microblend, which places it.
   */
  coverage?: string | number;
}

export interface ComposeRequest {
  /** The mesh's game path (its copy in the project, or in a Desk entry's folder). */
  mesh: string;
  /** The material entry the part uses now (partsOf names them). */
  part: string;
  /** The new appearance's name; the same name again replaces it. Not with onPart. */
  appearance?: string;
  /** Compose on the part itself, in every appearance that uses it, in place of a new appearance (layerPart's onPart). */
  onPart?: boolean;
  /** The appearance to copy. Default: the mesh's first. */
  from?: string;
  /** Layer 0, over the whole part. */
  base: PartLayer;
  /** The layers over it, bottom first. */
  layers: ComposeLayer[];
  /** A color no surface has close (New colors): made, on a copy of the surface. Default true. */
  newColors?: boolean;
}

export interface ComposedLayer {
  index: number;
  surface: string;
  color?: string;
  /** The share asked for, 0 to 1. */
  asked: number;
  /** The flat mask value written, 0 to 1. */
  mask: number;
  /** The share the microblend lets through at that value, as EDGEmat's bake draws it. */
  covers: number;
  microblend?: string;
}

export interface ComposeResult extends LayerPartResult {
  mask: string;
  layerList: ComposedLayer[];
}

/** A coverage in words or numbers, as a share from 0 to 1. */
export function coverageShare(c: string | number | undefined): number {
  if (c === undefined) return 1;
  if (typeof c === "number") return Math.max(0, Math.min(1, c));
  const t = c.trim().toLowerCase();
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(t);
  if (pct) return Math.max(0, Math.min(1, Number(pct[1]) / 100));
  if (/^\d*\.?\d+$/.test(t)) return Math.max(0, Math.min(1, Number(t)));
  const words: [RegExp, number][] = [
    [/\b(all|whole|full|everywhere|solid|complete)\b/, 1],
    [/\b(most|mostly|heavy|heavily|thick)\b/, 0.7],
    [/\b(half)\b/, 0.5],
    [/\b(patch|patches|patchy|some|moderate|medium)\b/, 0.3],
    [/\b(light|lightly|worn|wear|edges?)\b/, 0.15],
    [/\b(scratch|scratches|scratched|chips?|chipped)\b/, 0.08],
    [/\b(speck|specks|flecks?|trace|hint|few|little)\b/, 0.04],
  ];
  for (const [re, v] of words) if (re.test(t)) return v;
  throw new Error(`"${c}" is not a coverage EDGEmat reads: use all, most, half, patches, light wear, scratches, specks, a share from 0 to 1, or a percentage.`);
}

/** The share of the part a flat mask value `m` lets through, as EDGEmat draws a microblend's cut. */
export function coveredShare(mb: MicroblendMask, m: number): number {
  const n = mb.alpha.length;
  const step = Math.max(1, Math.floor(n / 65536));
  let sum = 0, count = 0;
  for (let i = 0; i < n; i += step) {
    sum += microblendCover(m, mb.alpha[i] / 255);
    count++;
  }
  return sum / count;
}

/** The flat mask value whose cut lets through `share` of the part, found by halving (the cover grows with the value). */
export function maskForShare(mb: MicroblendMask, share: number): number {
  if (share >= 1) return 1;
  if (share <= 0) return 0;
  let lo = 0, hi = 1;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (coveredShare(mb, mid) < share) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 1000) / 1000;
}

/** The side of the flat masks written: all one size (REDbridge #29: the import mixes up layers of different sizes). */
const MaskSide = 256;

/** A microblend's game path from a path, a name or words. */
function microblendPath(lib: Library | undefined, q: string | undefined): string | undefined {
  if (!q?.trim()) return undefined;
  const t = q.trim();
  if (/^(plain|none|default)$/i.test(t)) return DefaultMicroblend;
  const k = t.toLowerCase().replace(/\//g, "\\");
  const exact = lib?.microblends.find((m) => m.path.toLowerCase() === k || m.name.toLowerCase() === k);
  if (exact) return exact.path;
  if (/\.xbm$/i.test(t)) return t;
  const found = lib ? searchMicroblends(lib, t) : [];
  if (!found.length) throw new Error(`No microblend fits "${q}". Try mat_microblends.`);
  return found[0].path;
}

/**
 * Composes a part's material from a recipe, as a new appearance (or on the part itself, `onPart`): colors no surface has made first (New
 * colors), a flat mask per layer written as an .mlmask beside the setup (through `raw`, the project's
 * source\raw folder), then layerPart.
 */
export async function composeMaterial(bridge: BridgeClient, lib: Library, dir: string, archive: string, raw: string, req: ComposeRequest, folder = partFolder(req.mesh)): Promise<ComposeResult> {
  if (!req.base?.surface) throw new Error("Give the base: the surface under everything.");
  if (!req.layers?.length) throw new Error("Give at least one layer over the base (for one surface alone, use mat_apply's surface).");
  // Before any file is written; layerPart refuses the same.
  if (!req.onPart && !req.appearance?.trim()) throw new Error("Name the new appearance, or pass onPart to change the part itself.");
  if (req.onPart && (req.appearance?.trim() || req.from)) throw new Error("Give onPart or a new appearance, not both: onPart changes the part in every appearance that uses it.");
  const notes: string[] = [];
  const newColors = req.newColors !== false;
  const all: (PartLayer & { coverage?: string | number })[] = [req.base, ...req.layers];

  // Each layer's surface as a game path, and a color no surface has close made on a copy of the surface.
  const resolved: (PartLayer & { coverage?: string | number })[] = [];
  for (const [i, l] of all.entries()) {
    const surface = patchFromWords(oneLayer(), 0, { surface: l.surface }, lib).patch.material ?? l.surface;
    if (newColors && l.color) {
      const c = await colorOrNew(bridge, lib, dir, archive, surface, l.color);
      notes.push(...c.notes.map((n) => `Layer ${i}: ${n}`));
      resolved.push({ ...l, surface: c.surface, color: c.color });
    } else resolved.push({ ...l, surface });
  }

  // The flat mask values: layer 0 whole; each layer above at the value its microblend lets the share through.
  const mbPaths = resolved.map((l) => microblendPath(lib, l.microblend));
  await loadMicroblends(bridge, dir, mbPaths.filter((p): p is string => !!p));
  const layerList: ComposedLayer[] = [];
  const values: number[] = [];
  for (const [i, l] of resolved.entries()) {
    const asked = i === 0 ? 1 : coverageShare(l.coverage);
    const mbPath = mbPaths[i];
    let m = 1, covers = 1;
    if (asked < 1) {
      const mb = mbPath ? readMicroblend(dir, mbPath) : undefined;
      if (!mbPath || mbPath === DefaultMicroblend || !mb || mb.size <= 1) {
        throw new Error(`Layer ${i} (${l.surface}) covers ${Math.round(asked * 100)}% of the part, so it needs a microblend to place it: name one (mat_microblends lists them; scratches_random_01, paint_chips, dirt_stains, edgewear_01 and the like).`);
      }
      m = maskForShare(mb, asked);
      covers = coveredShare(mb, m);
      if (Math.abs(covers - asked) > 0.05) notes.push(`Layer ${i}: its microblend lets through ${Math.round(covers * 100)}% at most where ${Math.round(asked * 100)}% was asked.`);
    }
    values.push(m);
    layerList.push({ index: i, surface: l.surface, ...(l.color ? { color: l.color } : {}), asked, mask: m, covers: Math.round(covers * 1000) / 1000, ...(mbPath ? { microblend: mbPath } : {}) });
  }

  // The mask set: one flat PNG per layer in source\raw, listed in a .masklist, imported as the .mlmask.
  const name = layeredFileName(req.part, req.onPart ? undefined : req.appearance);
  const mask = `${folder}\\${name}.mlmask`;
  const rawFolder = onDisk(raw, folder);
  const layerDir = path.join(rawFolder, `${name}_layers`);
  const list = path.join(rawFolder, `${name}.masklist`);
  fs.rmSync(layerDir, { recursive: true, force: true });
  /** The topmost folder made here, when the project had none yet. */
  const firstMade = fs.mkdirSync(layerDir, { recursive: true });
  try {
    const names: string[] = [];
    values.forEach((v, i) => {
      const png = new PNG({ width: MaskSide, height: MaskSide });
      const g = Math.round(v * 255);
      for (let p = 0; p < MaskSide * MaskSide; p++) png.data.set([g, g, g, 255], p * 4);
      // Named _0, _1, ...: WolvenKit adds a white layer 0 of its own when the first file's name does not end in _0.
      const out = `${name}_layers/${name}_${i}.png`;
      fs.writeFileSync(path.join(rawFolder, out), PNG.sync.write(png));
      names.push(out);
    });
    fs.writeFileSync(list, names.join("\n"));
    await bridge.importFile(list, raw, archive, false);
    if (!fs.existsSync(onDisk(archive, mask))) throw new Error(`REDbridge did not make the mask set ${mask} from ${list}.`);
  } finally {
    // Flat masks are only a step to the .mlmask, and made anew each time: none stay in source\raw, so every file
    // a composed material leaves is in `written` (EDGEfab relies on it). Folders made here go too, while empty.
    fs.rmSync(layerDir, { recursive: true, force: true });
    fs.rmSync(list, { force: true });
    for (let d = rawFolder; firstMade && (d === firstMade || d.startsWith(firstMade + path.sep)); d = path.dirname(d)) {
      if (fs.existsSync(d) && fs.readdirSync(d).length) break;
      fs.rmSync(d, { recursive: true, force: true });
    }
  }

  const r = await layerPart(bridge, lib, archive, { mesh: req.mesh, part: req.part, appearance: req.appearance, onPart: req.onPart, from: req.from, base: resolved[0], layers: resolved.slice(1), mask }, folder);
  const copies = resolved.map((l) => l.surface).filter((s) => /\\edgemat\\[^\\]+\.mltemplate$/i.test(s) && fs.existsSync(onDisk(archive, s)));
  return { ...r, written: [...new Set([mask, ...r.written, ...copies])], mask, layerList, notes: [...notes, ...r.notes] };
}
