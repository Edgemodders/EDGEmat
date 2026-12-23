// The cube check (View in Shadow Box on a setup editor's tab): a setup on the preview cube, packed. 1. A game setup
// with its game mask set, a layer changed and not saved: the packed files hold the changed setup, the material
// names the game's masks. 2. A setup from a project with a mask set and a surface of its own: both come along.
// 3. A setup with no mask set still packs. 4. One surface in a color, as a surface's page shows it.
// 5. A setup with an unsaved blue on its own mesh. 6. The same from a project, with a mask set, an .mi and a surface of its
// own, all at the preview's own paths. 7. A mesh with no edit, and one a given edit is not on. Run `npm run build` first. Steps: docs/testing.md, "Cube check".
//
//   node scripts/cube-check.mjs

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

const core = createRequire(import.meta.url)("../dist/core.js");
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true), choice = core.resolveBridge(settings);
const cache = core.defaultCacheDir(), lib = core.loadLibrary(cache);
if (!game || !choice || !lib) {
  console.error("FAIL: needs the game, REDbridge and the library (npm run smoke)");
  process.exit(1);
}
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-cube-"));
const archive = path.join(dir, "cube", "source", "archive");
const at = (p) => core.onDisk(archive, p);
const T = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\";
const refs = async () => JSON.stringify(JSON.parse((await bridge.fileToJson(at("edgemat\\preview\\cube.mi"))).json).Data.RootChunk.values);
try {
  const setup = await core.readSetup(bridge, { gamePath: `${T}ml_medium_dumpsters.mlsetup` });
  const t0 = Date.now();
  const edited = core.applyLayerEdit(setup, 0, core.patchFromWords(setup, 0, { color: "blue" }, lib).patch, lib).setup;
  const a = await core.packCube(bridge, dir, { setup: edited, mask: `${T}ml_medium_dumpsters_masksset_all.mlmask` });
  const back = await core.readSetup(bridge, { file: at("edgemat\\preview\\cube.mlsetup") });
  check(fs.existsSync(a.archive) && fs.existsSync(at(a.mesh)) && back.layers.length === setup.layers.length && back.layers[0].colorScale === edited.layers[0].colorScale && back.layers[0].colorScale !== setup.layers[0].colorScale && (await refs()).includes("ml_medium_dumpsters_masksset_all") && !fs.existsSync(at("edgemat\\preview\\cube.mlmask")),
    `1. a game setup with an unsaved blue: ${back.layers.length} layers, layer 0 ${back.layers[0].colorScale}, the game's masks, packed in ${Date.now() - t0} ms`);

  const own = path.join(dir, "project", "source", "archive"), mask = "mine\\my_masks.mlmask";
  fs.mkdirSync(path.dirname(core.onDisk(own, mask)), { recursive: true });
  await bridge.extract(`${T}ml_medium_dumpsters_masksset_all.mlmask`, core.onDisk(own, mask));
  const made = await core.addSurfaceColor(bridge, lib, cache, own, setup.layers[0].material, "beige");
  const mine = structuredClone(setup);
  mine.layers[0].material = made.surface;
  mine.layers[0].colorScale = made.name;
  const b = await core.packCube(bridge, dir, { setup: mine, mask: core.onDisk(own, mask), archive: own });
  const byPath = (await core.packCube(bridge, dir, { setup: mine, mask, archive: own })).archive;
  check(b.archive === byPath && fs.existsSync(at(made.surface)) && fs.existsSync(at("edgemat\\preview\\cube.mlmask")) && (await refs()).includes("preview\\\\cube.mlmask"),
    `2. a project's own masks and its beige surface come along (${made.surface.split("\\").pop()})`);

  const c = await core.packCube(bridge, dir, { setup: { ...setup, layers: setup.layers.slice(0, 1) } });
  check(fs.existsSync(c.archive) && !fs.existsSync(at(made.surface)), "3. one layer and no masks: packed, nothing left of the last preview");

  const s = core.surfaceSetup(lib, { surface: setup.layers[0].material, color: "dark red" });
  const d = await core.packCube(bridge, dir, { setup: s });
  const one = await core.readSetup(bridge, { file: at("edgemat\\preview\\cube.mlsetup") });
  const plain = core.describeSurface(core.findTemplate(lib, one.layers[0].material)).colors.find((q) => q.name === one.layers[0].colorScale)?.plain;
  check(fs.existsSync(d.archive) && one.layers.length === 1 && one.layers[0].material === setup.layers[0].material && /red/.test(plain ?? "") && one.layers[0].matTile === 1,
    `4. one surface alone: ${one.layers[0].material.split("\\").pop()} in ${plain}, one repeat a side`);

  const M = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\";
  const [use] = await core.meshesUsing(bridge, `${T}ml_medium_dumpsters.mlsetup`);
  if (!use) throw new Error(`no mesh in ${M} uses the setup`);
  const named = [`${T}ml_medium_dumpsters.mlsetup`];
  const m = await core.packMesh(bridge, dir, { edits: [{ setup: edited, named }], mesh: use.mesh });
  const wears = async (r, root) => {
    const look = (await core.meshMaterials(bridge, r.mesh, r.appearance, root))[0];
    return look.materials.find((x) => x.setup === "edgemat\\preview\\mesh_0.mlsetup");
  };
  const on = await wears(m, archive);
  const onSetup = await core.readSetup(bridge, { file: at("edgemat\\preview\\mesh_0.mlsetup") });
  check(fs.existsSync(m.archive) && !!on && onSetup.layers[0].colorScale === edited.layers[0].colorScale && m.size.height > 0.3,
    `5. on its own mesh: ${path.win32.basename(use.mesh)}, ${m.appearance}, ${on?.name}, masks ${path.win32.basename(on?.mask ?? "none")}, ${m.size.height.toFixed(2)} m high`);

  // The project's own: the mesh with an .mi of its own on that material, naming the setup and the project's masks.
  await bridge.extract(use.mesh, core.onDisk(own, (fs.mkdirSync(path.dirname(core.onDisk(own, use.mesh)), { recursive: true }), use.mesh)));
  await bridge.fromJson(core.onDisk(own, "mine\\mine.mi"), { json: JSON.stringify(core.layeredMaterialJson("mine\\mine.mlsetup", mask)) });
  await core.applyMaterial(bridge, own, use.mesh, use.materials[0], "mine\\mine.mi");
  const p = await core.packMesh(bridge, dir, { edits: [{ setup: mine, named: ["mine\\mine.mlsetup"] }], mesh: use.mesh, roots: [own] });
  const pm = p && (await wears(p, archive));
  const ps = await core.readSetup(bridge, { file: at("edgemat\\preview\\mesh_0.mlsetup") });
  const outside = fs.readdirSync(archive, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !path.join(f.parentPath ?? f.path, f.name).includes("preview"));
  check(!!pm && /preview\\own\\.*my_masks\.mlmask$/.test(pm.mask ?? "") && fs.existsSync(at(pm.mask)) && /preview\\own\\/.test(ps.layers[0].material) && fs.existsSync(at(ps.layers[0].material)) && !outside.length,
    `6. a project's mesh with its own .mi, masks and surface: ${pm?.mask}, ${ps.layers[0].material}; nothing at the game's paths`);

  const bare = await core.packMesh(bridge, dir, { mesh: use.mesh });
  const other = await core.packMesh(bridge, dir, { edits: [{ setup, named: ["mine\\other.mlsetup"] }], mesh: use.mesh });
  const had = (await core.meshMaterials(bridge, bare.mesh, bare.appearance, archive))[0].materials.map((x) => x.setup ?? x.name).join();
  const has = (await core.meshMaterials(bridge, use.mesh, bare.appearance))[0].materials.map((x) => x.setup ?? x.name).join();
  check(!bare.wears && !other.wears && m.wears && had === has, `7. the mesh as it is (${bare.appearance}: the game's own materials); an edit no material names is said`);
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
