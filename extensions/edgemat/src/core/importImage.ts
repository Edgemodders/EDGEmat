// Pictures imported through REDbridge from a short folder of their own. WolvenKit's image reader cannot open a
// file whose whole path is 260 characters or longer (measured 2026-12-20: 259 works; it says the picture
// "contains invalid data or has an invalid color space"), and a Desk entry's or a project's source\raw folder
// with a deep game path passes that. Only the picture being read matters: the files REDbridge writes and Node
// copies may be longer.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";

/** The longest path WolvenKit's image reader opens. */
const MaxImagePath = 259;

/** Runs `work` in a new folder with a short path, and deletes the folder after. */
async function inShortFolder<T>(work: (raw: string, archive: string) => Promise<T>): Promise<T> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-"));
  try {
    const raw = path.join(root, "raw"), archive = path.join(root, "archive");
    for (const d of [raw, archive]) fs.mkdirSync(d);
    return await work(raw, archive);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** Makes a mask set (`target`, an .mlmask on disk) of these PNGs, one per layer from layer 0. Nothing else is left behind. */
export async function importMaskSet(bridge: BridgeClient, layers: Buffer[], target: string): Promise<void> {
  await inShortFolder(async (raw, archive) => {
    // Named _0, _1, ...: WolvenKit adds a white layer 0 of its own when the first file's name does not end in _0.
    const names = layers.map((_, i) => `mask_${i}.png`);
    names.forEach((n, i) => fs.writeFileSync(path.join(raw, n), layers[i]));
    const list = path.join(raw, "mask.masklist");
    fs.writeFileSync(list, names.join("\n"));
    await bridge.importFile(list, raw, archive, false);
    const made = path.join(archive, "mask.mlmask");
    if (!fs.existsSync(made)) throw new Error(`REDbridge did not make the mask set ${target}.`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(made, target);
  });
}

/** Imports a PNG under `raw` over the texture at its place under `archive` (`xbm`, there already), keeping its settings. */
export async function importTexture(bridge: BridgeClient, pngFile: string, raw: string, archive: string, xbm: string): Promise<boolean> {
  if (path.resolve(pngFile).length <= MaxImagePath) return (await bridge.importFile(pngFile, raw, archive, true)).ok;
  return inShortFolder(async (shortRaw, shortArchive) => {
    const png = path.join(shortRaw, "texture.png"), out = path.join(shortArchive, "texture.xbm");
    fs.copyFileSync(pngFile, png);
    fs.copyFileSync(xbm, out);
    const r = await bridge.importFile(png, shortRaw, shortArchive, true);
    if (r.ok) fs.copyFileSync(out, xbm);
    return r.ok;
  });
}
