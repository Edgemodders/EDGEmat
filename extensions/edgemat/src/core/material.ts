// A material from an image (design, "Generate a material"): made seamless, its bumps and shine derived,
// written into a project as textures and a textured .mi on metal_base.remt, and put on mesh materials.
// On a garment (a material with its own normal map, which draws its folds) the repeat is baked into
// the textures and LayerTile stays 1, so the folds keep their scale, with the bumps laid over them in
// one normal map; elsewhere LayerTile is the repeat (design, "On a garment"; the tiling check in
// docs/testing.md).

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import { applyMaterial, writeTexture, writeTexturedMaterial } from "./apply";
import { materialFile, namedMaterials, type MaterialUse } from "./find";
import { blendNormals, makeSeamless, normalMap, readPng, repeat, resize, roughnessMap, squareCrop, tiling, writePng, type Image } from "./maps";
import { jsonValue } from "./library";
import { propRecord } from "./parts";
import { asGamePath, localMaterial, onDisk, readJson } from "./project";
import { projectMaterialFiles } from "./projectFiles";

export type Shine = "matte" | "satin" | "glossy";

/** Roughness = scale × map + bias; the derived map averages mid-grey. Matte about 0.8, satin 0.55, glossy 0.2. */
export const ShineValues: Record<Shine, { scale: number; bias: number }> = {
  matte: { scale: 0.3, bias: 0.65 },
  satin: { scale: 0.3, bias: 0.4 },
  glossy: { scale: 0.2, bias: 0.1 },
};

/** How a material was made, kept beside it (design, step 5): mod sites may ask for AI content to be labelled. */
export interface MadeBy {
  service?: string;
  model?: string;
  prompt?: string;
  /** The modder's own words, before the prefix. */
  words?: string;
  /** An image file the modder gave instead. */
  file?: string;
}

export interface NewMaterial {
  /** The material's name; made into a file name (`brown leather` → `brown_leather`). */
  name: string;
  /** The image, as PNG. */
  image: Buffer;
  /** How many times it repeats across a garment or object, 1 to 32. Default 4. */
  repeat?: number;
  /** Bumps: 0 flat, 1 moderate, 2 strong. Default 1. */
  bumps?: number;
  shine?: Shine;
  metal?: boolean;
  made?: MadeBy;
}

export interface MaterialTarget {
  /** A mesh's game path. */
  mesh: string;
  /** The material entry's name in it. */
  material: string;
}

export interface MaterialResult {
  /** The material's folder, a game path. */
  folder: string;
  /** The plain material: LayerTile is the repeat. */
  mi: string;
  /** Each target, and the .mi it now uses. */
  applied: { mesh: string; material: string; mi: string; how: "repeat in the texture" | "LayerTile" }[];
  /** When it replaced another picture's material: the other parts in the project that wore that one, made again too. */
  others: { mesh: string; material: string; mi: string }[];
  /** Meshes that could not be read while looking for those parts, as game paths. */
  unread: string[];
  /** Files written into source\archive, as game paths. */
  written: string[];
  /** Files written into source\raw (the image and the record), as paths on disk. */
  raw: string[];
  /** The directions the image's edges were blended in to tile; none when it tiled already. */
  blended: ("across" | "down")[];
}

/** A file name from a material's words: lower case, letters, digits and underscores, at most 40. */
export function materialSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40).replace(/_+$/, "") || "material";
}

const folderOf = (slug: string) => `edgemat\\materials\\${slug}`;
const sourceOf = (archive: string, slug: string) => path.join(onDisk(path.resolve(archive, "..", "raw"), folderOf(slug)), `${slug}_source.png`);

/**
 * What a project has under a new material's name: nothing, one made from this very picture (making it again
 * changes its settings), or another, which making this one would replace, on every part that wears it.
 */
export function materialNamed(archive: string, name: string, image: Buffer): "none" | "same" | "other" {
  const slug = materialSlug(name);
  if (!fs.existsSync(onDisk(archive, `${folderOf(slug)}\\${slug}.mi`))) return "none";
  const source = sourceOf(archive, slug);
  return fs.existsSync(source) && fs.readFileSync(source).equals(image) ? "same" : "other";
}

/** The name, or the first of `name_2`, `name_3` and so on that the project has no other material under. */
export function freeMaterialName(archive: string, name: string, image: Buffer): string {
  if (materialNamed(archive, name, image) !== "other") return name;
  const slug = materialSlug(name);
  for (let i = 2; ; i++) {
    const next = `${slug.slice(0, 39 - String(i).length)}_${i}`;
    if (materialNamed(archive, next, image) !== "other") return materialSlug(next);
  }
}

const isPng = (b: Buffer) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47;

/** Any image REDbridge reads (PNG, JPG, TGA, DDS, BMP, TIFF) as PNG bytes. */
export async function imageAsPng(bridge: BridgeClient, bytes: Buffer, ext = ".jpg"): Promise<Buffer> {
  if (isPng(bytes)) return bytes;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-image-"));
  try {
    const src = path.join(dir, `image${ext.startsWith(".") ? ext : `.${ext}`}`), out = path.join(dir, "image.png");
    fs.writeFileSync(src, bytes);
    await bridge.imageToPng(src, out);
    return fs.readFileSync(out);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const stem = (p: string) => path.win32.basename(p).replace(/\.[^.]+$/, "");
const ownMap = (p: string) => /^edgemat\\materials\\/i.test(p);

const normalOf = (use: MaterialUse | undefined) => (use?.multilayered ? use.globalNormal : use?.normal);

interface Wearer extends MaterialTarget {
  mi: string;
}

/** The parts of the project's meshes that wear a material of `folder` (edgemat\\materials\\<name>), by the .mi each points at. */
async function wearersOf(bridge: BridgeClient, archive: string, folder: string): Promise<{ wearers: Wearer[]; unread: string[] }> {
  const wearers: Wearer[] = [], unread: string[] = [];
  for (const { rel: mesh } of projectMaterialFiles(archive).filter((f) => f.kind === "mesh")) {
    try {
      const root = (await readJson(bridge, archive, mesh)).json.Data.RootChunk;
      for (const e of root.materialEntries ?? []) {
        const local = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
        const mi = jsonValue(local ? localMaterial(root, e.index)?.baseMaterial : root.externalMaterials?.[e.index] ?? root.preloadExternalMaterials?.[e.index]);
        if (typeof mi === "string" && mi.toLowerCase().startsWith(`${folder}\\`)) wearers.push({ mesh, material: String(jsonValue(e.name)), mi });
      }
    } catch {
      unread.push(mesh);
    }
  }
  return { wearers, unread };
}

/** The folds a map EDGEmat made was laid over, when they are a texture of the project's own: found by the name it keeps. */
function projectFolds(archive: string, own: string): string | undefined {
  const slug = path.win32.basename(path.win32.dirname(own));
  const name = stem(own).toLowerCase(), at = name.startsWith(`${slug.toLowerCase()}_x`) ? /^\d+_(.+)$/.exec(name.slice(slug.length + 2)) : null;
  if (!at) return undefined;
  const found = fs.readdirSync(archive, { recursive: true }).map((f) => asGamePath(String(f))).filter((f) => stem(f).toLowerCase() === at[1] && /\.xbm$/i.test(f) && !ownMap(f));
  return found.length === 1 ? found[0] : undefined;
}

/**
 * The garment's own normal map (its folds), a game path, or undefined when the material has none. A map
 * EDGEmat made (a material applied before: plain bumps, or folds with bumps over them) is not the folds:
 * then the folds are read from the game's own copy of the mesh, when it has one, else the project's own map
 * of the name it keeps. A part of a prop EDGEfab
 * made always keeps the model's own map, whatever it wears now: its record names the model's material (#37).
 */
async function garmentFolds(bridge: BridgeClient, archive: string, t: MaterialTarget, own: string | undefined): Promise<string | undefined> {
  const model = propRecord(archive, t.mesh)?.materials.find((m) => m.name.toLowerCase() === t.material.toLowerCase())?.mi;
  if (model && fs.existsSync(onDisk(archive, model))) return normalOf(await materialFile(bridge, model, archive));
  if (!own) return undefined;
  if (!ownMap(own)) return own;
  try {
    const game = (await namedMaterials(bridge, t.mesh, [t.material]))[0];
    const folds = normalOf(game);
    if (folds && !ownMap(folds)) return folds;
  } catch {
    // Not a mesh of the game's.
  }
  return projectFolds(archive, own);
}

/** A texture read as an image: the project's own file when it has one (a prop's), else the game's. */
async function readTexture(bridge: BridgeClient, archive: string, gamePath: string): Promise<Image> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-texture-"));
  try {
    const png = path.join(dir, "texture.png");
    const own = onDisk(archive, gamePath);
    if (fs.existsSync(own)) await bridge.fileToPng(own, png);
    else await bridge.toPng(gamePath, png);
    return readPng(fs.readFileSync(png));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Writes a material from an image into a project's source\archive, and puts it on each target. When it
 * replaces a material made from another picture, every part that wears that one is made again too, each with
 * its own folds and its own repeat (a part with no folds shares the material's one repeat). The
 * image and a record of how it was made go to source\raw beside it.
 */
export async function makeMaterial(bridge: BridgeClient, archive: string, m: NewMaterial, targets: MaterialTarget[] = []): Promise<MaterialResult> {
  const slug = materialSlug(m.name);
  const folder = folderOf(slug);
  const n = Math.min(32, Math.max(1, Math.round(m.repeat ?? 4)));
  const shine = ShineValues[m.shine ?? "satin"];
  const result: MaterialResult = { folder, mi: `${folder}\\${slug}.mi`, applied: [], others: [], unread: [], written: [], raw: [], blended: [] };

  // What each target wears now, its folds read, before anything is written: one that cannot be read stops here.
  const planned: { t: MaterialTarget; folds?: string; n: number; wears?: string }[] = [];
  const foldsMaps = new Map<string, Image>();
  const plan = async (t: MaterialTarget, times: number, wears?: string) => {
    const use = (await namedMaterials(bridge, t.mesh, [t.material], archive))[0];
    if (!use) throw new Error(`${t.mesh} has no material named ${t.material}.`);
    const folds = await garmentFolds(bridge, archive, t, normalOf(use));
    if (folds && (m.bumps ?? 1) > 0 && !foldsMaps.has(folds)) foldsMaps.set(folds, resize(await readTexture(bridge, archive, folds), 2048, 2048, false));
    planned.push({ t, folds, n: times, wears });
  };
  for (const t of targets) await plan(t, n);
  if (materialNamed(archive, m.name, m.image) === "other") {
    const { wearers, unread } = await wearersOf(bridge, archive, folder);
    result.unread = unread;
    const isTarget = (w: Wearer) => targets.some((t) => t.mesh.toLowerCase() === w.mesh.toLowerCase() && t.material.toLowerCase() === w.material.toLowerCase());
    for (const w of wearers.filter((x) => !isTarget(x))) {
      const baked = new RegExp(`^${slug}_x(\\d+)_`, "i").exec(path.win32.basename(w.mi));
      if (baked) await plan(w, Number(baked[1]), w.mi);
      else result.others.push(w); // The plain material, whose own files are written again below.
    }
  }

  // The image, square and seamless, at 1024 px for the maps. Only the directions it does not tile in
  // already are blended: blending fades shifted copies of a sharp pattern (dots) into each other.
  const square = squareCrop(readPng(m.image));
  const tiles = tiling(square);
  result.blended = [...(tiles.across ? [] : ["across" as const]), ...(tiles.down ? [] : ["down" as const])];
  const seamless = result.blended.length ? makeSeamless(square, undefined, { across: !tiles.across, down: !tiles.down }) : square;
  const base = resize(seamless, 1024, 1024);
  const rough = roughnessMap(base);
  const common = { roughnessScale: shine.scale, roughnessBias: shine.bias, ...(m.metal ? { metalness: 1 } : {}) };

  // The plain material, for objects and new meshes: LayerTile repeats all three maps.
  const tex = (suffix: string) => `${folder}\\${slug}${suffix}.xbm`;
  const bumps = normalMap(base, m.bumps ?? 1);
  result.written.push(...(await writeTexture(bridge, archive, tex("_d01"), writePng(base), "color")));
  result.written.push(...(await writeTexture(bridge, archive, tex("_n01"), writePng(bumps), "normal")));
  result.written.push(...(await writeTexture(bridge, archive, tex("_r01"), writePng(rough), "rough")));
  result.written.push(...(await writeTexturedMaterial(bridge, archive, result.mi, { baseColor: tex("_d01"), normal: tex("_n01"), roughness: tex("_r01"), layerTile: n, ...common })));

  // On a garment: the repeat baked into one 2048 px texture (and the roughness at 1024). The garment's
  // own normal map is kept for its folds, with the material's bumps, repeated the same way, laid over it
  // (Bumps Flat keeps the folds alone).
  const baked = new Set<number>();
  for (const { t, folds, n, wears } of planned) {
    let mi = result.mi;
    let how: "repeat in the texture" | "LayerTile" = "LayerTile";
    if (folds) {
      const color = tex(`_x${n}_d01`), roughX = tex(`_x${n}_r01`);
      if (!baked.has(n)) {
        result.written.push(...(await writeTexture(bridge, archive, color, writePng(repeat(seamless, n, 2048)), "color")));
        result.written.push(...(await writeTexture(bridge, archive, roughX, writePng(repeat(rough, n, 1024)), "rough")));
        baked.add(n);
      }
      mi = `${folder}\\${slug}_x${n}_${stem(folds)}.mi`;
      let normal = folds;
      if ((m.bumps ?? 1) > 0) {
        normal = `${folder}\\${slug}_x${n}_${stem(folds)}.xbm`;
        if (!result.written.includes(normal)) {
          result.written.push(...(await writeTexture(bridge, archive, normal, writePng(blendNormals(foldsMaps.get(folds)!, repeat(bumps, n, 2048))), "normal")));
        }
      }
      if (!result.written.includes(mi)) result.written.push(...(await writeTexturedMaterial(bridge, archive, mi, { baseColor: color, normal, roughness: roughX, layerTile: 1, ...common })));
      how = "repeat in the texture";
    }
    if (mi.toLowerCase() !== wears?.toLowerCase()) result.written.push(...(await applyMaterial(bridge, archive, t.mesh, t.material, mi)).filter((f) => !result.written.includes(f)));
    if (wears) result.others.push({ mesh: t.mesh, material: t.material, mi });
    else result.applied.push({ mesh: t.mesh, material: t.material, mi, how });
  }

  // The image and the record, in source\raw: not packed, kept with the project.
  const rawDir = onDisk(path.resolve(archive, "..", "raw"), folder);
  fs.mkdirSync(rawDir, { recursive: true });
  const source = sourceOf(archive, slug), record = path.join(rawDir, `${slug}.edgemat.json`);
  fs.writeFileSync(source, m.image);
  const made = { made: new Date().toISOString(), tool: "EDGEmat", name: m.name, ...m.made, repeat: n, bumps: m.bumps ?? 1, shine: m.shine ?? "satin", metal: !!m.metal, blended: result.blended, material: result.mi, applied: result.applied, ...(result.others.length ? { others: result.others } : {}), files: result.written };
  fs.writeFileSync(record, JSON.stringify(made, null, 2));
  result.raw.push(source, record);
  return result;
}
