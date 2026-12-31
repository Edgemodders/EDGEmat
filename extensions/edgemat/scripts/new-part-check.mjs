// The new material check on a prop's parts (EDGEmat #37): a material made from a picture, put on a part of a
// prop EDGEfab made, whose own normal map is a file in the project and not in the game. 1. On the model's own
// texture. 2. A second material over the first. 3. Over a game surface. Each keeps the model's bumps. 4. A part
// whose normal map cannot be read stops before anything is written. 5. A name the project has for another
// picture's material gives the next free name. 6. Replacing a material two parts wear, at two repeats, makes both
// again, each with its own bumps. 7. A copy of the mesh with no record keeps its bumps through a second material. Run `npm run build` first. Steps:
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
  const foldsFile = core.onDisk(archive, parts[1].folds), foldsBytes = fs.readFileSync(foldsFile);
  fs.rmSync(foldsFile);
  const why = await core.makeMaterial(bridge, archive, { name: "check gone", image: plain }, [{ mesh, material: parts[1].name }]).then(() => "", (e) => String(e.message ?? e));
  console.log(`4. without its map: ${why || "no error"}`);
  check(!!why && !fs.existsSync(core.onDisk(archive, "edgemat\\materials\\check_gone")), "it stops before anything is written");
  fs.writeFileSync(foldsFile, foldsBytes);

  // 5. The same name with another picture.
  const named = (name, image) => `${core.materialNamed(archive, name, image)}, ${core.freeMaterialName(archive, name, image)}`;
  const names = [named("check plain", plain), named("check plain", stripes), named("not there", plain)];
  console.log(`5. the same picture: ${names[0]}; another picture: ${names[1]}; a new name: ${names[2]}`);
  check(names.join("|") === "same, check plain|other, check_plain_2|none, not there", "another picture's material is not replaced unasked");
  const long = "a very long name for a material that goes on and on";
  await core.makeMaterial(bridge, archive, { name: long, image: plain }, []);
  const next = core.freeMaterialName(archive, long, stripes);
  check(next.endsWith("_2") && next.length <= 40 && core.materialSlug(next) === next, `a long name keeps its number: ${next}`);

  // 6. Replace, with the same material on two parts.
  const put = (name, image, part, repeat, at = mesh) => core.makeMaterial(bridge, archive, { name, image, bumps: 1, repeat }, [{ mesh: at, material: part.name }]);
  const middle = async (gamePath) => {
    const i = await read(gamePath);
    return [...i.data.slice(4 * (128 * 256 + 128), 4 * (128 * 256 + 128) + 3)];
  };
  await put("check shared", stripes, parts[0], 4);
  await put("check shared", stripes, parts[1], 2);
  const before = await wears(parts[1].name), old = apart(await read(before.normal), parts[1].map);
  const r = await put("check shared", plain, parts[0], 4);
  const after = await wears(parts[1].name), off = apart(await read(after.normal), parts[1].map), color = await middle(after.baseColor);
  console.log(`6. replaced on ${parts[0].name}: ${parts[1].name} too, at its own repeat (${path.win32.basename(after.baseColor)}), its bumps ${old.toFixed(1)} from the model's before, ${off.toFixed(1)} after, its color ${color.join(" ")}`);
  check(r.applied.length === 1 && r.others.length === 1 && r.others[0].material === parts[1].name && !r.unread.length, "the other part that wears it is named");
  check(old > 2 && off < 2 && /_x2_d01\.xbm$/i.test(after.baseColor) && after.instances[0] === before.instances[0], "its bumps are made again over the model's own, its repeat kept");
  check(color.every((c, i) => Math.abs(c - [150, 90, 40][i]) < 8), "its color is the new picture's");
  const again = await put("check shared", plain, parts[0], 8);
  check(!again.others.length, "the same picture again changes only the part it is put on");

  // 7. A mesh EDGEfab did not make: its folds are the project's own texture, and it is not in the game.
  const other = "edgemat\\tests\\no_record.mesh";
  await core.backToModel(bridge, archive, mesh, parts[0].name);
  fs.mkdirSync(path.dirname(core.onDisk(archive, other)), { recursive: true });
  fs.copyFileSync(core.onDisk(archive, mesh), core.onDisk(archive, other));
  await put("check first", stripes, parts[0], 4, other);
  await put("check second", plain, parts[0], 4, other);
  const own = (await core.namedMaterials(bridge, core.onDisk(archive, other), [parts[0].name], archive))[0];
  const far = apart(await read(own.normal), parts[0].map);
  console.log(`7. a mesh with no record, the second material: ${path.win32.basename(own.normal)}, its bumps ${far.toFixed(1)} from the model's`);
  check(/check_second_x4_/i.test(own.normal) && far < 2, "its bumps are still its own");
} catch (e) {
  console.error(`FAIL: ${e.stack ?? e}`);
  failed = true;
} finally {
  bridge.stop();
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
