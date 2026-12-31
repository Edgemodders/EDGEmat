// The new material check on a prop's parts (EDGEmat #37): a material made from a picture, put on a part of a
// prop EDGEfab made, whose own normal map is a file in the project and not in the game. 1. On the model's own
// texture. 2. A second material over the first. 3. Over a game surface. Each keeps the model's bumps. 4. A part
// whose normal map cannot be read stops before anything is written. 5. A name the project has for another
// picture's material gives the next free name. Run `npm run build` first. Steps:
// docs/testing.md, "New material on a prop's part".
//
//   node scripts/new-part-check.mjs <project folder> [--mesh <game path>]
//
// The project is only read: the prop's folder and its record are copied to a temporary folder first.

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

const args = process.argv.slice(2);
const projDir = args[0] && !args[0].startsWith("--") ? path.resolve(args[0]) : undefined;
if (!projDir) {
  console.error("Usage: node scripts/new-part-check.mjs <project folder> [--mesh <game path>]");
  process.exit(1);
}
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
const lib = core.loadLibrary(core.defaultCacheDir());
if (!game || !choice || !lib) {
  console.error(`FAIL: ${!game ? "no game folder found" : !choice ? "REDbridge.exe not found" : "no Game Materials library: run the smoke test or open EDGEmat once"}`);
  process.exit(1);
}
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};

const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-new-part-"));
try {
  // The prop: the mesh named, else the first with an EDGEfab record.
  const from = path.join(projDir, "source", "archive");
  const at = args.indexOf("--mesh");
  let mesh = at >= 0 ? args[at + 1] : undefined;
  if (!mesh) {
    const meshes = fs.readdirSync(from, { recursive: true }).map(String).filter((f) => /\.mesh$/i.test(f));
    mesh = meshes.map((f) => f.replace(/\//g, "\\")).find((f) => core.propRecord(from, f));
  }
  const found = mesh && core.propRecord(from, mesh);
  if (!found) throw new Error("No mesh with an EDGEfab record in the project");
  const archive = path.join(work, "source", "archive"), raw = path.join(work, "source", "raw");
  const folder = path.win32.dirname(mesh);
  fs.cpSync(core.onDisk(from, folder), core.onDisk(archive, folder), { recursive: true });
  const record = path.join(raw, path.relative(path.join(projDir, "source", "raw"), found.file));
  fs.mkdirSync(path.dirname(record), { recursive: true });
  fs.copyFileSync(found.file, record);

  // The parts whose model material has a normal map in the project.
  const read = async (gamePath) => {
    const png = path.join(work, "read.png");
    await bridge.fileToPng(core.onDisk(archive, gamePath), png);
    return core.resize(core.readPng(fs.readFileSync(png)), 256, 256, false);
  };
  // Only where the model's map holds a real normal: the empty space round its UV islands is longer than 1, and
  // the blend shortens that, which nothing draws.
  const apart = (a, model) => {
    let sum = 0, n = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      if (Math.hypot(model.data[i] / 127.5 - 1, model.data[i + 1] / 127.5 - 1) > 1) continue;
      sum += Math.abs(a.data[i] - model.data[i]) + Math.abs(a.data[i + 1] - model.data[i + 1]);
      n += 2;
    }
    return sum / Math.max(1, n);
  };
  const wears = async (part) => (await core.namedMaterials(bridge, core.onDisk(archive, mesh), [part], archive))[0];
  const parts = [];
  for (const m of found.materials) {
    await core.backToModel(bridge, archive, mesh, m.name);
    const { normal } = await wears(m.name);
    if (normal && fs.existsSync(core.onDisk(archive, normal))) parts.push({ name: m.name, folds: normal, map: await read(normal) });
  }
  console.log(`${path.win32.basename(mesh)}: ${parts.length} of ${found.materials.length} parts have a normal map of their own in the project`);
  if (parts.length < 2) throw new Error("This check needs two such parts");
  const inGame = await bridge.toPng(parts[0].folds, path.join(work, "game.png")).then(() => true, () => false);
  check(!inGame, `${path.win32.basename(parts[0].folds)} is not in the game's archives`);

  // Pictures: one color all over (its bumps are flat, so the part's map comes out as the model's), and stripes.
  const picture = (at) => {
    const img = { width: 256, height: 256, data: new Uint8Array(256 * 256 * 4).fill(255) };
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) img.data.set(at(x, y), (y * 256 + x) * 4);
    return core.writePng(img);
  };
  const plain = picture(() => [150, 90, 40, 255]);
  const stripes = picture((x) => (x % 32 < 16 ? [200, 200, 200, 255] : [60, 60, 60, 255]));

  const make = async (step, part, name, image, same) => {
    const r = await core.makeMaterial(bridge, archive, { name, image, bumps: 1 }, [{ mesh, material: part.name }]);
    const now = await wears(part.name);
    const off = apart(await read(now.normal), part.map), flat = apart({ data: new Uint8Array(256 * 256 * 4).fill(128) }, part.map);
    console.log(`${step} ${part.name}: ${path.win32.basename(r.applied[0].mi)}, its bumps ${off.toFixed(1)} of 255 from the model's (a flat map: ${flat.toFixed(1)})`);
    check(now.normal.toLowerCase().startsWith("edgemat\\materials\\") && now.instances?.[0]?.toLowerCase() === r.applied[0].mi.toLowerCase(), "the part wears the new material");
    check(same ? off < 2 && off < flat / 3 : off > 2, same ? "its bumps are the model's" : "the picture's bumps are over the model's");
    check(r.raw.every((f) => fs.existsSync(f)), "the picture and the record are in source\\raw");
  };
  await make("1.", parts[0], "check plain", plain, true);
  await make("2. again,", parts[0], "check stripes", stripes, false);
  await make("2. and again,", parts[0], "check plain two", plain, true);
  await core.useSurface(bridge, lib, archive, mesh, parts[1].name, { surface: "concrete", color: "grey" });
  await make("3. over a game surface,", parts[1], "check plain three", plain, true);

  // 4. A map that is nowhere.
  await core.backToModel(bridge, archive, mesh, parts[1].name);
  fs.rmSync(core.onDisk(archive, parts[1].folds));
  const why = await core.makeMaterial(bridge, archive, { name: "check gone", image: plain }, [{ mesh, material: parts[1].name }]).then(() => "", (e) => String(e.message ?? e));
  console.log(`4. without its map: ${why || "no error"}`);
  check(!!why && !fs.existsSync(core.onDisk(archive, "edgemat\\materials\\check_gone")), "it stops before anything is written");

  // 5. The same name with another picture.
  const named = (name, image) => `${core.materialNamed(archive, name, image)}, ${core.freeMaterialName(archive, name, image)}`;
  const names = [named("check plain", plain), named("check plain", stripes), named("not there", plain)];
  console.log(`5. the same picture: ${names[0]}; another picture: ${names[1]}; a new name: ${names[2]}`);
  check(names.join("|") === "same, check plain|other, check_plain_2|none, not there", "another picture's material is not replaced unasked");
  const long = "a very long name for a material that goes on and on";
  await core.makeMaterial(bridge, archive, { name: long, image: plain }, []);
  const next = core.freeMaterialName(archive, long, stripes);
  check(next.endsWith("_2") && next.length <= 40 && core.materialSlug(next) === next, `a long name keeps its number: ${next}`);
} catch (e) {
  console.error(`FAIL: ${e.stack ?? e}`);
  failed = true;
} finally {
  bridge.stop();
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
