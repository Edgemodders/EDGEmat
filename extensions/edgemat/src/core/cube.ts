// Previews for the game's Shadow Box, packed on their own with no project needed (design, "The Shadow Box as the
// game's own picture"; the owner's ask, 2026-12-23): the game draws the material itself. A surface is judged by
// itself, on a cube, so the light meets its sides at different angles (packCube: a copy of the game's 1 m editor
// cube; every side shows the whole texture square once). A mesh wears its materials with its own masks (packMesh);
// a setup goes on the cube only when no mesh is known. Unsaved edits show in both. Files of the project's or Desk
// entry's own come along. One preview for all, at paths of EDGEmat's own: each replaces
// the last, and the game's own files stay as they are.

import * as fs from "node:fs";
import * as path from "node:path";
import { applyMaterial } from "./apply";
import type { BridgeClient } from "./bridgeClient";
import { applyLayerEdit, patchFromWords, setupToJson, type LayerWords } from "./edit";
import { findTemplate, isOwnTemplate, jsonValue, type Library } from "./library";
import { AnyMask, layeredMaterialJson, oneLayer } from "./parts";
import { localMaterial, onDisk, readJson, writeJson } from "./project";
import type { Setup } from "./setup";

type Json = Record<string, any>;

const Cube = "engine\\meshes\\editor\\cube.mesh";
const Folder = "edgemat\\preview";
/** The lamp's brightness for its distance squared: a pale vest is not washed out and a dark red stays red (seen in the game, 2026-12-23). */
const Lit = 75;
/** The preview's archive, one name so the game's mod folder never holds more than one of them. */
export const CubeArchive = "edgemat_preview";

export interface CubeRequest {
  setup: Setup;
  /** The setup's mask set: a game path, or an .mlmask on disk. None: one that covers everything with layer 0. */
  mask?: string;
  /** The source\archive the setup comes from (a project's or a Desk entry's), for files of its own. */
  archive?: string;
}

export interface Preview {
  mesh: string;
  /** The mesh appearance to show; a cube has one alone. */
  appearance?: string;
  /** The packed archive's full path, for the Shadow Box's `files`. */
  archive: string;
  /** Shadow Box values: the object's key and place (standing on the middle of the floor), its size, and a lamp and view to start with. */
  key: string;
  at: { x: number; y: number; z: number };
  size: { height: number; width: number };
  light: { around: number; above: number; distance: number; brightness: number };
  look: { around: number; above: number; distance: number; height: number };
  notes: string[];
}

/**
 * One game surface as a setup of a single layer, for the cube: in the color and finish given (words or preset
 * names), else its own. It covers every side, one repeat a side times the surface's own tiling, which on the 1 m
 * cube is the size EDGEmat gives it on a part.
 */
export function surfaceSetup(lib: Library, words: LayerWords): Setup {
  const setup = oneLayer();
  return applyLayerEdit(setup, 0, patchFromWords(setup, 0, words, lib).patch, lib).setup;
}

/** Puts a setup on the cube and packs it, under the cache folder `dir`. */
export async function packCube(bridge: BridgeClient, dir: string, req: CubeRequest): Promise<Preview> {
  const notes: string[] = [];
  const root = path.join(dir, "cube");
  const archive = path.join(root, "source", "archive");
  fs.rmSync(archive, { recursive: true, force: true });
  const place = (gamePath: string) => {
    const f = onDisk(archive, gamePath);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    return f;
  };

  const mesh = `${Folder}\\cube.mesh`, setup = `${Folder}\\cube.mlsetup`, mi = `${Folder}\\cube.mi`;
  const own = (gamePath: string) => (req.archive ? onDisk(req.archive, gamePath) : undefined);
  // The files the setup names that its project has of its own: the game has no such file, or another version of it.
  // A surface made from a picture brings its textures too (newSurface.ts).
  const textures = req.setup.layers.flatMap((l) => (isOwnTemplate(l.material) ? Object.values(findTemplate(undefined, l.material)?.textures ?? {}) : []));
  for (const p of new Set([...req.setup.layers.flatMap((l) => [l.material, l.microblend]), ...textures])) {
    const file = p && own(p);
    if (file && fs.existsSync(file)) fs.copyFileSync(file, place(p));
  }
  let mask = req.mask ?? AnyMask;
  const maskFile = path.isAbsolute(mask) && fs.existsSync(mask) ? mask : own(mask);
  if (maskFile && fs.existsSync(maskFile)) {
    if (/\.mlmask$/i.test(maskFile)) {
      mask = `${Folder}\\cube.mlmask`;
      fs.copyFileSync(maskFile, place(mask));
    } else {
      notes.push(`Its masks (${path.basename(maskFile)}) are not an .mlmask yet, so the cube shows layer 0 alone.`);
      mask = AnyMask;
    }
  }

  await bridge.fromJson(place(setup), { json: JSON.stringify(setupToJson(req.setup)) });
  await bridge.fromJson(place(mi), { json: JSON.stringify(layeredMaterialJson(setup, mask)) });
  await bridge.extract(Cube, place(mesh));
  const { json } = await readJson(bridge, archive, mesh);
  await applyMaterial(bridge, archive, mesh, String(jsonValue(json.Data.RootChunk.materialEntries[0].name)), mi);

  // Three sides from a corner, a little above, the lamp off to one side: each side at its own angle to it.
  return {
    mesh, archive: await packPreview(bridge, root), key: "edgemat-cube", at: { x: 0, y: 0, z: 0.5 }, size: { height: 1, width: 1.4 },
    light: { around: 75, above: 50, distance: 4, brightness: Lit * 16 }, look: { around: 45, above: 25, distance: 2.7, height: 0.5 }, notes,
  };
}

async function packPreview(bridge: BridgeClient, root: string): Promise<string> {
  const out = path.join(root, "packed");
  fs.mkdirSync(out, { recursive: true });
  const packed = await bridge.pack(path.join(root, "source", "archive"), out, CubeArchive);
  if (!fs.existsSync(packed.archive)) throw new Error("EDGEmat: the preview could not be packed.");
  return packed.archive;
}

export interface MeshRequest {
  /** The mesh, a game path. */
  mesh: string;
  /** Its appearance; default the first that wears an edited setup, else the first. */
  look?: string;
  /** The source\archive folders it comes from (a Desk entry's, a project's), in order: their copies are used before the game's. */
  roots?: string[];
  /** Setups to show as edited, with the game paths the mesh's materials name each by: its own, and where a save put it. */
  edits?: { named: string[]; setup: Setup }[];
}

/** Every resource path in a file's JSON, as the objects that hold them, so they can be changed in place. */
function pathsIn(json: unknown, out: Json[] = []): Json[] {
  if (Array.isArray(json)) for (const x of json) pathsIn(x, out);
  else if (json && typeof json === "object") {
    const o = json as Json;
    if (o.$type === "ResourcePath" && o.$storage === "string" && typeof o.$value === "string" && o.$value) out.push(o);
    else for (const x of Object.values(o)) pathsIn(x, out);
  }
  return out;
}

/**
 * Packs a copy of a mesh in its materials, under the cache folder `dir`: every material that names an edited
 * setup takes it as edited, the rest stays as the mesh has it. `wears`: whether any material names one.
 */
export async function packMesh(bridge: BridgeClient, dir: string, req: MeshRequest): Promise<Preview & { wears: boolean }> {
  const root = path.join(dir, "cube");
  const archive = path.join(root, "source", "archive");
  fs.rmSync(archive, { recursive: true, force: true });
  const mesh = `${Folder}\\mesh.mesh`;
  const edits = req.edits ?? [];
  const setupAt = (i: number) => `${Folder}\\mesh_${i}.mlsetup`;
  /** The folder that has its own copy of a game path. */
  const rootOf = (p: string) => req.roots?.find((r) => fs.existsSync(onDisk(r, p)));

  // Each path a file names, as the preview names it, and whether the setup is reached through it. A file of the
  // project's own, and an .mi that leads to the setup, are copied to a path of the preview's; the game's others stay.
  const seen = new Map<string, Promise<{ path: string; setup: boolean }>>();
  let count = 0;
  const bring = (p: string) => {
    const key = p.toLowerCase();
    let r = seen.get(key);
    if (!r) seen.set(key, (r = copy(p)));
    return r;
  };
  const copy = async (p: string): Promise<{ path: string; setup: boolean }> => {
    const i = edits.findIndex((e) => e.named.some((n) => n.toLowerCase() === p.toLowerCase()));
    if (i >= 0) return { path: setupAt(i), setup: true };
    const own = rootOf(p);
    const isMi = /\.mi$/i.test(p);
    if (!own && !isMi) return { path: p, setup: false };
    const to = `${Folder}\\own\\${++count}_${path.win32.basename(p)}`;
    if (own && !/\.(mi|mlsetup|mltemplate)$/i.test(p)) {
      fs.mkdirSync(path.dirname(onDisk(archive, to)), { recursive: true });
      fs.copyFileSync(onDisk(own, p), onDisk(archive, to));
      return { path: to, setup: false };
    }
    let json: Json;
    try {
      ({ json } = await readJson(bridge, own, p));
    } catch {
      return { path: p, setup: false }; // an .mi kept inside the mesh, or one a mod has
    }
    const leads = await point(json);
    if (!own && !leads) return { path: p, setup: false };
    await writeJson(bridge, archive, to, json);
    return { path: to, setup: leads };
  };
  /** Points every path in `json` at the preview's copy; true when one of them leads to the setup. */
  const point = async (json: unknown): Promise<boolean> => {
    let leads = false;
    for (const o of pathsIn(json)) {
      const r = await bring(o.$value);
      o.$value = r.path;
      leads ||= r.setup;
    }
    return leads;
  };

  const { json } = await readJson(bridge, rootOf(req.mesh), req.mesh);
  const chunk = json.Data.RootChunk;
  // An .mi kept inside the mesh is named by a path no file has: its own paths are what counts.
  for (const f of json.Data.EmbeddedFiles ?? []) {
    const p = jsonValue(f.FileName);
    if (typeof p === "string") seen.set(p.toLowerCase(), Promise.resolve({ path: p, setup: await point(f.Content) }));
  }
  const wearing = new Set<string>();
  for (const e of chunk.materialEntries ?? []) {
    const local = Number(e.isLocalInstance) === 1;
    const of = local ? localMaterial(chunk, e.index) : (chunk.externalMaterials?.[e.index] ?? chunk.preloadExternalMaterials?.[e.index]);
    if (await point(of)) wearing.add(String(jsonValue(e.name)).toLowerCase());
  }
  await point(json.Data);

  const looks: { name: string; wears: boolean }[] = (chunk.appearances ?? []).map((a: Json) => ({
    name: String(jsonValue((a.Data ?? a).name)),
    wears: ((a.Data ?? a).chunkMaterials ?? []).some((m: Json) => wearing.has(String(jsonValue(m)).toLowerCase())),
  }));
  const appearance = (looks.find((l) => l.name === req.look) ?? looks.find((l) => l.wears) ?? looks[0])?.name;

  for (const [i, e] of edits.entries()) {
    const mine = JSON.parse(JSON.stringify(setupToJson(e.setup))) as Json;
    await point(mine);
    await writeJson(bridge, archive, setupAt(i), mine);
  }
  await writeJson(bridge, archive, mesh, json);

  const { Min: a, Max: b } = chunk.boundingBox;
  const size = { height: b.Z - a.Z, width: Math.hypot(b.X - a.X, b.Y - a.Y) };
  const big = Math.max(size.height, size.width, 0.2);
  // The cube's lamp and view, scaled to the mesh, the lamp never so near that one end is far brighter than the other.
  const far = Math.max(3, (big / 1.4) * 4);
  return {
    mesh, appearance, archive: await packPreview(bridge, root), key: `edgemat-${path.win32.basename(req.mesh, ".mesh")}`,
    at: { x: -(a.X + b.X) / 2, y: -(a.Y + b.Y) / 2, z: -a.Z }, size,
    light: { around: 75, above: 50, distance: far, brightness: Math.round(Lit * far ** 2) },
    look: { around: 45, above: 15, distance: big * 1.9, height: size.height / 2 }, notes: [], wears: wearing.size > 0,
  };
}
