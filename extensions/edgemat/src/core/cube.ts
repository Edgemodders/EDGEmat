// A layered setup on a plain cube, packed on its own, for the game's Shadow Box (design, "The Shadow Box as the
// game's own picture"; the owner's ask, 2026-12-23: a cube, so the light meets its sides at different angles): the
// game draws the material itself, with no project needed. The cube is a copy of the game's 1 m editor cube at a
// path of EDGEmat's own. The setup goes on it as given (unsaved edits too), with its mask set; every side shows
// the setup's whole texture square once. A file the setup names from its project or Desk entry (its mask set, a
// surface with a new color) is copied along. One preview for all: each replaces the last.

import * as fs from "node:fs";
import * as path from "node:path";
import { applyMaterial } from "./apply";
import type { BridgeClient } from "./bridgeClient";
import { setupToJson } from "./edit";
import { jsonValue } from "./library";
import { AnyMask, layeredMaterialJson } from "./parts";
import { onDisk, readJson } from "./project";
import type { Setup } from "./setup";

const Cube = "engine\\meshes\\editor\\cube.mesh";
const Folder = "edgemat\\preview";
/** The preview's archive, one name so the game's mod folder never holds more than one of them. */
export const CubeArchive = "edgemat_preview";

export interface CubeRequest {
  setup: Setup;
  /** The setup's mask set: a game path, or an .mlmask on disk. None: one that covers everything with layer 0. */
  mask?: string;
  /** The source\archive the setup comes from (a project's or a Desk entry's), for files of its own. */
  archive?: string;
}

export interface CubeResult {
  mesh: string;
  /** The packed archive's full path, for the Shadow Box's `files`. */
  archive: string;
  notes: string[];
}

/** Puts a setup on the cube and packs it, under the cache folder `dir`. */
export async function packCube(bridge: BridgeClient, dir: string, req: CubeRequest): Promise<CubeResult> {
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
  for (const p of new Set(req.setup.layers.flatMap((l) => [l.material, l.microblend]))) {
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

  const out = path.join(root, "packed");
  fs.mkdirSync(out, { recursive: true });
  const packed = await bridge.pack(archive, out, CubeArchive);
  if (!fs.existsSync(packed.archive)) throw new Error("EDGEmat: the preview could not be packed.");
  return { mesh, archive: packed.archive, notes };
}
