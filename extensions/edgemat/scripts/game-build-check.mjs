// Match a picture in the game (design, "Match a picture", T2's last check): the picture and the material
// built from it, side by side in the Shadow Box under one lamp. Two copies of the game dumpster:
//   A  its body wearing the picture itself as a plain texture (metal_base): what the picture shows
//   B  its body wearing the layered material buildFromPicture made from that picture (game surfaces in layers)
// The picture is the dumpster's own body material baked as View in 3D draws it (in the mesh's UV space, as a
// Tripo texture is), so A looks like the game's dumpster as EDGEmat draws it. Writes a WolvenKit project and
// packs it. Run `npm run build` first. Steps: docs/testing.md, "Match a picture in the game".
//
//   node scripts/game-build-check.mjs --project <folder> [--words <w>] [--region "2=rust"]

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const argOf = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const projectArg = argOf("--project") ? path.resolve(argOf("--project")) : undefined;
if (!projectArg) {
  console.error("Usage: node scripts/game-build-check.mjs --project <folder> [--words <w>]");
  process.exit(1);
}
const words = argOf("--words") ?? "metal painted";
// Words for single regions: --region "2=rust,4=steel".
const regionWords = (argOf("--region") ?? "").split(",").filter(Boolean).map((s) => ({ region: Number(s.split("=")[0]), words: s.split("=")[1] }));

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${game ? "REDbridge.exe not found" : "no game folder found"}`);
  process.exit(1);
}
const dir = core.defaultCacheDir();
const lib = core.loadLibrary(dir);
if (!lib) {
  console.error("FAIL: no library in the cache: run npm run smoke first");
  process.exit(1);
}
core.loadSurfaceMeans(dir);
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const nameOf = (v) => (v && typeof v === "object" ? v.$value : v);

const dumpster = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";
const Folder = "edgemat\\tests\\gamebuild";
const meshes = { A: `${Folder}\\dumpster_picture.mesh`, B: `${Folder}\\dumpster_built.mesh` };

try {
  const name = path.basename(projectArg);
  const archive = path.join(projectArg, "source", "archive");
  for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(projectArg, "source", d), { recursive: true });
  const proj = path.join(projectArg, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);

  // 1. The picture: the body's own material baked.
  for (const m of Object.values(meshes)) {
    fs.mkdirSync(path.dirname(core.onDisk(archive, m)), { recursive: true });
    await bridge.extract(dumpster, core.onDisk(archive, m));
  }
  const meshJson = JSON.parse((await bridge.fileToJson(core.onDisk(archive, meshes.A))).json).Data.RootChunk;
  const body = meshJson.materialEntries.map((e) => nameOf(e.name)).find((n) => /masksset/i.test(n));
  const looks = await core.meshMaterials(bridge, dumpster);
  const use = looks.flatMap((l) => l.materials).find((m) => m.name === body && m.setup);
  await core.loadSurfaceTextures(bridge, lib, dir, (await core.readSetup(bridge, { gamePath: use.setup })).layers.map((l) => l.material));
  const picture = core.bakeColor(await core.openSetup(bridge, lib, dir, { gamePath: use.setup }, use.mask), lib, dir);
  check(!!picture, `1. the picture: ${use.setup} baked, ${picture}`);

  // 2. A: the picture as a plain texture on the body.
  const tex = `${Folder}\\dumpster_picture_d.xbm`, mi = `${Folder}\\dumpster_picture.mi`;
  await core.writeTexture(bridge, archive, tex, fs.readFileSync(picture), "color");
  await core.writeTexturedMaterial(bridge, archive, mi, { baseColor: tex, metalness: 0 });
  await core.applyMaterial(bridge, archive, meshes.A, body, mi);
  check(true, `2. A: ${meshes.A}, its body on ${mi}`);

  // 3. B: built from the picture.
  const r = await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, words, regionWords, mesh: meshes.B, part: body, onPart: true, tries: 3 }, `${Folder}\\materials`, () => undefined);
  for (const l of r.layerList) console.log(`     layer ${l.index}: region ${l.region} (${Math.round(l.share * 100)}%), ${path.win32.basename(l.surface, ".mltemplate")} ${l.color ?? ""}${l.newColor ? " (new color)" : ""}`);
  check(!!r.setup, `3. B: ${meshes.B}, built with "${words}": ${r.difference?.overall} from the picture (${r.difference?.regions.map((x) => x.distance).join(", ")}); compare ${r.compare}`);

  // 4. Packed.
  const packed = path.join(projectArg, "packed", "archive", "pc", "mod");
  fs.mkdirSync(packed, { recursive: true });
  const p = await bridge.pack(archive, packed, name);
  check(fs.existsSync(p.archive), `4. packed ${p.files} files into ${p.archive}`);
  fs.writeFileSync(path.join(projectArg, "game-build-check.json"), JSON.stringify({ picture, words, meshes, layers: r.layerList, difference: r.difference, archive: p.archive }, null, 2));
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
