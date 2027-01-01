// Game materials on the parts of a prop (EDGEmat #12, design "Game materials on a new mesh", M4): a mesh
// whose material entries are its parts, such as one EDGEfab made from a Tripo model (one entry and one
// submesh per part, each part's own texture atlas). A part can wear a game surface (a one-layer setup EDGEmat
// writes), a game material that suits any shape (a standalone .mi), a generated one (New Material), or go
// back to the model's own texture (the .mi EDGEfab keeps for it). The swap lives only on the part's
// material entry: EDGEfab reads that entry when it adds the prop again, and keeps it.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import { applyMaterial, restoreMaterial } from "./apply";
import type { BridgeClient } from "./bridgeClient";
import { defaultCacheDir } from "./config";
import { applyLayerEdit, DefaultMicroblend, patchFromWords, setupToJson, type LayerWords } from "./edit";
import { namedMaterials } from "./find";
import { findTemplate, gameKey, jsonValue, type Library, type Template } from "./library";
import { colorOrNew, ownSurfaceFiles, readOwnTemplates } from "./newColor";
import { asGamePath, localMaterial, onDisk, readJson, writeJson } from "./project";
import { layerDefault, LayerFields, parseSetup, type Setup, type SetupLayer } from "./setup";
import { primitives, readGlb } from "./glb";
import { describeSurface } from "./surface";

type Json = Record<string, any>;

/**
 * The mask a one-layer setup's .mi names. The engine wants a mask, but layer 0 covers the whole part and
 * reads none, so any of the game's masks does: this one is a vending machine's, the one EDGEfab's check used
 * in the game on 2026-11-17 (a red car paint on a generated prop's body, right by day and night).
 */
export const AnyMask = "base\\environment\\architecture\\common\\shop\\textures\\ml_shop_vending_machine_c_v2_masksset.mlmask";

/**
 * How far one repeat of a game surface spans on a part, in metres, for a part's default tiling. A guess
 * (unverified): the in-game check says whether brick and wood come out the right size.
 */
export const SurfaceRepeat = 1;

const ref = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Default" });
const lower = (p: string) => p.toLowerCase().replace(/\//g, "\\");

// ---------- EDGEfab's record ----------

/** EDGEfab's record of a prop it added (`source\raw\<mod>\props\<name>\<name>.edgefab.json`). */
export interface PropRecord {
  /** The record's file on disk. */
  file: string;
  mesh: string;
  /** One per part: the mesh's material entry name and EDGEfab's own .mi for it (the model's texture). */
  materials: { name: string; mi: string; textures?: string[] }[];
  swapped?: { material: string; base: string }[];
}

/** The project's raw folder beside its archive folder. */
const rawOf = (archive: string) => path.join(path.dirname(archive), "raw");

/** EDGEfab's record for a mesh in a project, when EDGEfab made it. */
export function propRecord(archive: string, mesh: string): PropRecord | undefined {
  const want = lower(mesh);
  const read = (file: string): PropRecord | undefined => {
    try {
      const r = JSON.parse(fs.readFileSync(file, "utf8"));
      return r && typeof r.mesh === "string" && lower(r.mesh) === want && Array.isArray(r.materials) ? { ...r, file } : undefined;
    } catch {
      return undefined;
    }
  };
  const raw = rawOf(archive);
  const beside = onDisk(raw, path.dirname(mesh), `${path.basename(mesh, path.extname(mesh))}.edgefab.json`);
  const direct = fs.existsSync(beside) ? read(beside) : undefined;
  if (direct) return direct;
  // Elsewhere in the raw folder: a few levels down at most.
  const walk = (dir: string, depth: number): PropRecord | undefined => {
    let names: fs.Dirent[];
    try {
      names = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return undefined;
    }
    for (const d of names) if (d.isFile() && d.name.toLowerCase().endsWith(".edgefab.json")) {
      const r = read(path.join(dir, d.name));
      if (r) return r;
    }
    if (depth <= 0) return undefined;
    for (const d of names) if (d.isDirectory()) {
      const r = walk(path.join(dir, d.name), depth - 1);
      if (r) return r;
    }
    return undefined;
  };
  return walk(raw, 6);
}

// ---------- what each part wears ----------

export interface PartWear {
  /**
   * model: the model's own texture (EDGEfab's .mi). surface: a game surface EDGEmat put on it. game: a game
   * material (.mi). layers: game surfaces in layers through a mask (layerPart). made: a material made in the
   * project (New Material, or by hand). other: anything else.
   */
  kind: "model" | "surface" | "layers" | "game" | "made" | "other";
  /** The .mi the part's entry takes as its base. */
  mi?: string;
  /** For a surface or layers: its setup, the (base) surface and its color. */
  setup?: string;
  surface?: string;
  color?: string;
  /** For layers: the surfaces over the base, in order, and the mask that cuts them. */
  layers?: string[];
  mask?: string;
  /** In plain words. */
  plain: string;
}

export interface Part {
  /** The mesh's material entry name. */
  name: string;
  wears: PartWear;
  /** EDGEfab's own .mi for the part, when EDGEfab made the prop: Back to the Model's Texture. */
  model?: string;
  /** The appearances whose submeshes use this entry. */
  appearances: string[];
}

/** The folder EDGEmat writes a prop's part materials to: `<mesh folder>\materials`. */
export const partFolder = (mesh: string) => `${path.dirname(mesh).replace(/\//g, "\\")}\\materials`;

/**
 * The folder EDGEmat writes the part materials of a game mesh on the Desk to: `<mesh folder>\edgemat\<mesh
 * name>`. The game has no such folder, so the files never replace a game file when they go into a project,
 * and two meshes in one folder keep their own.
 */
export const deskPartFolder = (mesh: string) => `${path.dirname(mesh).replace(/\//g, "\\")}\\edgemat\\${path.basename(mesh, path.extname(mesh))}`;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "part";
const stemWords = (p: string) => path.basename(p, path.extname(p)).replace(/[_-]+/g, " ").trim();

/** Each material entry of a mesh in a project (its parts) and what it wears now. */
export async function partsOf(bridge: BridgeClient, lib: Library | undefined, archive: string, mesh: string): Promise<{ parts: Part[]; record?: PropRecord }> {
  const record = propRecord(archive, mesh);
  const root = (await readJson(bridge, archive, mesh)).json.Data.RootChunk;
  const parts: Part[] = [];
  const apps = (root.appearances ?? []).map((a: Json) => ({ name: appearanceName(a), uses: new Set(((a.Data ?? a).chunkMaterials ?? []).map((c: Json) => String(jsonValue(c)).toLowerCase())) }));
  for (const e of root.materialEntries ?? []) {
    const name = String(jsonValue(e.name));
    const model = record?.materials.find((m) => m.name.toLowerCase() === name.toLowerCase())?.mi;
    const local = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
    const inst = local ? localMaterial(root, e.index) : undefined;
    const mi: string | undefined = local ? jsonValue(inst?.baseMaterial) : externalOf(root, e.index);
    const ownValues = !!inst?.values?.length;
    const appearances = apps.filter((a: { uses: Set<string> }) => a.uses.has(name.toLowerCase())).map((a: { name: string }) => a.name);
    parts.push({ name, model, appearances, wears: await wearOf(bridge, lib, archive, mesh, name, mi, ownValues, model) });
  }
  return { parts, record };
}

async function wearOf(bridge: BridgeClient, lib: Library | undefined, archive: string, mesh: string, name: string, mi: string | undefined, ownValues: boolean, model?: string): Promise<PartWear> {
  if (!mi) return { kind: "other", plain: "no material" };
  if (model && lower(mi) === lower(model) && !ownValues) return { kind: "model", mi, plain: "the model's own texture" };
  const inProject = fs.existsSync(onDisk(archive, mi));
  if (inProject && [partFolder(mesh), deskPartFolder(mesh)].some((f) => lower(path.win32.dirname(mi)) === lower(f))) {
    const setup = mi.replace(/\.mi$/i, ".mlsetup");
    if (fs.existsSync(onDisk(archive, setup))) {
      try {
        const s = parseSetup((await readJson(bridge, archive, setup)).json);
        const l = s.layers[0];
        const titleOf = (p: string) => findTemplate(lib, p)?.title ?? stemWords(p);
        const t = findTemplate(lib, l.material);
        const c = t ? describeSurface(t).colors.find((x) => x.name === l.colorScale) : undefined;
        const plain = `${titleOf(l.material)}${c ? `, ${c.plain}` : ""}`;
        if (s.layers.length > 1) {
          // layerPart's: the mask the .mi names, and the surfaces over the base.
          const values = (await readJson(bridge, archive, mi)).json.Data.RootChunk.values ?? [];
          const mask = jsonValue(values.find((v: Json) => v.MultilayerMask)?.MultilayerMask);
          const over = s.layers.slice(1).map((x) => x.material);
          return { kind: "layers", mi, setup, surface: l.material, color: l.colorScale, layers: over, ...(typeof mask === "string" ? { mask } : {}), plain: `${plain}, with ${over.map(titleOf).join(", ")} over it` };
        }
        return { kind: "surface", mi, setup, surface: l.material, color: l.colorScale, plain };
      } catch {
        // Read below as a material made in the project.
      }
    }
  }
  if (inProject) return { kind: "made", mi, plain: `${stemWords(mi)} (made in this project)` };
  return { kind: "game", mi, plain: `${stemWords(mi)} (the game's)` };
}

// ---------- a game surface on a part ----------

export interface SurfaceChoice {
  /** The surface: its game path, name or words (as mat_edit takes them). */
  surface: string;
  /** A color preset's name, or words ("dark red", #rrggbb): the surface's closest. Default: the surface's own. */
  color?: string;
  /**
   * With a color the surface has nothing close to: add it to a copy of the surface in the project (New colors),
   * instead of taking the closest. Default false. A composed or layered part (compose.ts) has its own choice.
   */
  newColor?: boolean;
  /** How many times the surface repeats across the part's UV square. Default: from the part's size (SurfaceRepeat). */
  tile?: number;
  roughness?: string;
  metal?: string;
  bumps?: string;
  microblend?: string;
}

export interface PartResult {
  /** Project files written, relative to the archive folder. */
  written: string[];
  mi: string;
  setup?: string;
  surface?: Template;
  color?: string;
  tile?: number;
  notes: string[];
}

/** A setup of one layer, all defaults, before the surface goes on. */
export function oneLayer(): Setup {
  const layer = {} as SetupLayer;
  for (const k of LayerFields) (layer as unknown as Record<string, unknown>)[k] = layerDefault(k);
  layer.microblend = DefaultMicroblend;
  return { jsonVersion: "0.0.9", ratio: 1, useNormal: true, layers: [layer] };
}

/** A .mi on multilayered.mt naming a setup and a mask, with nothing embedded. */
export function layeredMaterialJson(setup: string, mask: string = AnyMask): Json {
  return materialFileJson({
    $type: "CMaterialInstance",
    audioTag: { $type: "CName", $storage: "string", $value: "None" },
    baseMaterial: ref("engine\\materials\\multilayered.mt"),
    cookingPlatform: "PLATFORM_PC",
    enableMask: 0,
    metadata: null,
    resourceVersion: 4,
    values: [
      { $type: "rRef:Multilayer_Setup", MultilayerSetup: ref(setup) },
      { $type: "rRef:Multilayer_Mask", MultilayerMask: ref(mask) },
    ],
  });
}

/** A material instance (a CMaterialInstance, as a mesh holds its own) as an .mi file of its own. */
export function materialFileJson(instance: Json): Json {
  return {
    Header: { WolvenKitVersion: "9.1.0", WKitJsonVersion: "0.0.9", GameVersion: 2310, DataType: "CR2W" },
    Data: {
      Version: 195,
      BuildVersion: 0,
      RootChunk: { ...instance, cookingPlatform: "PLATFORM_PC" },
      // A game ml_*.mi embeds its setup (EmbeddedFiles, Flags Embedded) and keeps that look over the one it
      // names: EDGEmat writes its own, with nothing embedded (EDGEmat #12).
      EmbeddedFiles: [],
    },
  };
}

/** The .mi an external material entry names: in the mesh's external list, else its preload list. */
export const externalOf = (root: Json, index: number): string | undefined => jsonValue(root.externalMaterials?.[index]) ?? jsonValue(root.preloadExternalMaterials?.[index]);

/**
 * Adds a material entry to a mesh that names an .mi file: an external material, so the mesh's local material
 * buffer is left as it is. A mesh that keeps its external materials in the preload list alone (the game's hair
 * caps) gets the new one there, since an index means one list or the other.
 */
export function addExternal(root: Json, name: string, mi: string): Json {
  const preload = !root.externalMaterials?.length && !!root.preloadExternalMaterials?.length;
  const list: Json[] = preload ? root.preloadExternalMaterials : (root.externalMaterials ??= []);
  list.push(ref(mi));
  const entry = { $type: "CMeshMaterialEntry", index: list.length - 1, isLocalInstance: 0, name: cname(name) };
  (root.materialEntries ??= []).push(entry);
  return entry;
}

/**
 * A game surface on one part: a one-layer setup and its .mi, written to `<mesh folder>\materials\<part>`
 * (the same files each time, so a part has one), and the part's entry pointed at the .mi. The setup is an
 * ordinary one: the setup editor opens it for the color, tiling and the rest. `folder`: where the files go
 * (deskPartFolder for a game mesh on the Desk). `dir`: EDGEmat's cache, for a new color's surface texture.
 */
export async function useSurface(bridge: BridgeClient, lib: Library, archive: string, mesh: string, material: string, choice: SurfaceChoice, folder = partFolder(mesh), dir = defaultCacheDir()): Promise<PartResult> {
  const notes: string[] = [];
  // A surface of the project's own (made from a picture, or with colors added), named by its path.
  if (!findTemplate(lib, choice.surface)) await readOwnTemplates(bridge, archive, [choice.surface]);
  const words: LayerWords = { surface: choice.surface, color: choice.color, roughness: choice.roughness, metal: choice.metal, bumps: choice.bumps, microblend: choice.microblend };
  let setup = oneLayer();
  let copy: string | undefined;
  if (choice.newColor && choice.color) {
    const surface = patchFromWords(setup, 0, { surface: choice.surface }, lib).patch.material ?? choice.surface;
    const c = await colorOrNew(bridge, lib, dir, archive, surface, choice.color);
    words.surface = c.surface;
    words.color = c.color;
    copy = c.added?.surface;
    notes.push(...c.notes);
  }
  const { patch, notes: said } = patchFromWords(setup, 0, words, lib);
  notes.push(...said.map((n) => n.replace(/^Layer 0: /, "")));
  const edit = applyLayerEdit(setup, 0, patch, lib);
  setup = edit.setup;
  const t = findTemplate(lib, setup.layers[0].material);
  // Without a color named: the surface's own default (applyLayerEdit set it).
  let tile = choice.tile;
  if (tile === undefined) {
    const own = await partTile(bridge, archive, mesh, material);
    tile = own.tile;
    notes.push(own.note);
  }
  setup = applyLayerEdit(setup, 0, { matTile: tile }, lib).setup;
  const base = `${folder}\\${slug(material)}`;
  const setupPath = `${base}.mlsetup`, mi = `${base}.mi`;
  await writeJson(bridge, archive, setupPath, setupToJson(setup));
  await writeJson(bridge, archive, mi, layeredMaterialJson(setupPath));
  // A composed material the part wore before (composeMaterial's onPart) left its mask here: nothing names it now.
  fs.rmSync(onDisk(archive, `${base}.mlmask`), { force: true });
  const written = [setupPath, mi, ...ownSurfaceFiles(archive, setup.layers[0].material)];
  if (copy && !written.includes(copy)) written.push(copy);
  for (const f of await applyMaterial(bridge, archive, mesh, material, mi)) if (!written.includes(f)) written.push(f);
  return { written, mi, setup: setupPath, surface: t, color: setup.layers[0].colorScale, tile, notes };
}

/** The tiling that gives a game surface its size on a part, from the part's size, with the words that say so. */
export async function partTile(bridge: BridgeClient, archive: string, mesh: string, material: string): Promise<{ tile: number; note: string; known: boolean }> {
  const size = await partSize(bridge, archive, mesh, material).catch(() => undefined);
  if (!size) return { tile: 1, known: false, note: "Tiling 1: the part's size could not be read (change it in the setup editor)." };
  const tile = Math.max(0.1, Math.min(100, Math.round((size / SurfaceRepeat) * 10) / 10));
  return { tile, known: true, note: `Tiling ${tile}: the part spans about ${size.toFixed(2)} m of its UV square, one repeat a ${SurfaceRepeat} m (change it in the setup editor).` };
}

/** A part's own triangles: the metres it spans across its UV square, and the texels of that square it shows (UvSide a side, all its LODs). */
interface PartShape { metres?: number; used: Uint8Array; share: number }

const UvSide = 1024;

/** The last few read, by mesh file and part: a match, its build and its tiling each ask. */
const shapes = new Map<string, PartShape>();

/**
 * Read from WolvenKit's export of the mesh: the part's submeshes, by the material names of the first appearance that
 * wears it (a part can be worn by a later one only, as each of the game dumpster's paints is). The metres are the
 * square root of its surface area over its UV area, on its most detailed LOD.
 */
async function partShape(bridge: BridgeClient, archive: string, mesh: string, material: string): Promise<PartShape | undefined> {
  const src = onDisk(archive, mesh);
  if (!fs.existsSync(src)) return undefined;
  const stat = fs.statSync(src), key = `${src}|${stat.size}|${stat.mtimeMs}|${material}`.toLowerCase();
  const known = shapes.get(key);
  if (known) return known;
  const root = (await readJson(bridge, archive, mesh)).json.Data.RootChunk;
  const chunkMaterials: string[] | undefined = (root.appearances ?? [])
    .map((a: Json) => ((a.Data ?? a).chunkMaterials ?? []).map((n: Json) => String(jsonValue(n))))
    .find((names: string[]) => names.some((n) => n.toLowerCase() === material.toLowerCase()));
  if (!chunkMaterials) return undefined;
  const scratch = path.join(path.dirname(archive), "raw", "edgemat", "parts", "export");
  const out = await bridge.exportFile(src, archive, scratch, { meshMaterials: false });
  const rel = out.written.find((f) => /\.glb$/i.test(f));
  if (!out.ok || !rel) return undefined;
  const glbFile = onDisk(scratch, rel);
  const g = readGlb(fs.readFileSync(glbFile));
  fs.rmSync(glbFile, { force: true });
  let area = 0, uvArea = 0;
  const used = new Uint8Array(UvSide * UvSide);
  for (const p of primitives(g)) {
    const chunk = Number(/submesh_(\d+)/i.exec(p.mesh)?.[1] ?? -1);
    if (chunkMaterials[chunk]?.toLowerCase() !== material.toLowerCase() || !p.uv) continue;
    const detailed = /lod_?1\b/i.test(p.mesh) || !/lod_?\d/i.test(p.mesh);
    for (let t = 0; t < p.idx.length; t += 3) {
      const [a, b, c] = [p.idx[t], p.idx[t + 1], p.idx[t + 2]];
      drawUv(used, p.uv[a * 2], p.uv[a * 2 + 1], p.uv[b * 2], p.uv[b * 2 + 1], p.uv[c * 2], p.uv[c * 2 + 1]);
      if (!detailed) continue;
      const e1 = [0, 1, 2].map((k) => p.pos[b * 3 + k] - p.pos[a * 3 + k]), e2 = [0, 1, 2].map((k) => p.pos[c * 3 + k] - p.pos[a * 3 + k]);
      area += Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2;
      uvArea += Math.abs((p.uv[b * 2] - p.uv[a * 2]) * (p.uv[c * 2 + 1] - p.uv[a * 2 + 1]) - (p.uv[c * 2] - p.uv[a * 2]) * (p.uv[b * 2 + 1] - p.uv[a * 2 + 1])) / 2;
    }
  }
  let n = 0;
  for (const v of used) n += v;
  const shape: PartShape = { metres: area > 0 && uvArea > 0 ? Math.sqrt(area / uvArea) : undefined, used, share: n / used.length };
  if (shapes.size >= 8) shapes.delete(shapes.keys().next().value!);
  shapes.set(key, shape);
  return shape;
}

/** Marks the texels of one triangle (by their centres, and its corners' own, so a tiny one still counts); UVs past the square wrap, as the game repeats a texture. */
function drawUv(used: Uint8Array, u0: number, v0: number, u1: number, v1: number, u2: number, v2: number): void {
  const S = UvSide, wrap = (n: number) => ((n % S) + S) % S;
  const x = [u0 * S, u1 * S, u2 * S], y = [v0 * S, v1 * S, v2 * S];
  if (![...x, ...y].every(Number.isFinite)) return;
  for (let k = 0; k < 3; k++) used[wrap(Math.floor(y[k])) * S + wrap(Math.floor(x[k]))] = 1;
  const d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
  if (!d) return;
  const left = Math.floor(Math.min(...x)), right = Math.ceil(Math.max(...x)), top = Math.floor(Math.min(...y)), bottom = Math.ceil(Math.max(...y));
  // One that spans the square several times over covers all of it: no need to walk each repeat.
  if (right - left > 4 * S || bottom - top > 4 * S) { used.fill(1); return; }
  for (let py = top; py < bottom; py++) for (let px = left; px < right; px++) {
    const cx = px + 0.5 - x[0], cy = py + 0.5 - y[0];
    const a = (cx * (y[2] - y[0]) - cy * (x[2] - x[0])) / d, b = (cy * (x[1] - x[0]) - cx * (y[1] - y[0])) / d;
    if (a >= 0 && b >= 0 && a + b <= 1) used[wrap(py) * S + wrap(px)] = 1;
  }
}

const partSize = async (bridge: BridgeClient, archive: string, mesh: string, material: string) => (await partShape(bridge, archive, mesh, material))?.metres;

/**
 * Which of a texture's texels a part shows, as a PNG in the cache (`dir`), white where it does: a picture laid out for
 * the part is matched there only (MatchRequest.used). A generated model's texture is often half empty, and the empty
 * part is no material. Undefined when the part shows all of it, or its UVs cannot be read.
 */
export async function partUsed(bridge: BridgeClient, dir: string, archive: string, mesh: string, material: string): Promise<{ file: string; share: number } | undefined> {
  const shape = await partShape(bridge, archive, mesh, material).catch(() => undefined);
  if (!shape || shape.share < 0.001 || shape.share > 0.98) return undefined;
  const png = new PNG({ width: UvSide, height: UvSide });
  for (let i = 0; i < shape.used.length; i++) { const v = shape.used[i] ? 255 : 0; png.data.set([v, v, v, 255], i * 4); }
  const file = path.join(dir, "match", `used-${crypto.createHash("sha1").update(shape.used).digest("hex").slice(0, 12)}.png`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, PNG.sync.write(png));
  }
  return { file, share: shape.share };
}

/** What buildFromPicture reads from a part, for a match of its own before it (matchPicture's `used` and `tile`): the same regions, by the same numbers. */
export async function partFit(bridge: BridgeClient, dir: string, archive: string, mesh: string, material: string): Promise<{ used?: string; tile?: number }> {
  const used = await partUsed(bridge, dir, archive, mesh, material), own = await partTile(bridge, archive, mesh, material);
  return { ...(used ? { used: used.file } : {}), ...(own.known ? { tile: own.tile } : {}) };
}

// ---------- layers through a mask, as a new appearance (EDGEmat #22, for EDGEfab's FM) ----------

/** One layer of a part's layered material: a game surface in words or by path, as useSurface takes it, and how much of it shows. */
export interface PartLayer extends SurfaceChoice {
  /** 0 to 1. Default 1. */
  opacity?: number;
  /** How many times the microblend repeats (mbTile): smaller wear is a larger number. */
  microblendTile?: number;
  microblendContrast?: number;
}

export interface LayerPartRequest {
  /** The mesh's game path (its copy in the project, or in a Desk entry's folder). */
  mesh: string;
  /** The material entry the part uses now, as partsOf names it. */
  part: string;
  /** The appearance to copy. Default: the mesh's first. */
  from?: string;
  /** The new appearance's name. Calling again with the same name replaces it. Not with onPart. */
  appearance?: string;
  /**
   * The layers on the part's own entry, in every appearance that uses it, in place of a new appearance: what
   * useSurface does with one surface (EDGEfab's game material on a part). Again replaces it. Not with `keep`:
   * a second call would stack the layers on the first's.
   */
  onPart?: boolean;
  /** Layer 0, under everything. Default: the game surface the part wears now (useSurface's one-layer setup). */
  base?: PartLayer;
  /** Layer 1 and up, in the mask's order: layers[i] shows where the mask's layer i + 1 is white. */
  layers: PartLayer[];
  /** The .mlmask that cuts the layers (EDGEfab writes it into the project), as a game path. */
  mask: string;
  /**
   * Keep the part's own layered setup, every layer as it is, with `layers` on top (EDGEmat #25, a game
   * prop's layered body): layer N + i is layers[i], N the part's own layer count, and `mask` holds the
   * part's N masks first, then one per added layer, all at one size (REDbridge's import mixes up layers of
   * different sizes). Refused with `base`, and for a part that wears no
   * multilayered setup.
   */
  keep?: boolean;
}

export interface LayerPartResult {
  /** Project files written, relative to the archive folder. */
  written: string[];
  setup: string;
  mi: string;
  /** The new material entry, used only by the new appearance; with onPart, the part's own. */
  materialEntry: string;
  /** The new appearance; left out with onPart. */
  appearance?: string;
  /** With keep: how many of the part's own layers were kept (N), and the mask set they came with. */
  kept?: number;
  keptMask?: string;
  notes: string[];
}

/** The most layers a setup takes in EDGEmat (design: 20). How many the game draws on a prop is unverified. */
export const MostLayers = 20;

/** The material entry layerPart makes for a part's appearance. */
export const layeredEntryName = (part: string, appearance: string) => `${part}_${slug(appearance)}`;

/** The name of layerPart's files, without an ending: one per appearance, or the part's own (onPart, as useSurface's). */
export const layeredFileName = (part: string, appearance?: string) => (appearance ? `${slug(part)}__${slug(appearance)}` : slug(part));

export const cname = (s: string) => ({ $type: "CName", $storage: "string", $value: s });
export const appearanceName = (a: Json) => String(jsonValue((a.Data ?? a).name) ?? "");

/**
 * A part's material as several layers, each cut by a mask, as a new appearance (EDGEmat #22): a setup of
 * `base` then `layers`, and its .mi over multilayered.mt naming the setup and `mask`, in `folder`; a new
 * material entry pointing at the .mi; and an appearance copied from `from` with the part's submeshes on the
 * new entry. Every other appearance and entry stays as it was. The same appearance name again replaces it.
 * A layer's tiling defaults to the base's, so every layer has the same scale on the part.
 *
 * With `onPart` the layers go on the part's own entry instead, in every appearance that uses it: the setup and
 * .mi at `folder\<part>`, where useSurface puts a one-layer one, so a part has one material at a time.
 */
export async function layerPart(bridge: BridgeClient, lib: Library, archive: string, req: LayerPartRequest, folder = partFolder(req.mesh)): Promise<LayerPartResult> {
  const { mesh, part } = req;
  const appearance = req.appearance?.trim() ?? "";
  if (req.onPart && (appearance || req.from)) throw new Error("Give onPart or a new appearance, not both: onPart changes the part in every appearance that uses it.");
  if (req.onPart && req.keep) throw new Error("keep needs a new appearance: on the part itself, a second call would stack its layers on the first's.");
  if (!req.onPart && !appearance) throw new Error("Name the new appearance, or pass onPart to change the part itself.");
  if (!req.layers?.length) throw new Error("Give at least one layer over the base.");
  if (req.keep && req.base) throw new Error("Give keep or base, not both: keep keeps the part's own layers under the new ones, base starts from one surface.");
  if (!req.keep && req.layers.length + 1 > MostLayers) throw new Error(`A setup takes at most ${MostLayers} layers; this asks for ${req.layers.length + 1}.`);
  // A file on disk keeps its own slashes (a Linux path, #27); a game path takes backslashes.
  let mask = path.isAbsolute(req.mask) ? req.mask : req.mask.replace(/\//g, "\\");
  if (path.isAbsolute(mask)) {
    const rel = asGamePath(path.relative(archive, mask));
    if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error(`The mask ${req.mask} is not in this project's archive folder (${archive}).`);
    mask = rel;
  }
  if (!/\.mlmask$/i.test(mask)) throw new Error(`The mask is an .mlmask file: ${req.mask}.`);
  const notes: string[] = [];
  if (!fs.existsSync(onDisk(archive, mask))) notes.push(`The mask ${mask} is not in the project: the game must have it, or the appearance shows no layers but the base.`);

  await readOwnTemplates(bridge, archive, [...(req.base ? [req.base.surface] : []), ...req.layers.map((l) => l.surface)].filter((s) => !findTemplate(lib, s)));
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const entries: Json[] = (root.materialEntries ??= []);
  const named = (n: string) => entries.find((e) => String(jsonValue(e.name)).toLowerCase() === n.toLowerCase());
  if (!named(part)) throw new Error(`${mesh} has no material named ${part}. It has: ${entries.map((e) => String(jsonValue(e.name))).join(", ")}.`);
  const apps: Json[] = (root.appearances ??= []);
  const from = req.from ? apps.find((a) => appearanceName(a).toLowerCase() === req.from!.toLowerCase()) : apps[0];
  if (!from) throw new Error(req.from ? `${mesh} has no appearance ${req.from}. It has: ${apps.map(appearanceName).join(", ")}.` : `${mesh} has no appearance to copy.`);
  if (appearanceName(from).toLowerCase() === appearance.toLowerCase()) throw new Error(`The new appearance needs a name of its own: ${appearance} is the one it is copied from.`);
  const chunks: Json[] = (from.Data ?? from).chunkMaterials ?? [];
  if (!req.onPart && !chunks.some((c) => String(jsonValue(c)).toLowerCase() === part.toLowerCase())) throw new Error(`${appearanceName(from)} does not use ${part} on any submesh.`);

  // Layer 0: the base named, else the surface the part wears now.
  let setup: Setup;
  const words = (l: PartLayer): LayerWords => ({ surface: l.surface, color: l.color, roughness: l.roughness, metal: l.metal, bumps: l.bumps, microblend: l.microblend, tile: l.tile, opacity: l.opacity, microblendTile: l.microblendTile, microblendContrast: l.microblendContrast });
  const put = (index: number, l: PartLayer) => {
    const { patch, notes: said } = patchFromWords(setup, index, words(l), lib);
    notes.push(...said);
    setup = applyLayerEdit(setup, index, patch, lib).setup;
  };
  let kept: number | undefined, keptMask: string | undefined;
  if (req.keep) {
    // The part's own setup, through its material chain (a local multilayered.mt instance on most game props).
    const use = (await namedMaterials(bridge, mesh, [part], archive))[0];
    if (!use?.multilayered || !use.setup) throw new Error(`${part} wears no layered material of its own (${use?.base || "no material"}), so there are no layers to keep: pass base instead.`);
    setup = parseSetup((await readJson(bridge, archive, use.setup)).json);
    kept = setup.layers.length;
    keptMask = use.mask;
    if (kept + req.layers.length > MostLayers) throw new Error(`A setup takes at most ${MostLayers} layers; ${part} has ${kept} of its own and this adds ${req.layers.length}.`);
    // REDbridge's .mlmask import keeps every layer only when all are one size (EDGEfab, 2026-12-11: the air
    // conditioner's 64² and 128² masks beside a 512² one came back wrong), so the part's own masks are scaled.
    notes.push(`Layers 0 to ${kept - 1}: the part's own ${kept} (${use.setup}), as they are; the mask must hold their ${kept} masks first${keptMask ? ` (from ${keptMask})` : ""}, then one per added layer, every layer scaled to one size (the import mixes up layers of different sizes).`);
  } else if (req.base) {
    setup = oneLayer();
    let tile = req.base.tile;
    if (tile === undefined) {
      const own = await partTile(bridge, archive, mesh, part);
      tile = own.tile;
      notes.push(own.note);
    }
    put(0, { ...req.base, tile });
  } else {
    const wear = await wearOf(bridge, lib, archive, mesh, part, materialOf(root, part), false);
    if (wear.kind !== "surface" || !wear.setup) throw new Error(`${part} wears ${wear.plain}, not a game surface: pass base (the surface under the layers), or put a game surface on the part first.`);
    const s = parseSetup((await readJson(bridge, archive, wear.setup)).json);
    setup = { ...s, layers: [{ ...s.layers[0] }] };
    notes.push(`Layer 0: the part's surface now, ${wear.plain}.`);
  }
  const baseTile = setup.layers[0].matTile;
  const first = setup.layers.length;
  for (const [i, l] of req.layers.entries()) {
    setup = { ...setup, layers: [...setup.layers, oneLayer().layers[0]] };
    put(first + i, { ...l, tile: l.tile ?? baseTile });
  }

  const base = `${folder}\\${layeredFileName(part, req.onPart ? undefined : appearance)}`;
  const setupPath = `${base}.mlsetup`, mi = `${base}.mi`;
  await writeJson(bridge, archive, setupPath, setupToJson(setup));
  await writeJson(bridge, archive, mi, layeredMaterialJson(setupPath, mask));
  if (req.onPart) {
    const written = [...new Set([setupPath, mi, ...(await applyMaterial(bridge, archive, mesh, part, mi))])];
    return { written, setup: setupPath, mi, materialEntry: part, notes };
  }

  // The new entry: an external material, so the mesh's local material buffer is left as it is.
  const entryName = layeredEntryName(part, appearance);
  const had = named(entryName);
  const external: Json[] = (root.externalMaterials ??= []);
  if (had && !(Number(had.isLocalInstance) === 1 || had.isLocalInstance === true) && external[had.index]) external[had.index] = { ...external[had.index], ...ref(mi) };
  else {
    if (had) entries.splice(entries.indexOf(had), 1);
    addExternal(root, entryName, mi);
  }

  // The appearance: `from`'s submeshes, the part's on the new entry.
  const chunkMaterials = chunks.map((c) => (String(jsonValue(c)).toLowerCase() === part.toLowerCase() ? cname(entryName) : JSON.parse(JSON.stringify(c))));
  const data = { ...JSON.parse(JSON.stringify(from.Data ?? from)), name: cname(appearance), chunkMaterials };
  const same = apps.find((a) => appearanceName(a).toLowerCase() === appearance.toLowerCase());
  if (same) {
    if (same.Data) same.Data = data;
    else apps[apps.indexOf(same)] = data;
  } else {
    let most = -1;
    JSON.stringify(root, (k, v) => (k === "HandleId" && Number(v) > most ? ((most = Number(v)), v) : v));
    apps.push(from.Data ? { HandleId: String(most + 1), Data: data } : data);
  }
  await writeJson(bridge, archive, mesh, json);
  return { written: [setupPath, mi, mesh], setup: setupPath, mi, materialEntry: entryName, appearance, ...(kept !== undefined ? { kept, ...(keptMask ? { keptMask } : {}) } : {}), notes };
}

// ---------- a game material on a part ----------

export interface MaterialFit {
  fits: boolean;
  /** Why it does or does not suit any shape, in plain words. */
  why: string;
  /** The material template at the end of its chain. */
  base: string;
  /** Every texture it names along its chain. */
  textures: string[];
  glow: boolean;
  glass: boolean;
}

/** Shaders made for one kind of mesh or effect, never for a prop's part. */
const NotForParts = /decal|parallax|terrain|\\fx\\|skin|hair|eye|vehicle_destr|hologram|ocean|water|sky|particle|cloth|cable|road|foliage|tree|grass|billboard|ui_|screen|video|mirror/i;
/** Folders whose textures tile on any shape: the game's surface library and the engine's plain maps. */
const AnyShapeTextures = /^(base|ep1)\\surfaces\\|^engine\\/i;

/** Reads a game .mi's chain and says whether it suits any shape (a generated part's own UVs). */
export async function materialFit(bridge: BridgeClient, mi: string, archive?: string, cache = new Map<string, Json>()): Promise<MaterialFit> {
  const textures: string[] = [];
  let glow = false;
  let current = mi;
  let base = "";
  for (let depth = 0; depth < 8 && current; depth++) {
    if (!/\.mi$/i.test(current)) {
      base = current;
      break;
    }
    const k = lower(current);
    let root = cache.get(k);
    if (!root) {
      const local = archive && fs.existsSync(onDisk(archive, current));
      const r = local ? await bridge.fileToJson(onDisk(archive!, current)) : await bridge.toJson(current);
      if (!r.json) throw new Error(`${current} could not be read.`);
      root = JSON.parse(r.json).Data.RootChunk as Json;
      cache.set(k, root);
    }
    for (const value of root.values ?? []) {
      for (const [key, x] of Object.entries(value)) {
        if (key === "$type") continue;
        const p = jsonValue(x);
        if (typeof p === "string" && /\.(xbm|mlsetup|mlmask)$/i.test(p) && !textures.includes(p)) textures.push(p);
        if (/^Emissive/i.test(key) && (key !== "EmissiveEV" || Number(p) > 0)) glow = true;
      }
    }
    current = jsonValue(root.baseMaterial) ?? "";
    base = current;
  }
  const glass = /glass/i.test(base);
  const out = (fits: boolean, why: string): MaterialFit => ({ fits, why, base, textures, glow, glass });
  if (/multilayered/i.test(base)) return out(false, "a layered material, its mask painted for another mesh");
  if (NotForParts.test(base)) return out(false, `made for another kind of mesh or effect (${path.basename(base)})`);
  const odd = textures.find((t) => !AnyShapeTextures.test(t));
  if (odd) return out(false, `its textures are painted for another mesh (${odd})`);
  return out(true, textures.length ? "its textures tile on any shape (the game's surfaces and plain maps)" : "it has no textures of its own");
}

/**
 * A game material (.mi) on one part, as it is: the part's entry takes it as its base. A material that does
 * not suit any shape (materialFit) is refused unless `force`, with why.
 */
export async function useGameMaterial(bridge: BridgeClient, archive: string, mesh: string, material: string, mi: string, opts: { force?: boolean } = {}): Promise<PartResult & { fit: MaterialFit }> {
  const fit = await materialFit(bridge, mi, archive);
  if (!fit.fits && !opts.force) throw new Error(`${mi} does not suit a prop's part: ${fit.why}. Pass force to use it anyway.`);
  const written = await applyMaterial(bridge, archive, mesh, material, mi);
  return { written, mi, notes: fit.fits ? [] : [`Used anyway: ${fit.why}.`], fit };
}

/** The part back on the model's own texture: the .mi EDGEfab keeps for it. */
export async function backToModel(bridge: BridgeClient, archive: string, mesh: string, material: string): Promise<PartResult> {
  const record = propRecord(archive, mesh);
  const own = record?.materials.find((m) => m.name.toLowerCase() === material.toLowerCase())?.mi;
  if (!own) throw new Error(record ? `EDGEfab's record (${record.file}) has no material ${material}.` : `${mesh} has no EDGEfab record, so there is no model texture to go back to.`);
  const written = await applyMaterial(bridge, archive, mesh, material, own);
  return { written, mi: own, notes: [] };
}

/**
 * A material of a game mesh's copy (on the Desk) back as the game's mesh has it, and the surface files
 * EDGEmat wrote for it in `folder` deleted. The mesh's other materials keep their changes.
 */
export async function backToGame(bridge: BridgeClient, archive: string, mesh: string, material: string, folder = deskPartFolder(mesh)): Promise<PartResult> {
  const written = await restoreMaterial(bridge, archive, mesh, material);
  if (!written.length) throw new Error(`${mesh} has no copy in ${archive} to change.`);
  const notes = dropPartFiles(archive, material, folder).map((f) => `Deleted ${f}.`);
  const root = (await readJson(bridge, archive, mesh)).json.Data.RootChunk;
  return { written, mi: materialOf(root, material) ?? "", notes };
}

/**
 * Deletes the surface files EDGEmat wrote for a material in `folder` (its setup, .mi and mask), when the material
 * no longer wears them (a game material or the game's own went on). Answers the game paths deleted.
 */
export function dropPartFiles(archive: string, material: string, folder: string): string[] {
  const out: string[] = [];
  for (const ext of [".mi", ".mlsetup", ".mlmask"]) {
    const rel = `${folder}\\${slug(material)}${ext}`;
    const f = onDisk(archive, rel);
    if (fs.existsSync(f)) {
      fs.rmSync(f, { force: true });
      out.push(rel);
    }
  }
  return out;
}

/** The .mi a mesh's material entry takes as its base (its local instance's, or its external one). */
export function materialOf(root: Json, material: string): string | undefined {
  const e = (root.materialEntries ?? []).find((x: Json) => String(jsonValue(x.name)).toLowerCase() === material.toLowerCase());
  if (!e) return undefined;
  const local = Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
  return local ? jsonValue(localMaterial(root, e.index)?.baseMaterial) : externalOf(root, e.index);
}

// ---------- the game's materials that suit any shape ----------

export interface GameMaterial {
  path: string;
  /** Plain words from its file name. */
  name: string;
  base: string;
  glow: boolean;
  glass: boolean;
  /** Its color texture, when it has one: for a picture. */
  color?: string;
}

export interface GameMaterialList {
  version: number;
  key: string;
  made: string;
  /** How many .mi files were read. */
  read: number;
  materials: GameMaterial[];
}

const ListVersion = 1;
const listFile = (dir: string) => path.join(dir, "game-materials.json");

export function loadGameMaterials(dir: string): GameMaterialList | undefined {
  try {
    const l = JSON.parse(fs.readFileSync(listFile(dir), "utf8")) as GameMaterialList;
    return l.version === ListVersion ? l : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Every .mi of the game, by name. REDbridge's search gives at most 5000 names a query, so the names are
 * asked for by the last letter before ".mi".
 */
async function allMaterialPaths(bridge: BridgeClient): Promise<string[]> {
  const out = new Set<string>();
  for (const c of "abcdefghijklmnopqrstuvwxyz0123456789_-") {
    const r = await bridge.search(`${c}.mi`, 5000);
    for (const f of (r as any).items ?? (r as any).files ?? []) {
      const p = typeof f === "string" ? f : f.name ?? f.path;
      if (typeof p === "string" && /\.mi$/i.test(p)) out.add(p);
    }
  }
  return [...out];
}

/**
 * The game's materials that suit any shape, read once per game version (about a minute) and kept in
 * `<dir>\game-materials.json`. `progress` gets how many of how many are read.
 */
export async function gameMaterials(bridge: BridgeClient, dir: string, progress?: (done: number, of: number) => void): Promise<GameMaterialList> {
  const key = await gameKey(bridge);
  const had = loadGameMaterials(dir);
  if (had && had.key === key) return had;
  const paths = await allMaterialPaths(bridge);
  const cache = new Map<string, Json>();
  const materials: GameMaterial[] = [];
  let done = 0;
  for (const p of paths) {
    done++;
    if (done % 200 === 0) progress?.(done, paths.length);
    // Quick refusals by path before reading: effects, characters, vehicles' own paints, decals.
    if (/^base\\(fx|characters|vehicles|weapons|gameplay\\gui)\\|^ep1\\(fx|characters|vehicles|weapons)\\|decal|\\parallax\\|terrain/i.test(p)) continue;
    try {
      const fit = await materialFit(bridge, p, undefined, cache);
      if (!fit.fits) continue;
      const color = fit.textures.find((t) => /_d(01)?\.xbm$|_albedo|_diff|basecolor/i.test(t));
      materials.push({ path: p, name: stemWords(p), base: fit.base, glow: fit.glow, glass: fit.glass, ...(color ? { color } : {}) });
    } catch {
      // An unreadable .mi is left out.
    }
  }
  const list: GameMaterialList = { version: ListVersion, key, made: new Date().toISOString(), read: paths.length, materials };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(listFile(dir), JSON.stringify(list));
  return list;
}

/** The game materials whose words match a query (every word, in the name or path); all with no query. */
export function searchGameMaterials(list: GameMaterialList, query: string, limit = 50): GameMaterial[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = list.materials.filter((m) => {
    const hay = `${m.name} ${m.path} ${m.glow ? "glow emissive light" : ""} ${m.glass ? "glass" : ""}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  return found.slice(0, limit);
}
