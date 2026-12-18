// The new color check (design, "New colors"): a color no surface has, as one more row in a copy of the
// surface, written into a scratch project. 1. presetFor: the preset that shows a color, over a surface's mean;
// a color too bright for a dark surface is not reached. 2. addSurfaceColor: the dumpster's painted iron
// (iron_cast_painted_01_300, no beige of its own) copied to its edgemat folder with beige added, one row
// more than the game's; asked again, nothing is written. 3. The dumpster's setup with layer 0 (its green
// paint) on the copy and the new color, saved with the mesh pointed at it: opened again, the color is known
// (no "draws it white" warning) and layer 0's finish and bumps are kept. 4. View in 3D's bake of it: where
// layer 0 shows alone, the color is near the beige asked for. 5. mergeOwnSurface: a second copy with another
// color merged into the first keeps both colors. Run `npm run build` first. Steps: docs/testing.md,
// "New color check".
//
//   node scripts/new-color-check.mjs [--keep]   (--keep leaves the scratch project, printed at the end)

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const keep = process.argv.includes("--keep");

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
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const r3 = (v) => Math.round(v * 1000) / 1000;
const rowsOf = async (file) => JSON.parse((await bridge.fileToJson(file)).json).Data.RootChunk.overrides.colorScale;

const surface = "base\\surfaces\\materials\\metal\\iron_cast_painted\\iron_cast_painted_01_300.mltemplate";
const dumpster = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";
const setupPath = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\ml_medium_dumpsters.mlsetup";
const maskPath = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\ml_medium_dumpsters_masksset_all.mlmask";
const beige = core.parseColor("beige");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-newcolor-"));
const archive = path.join(scratch, "source", "archive");
fs.mkdirSync(archive, { recursive: true });

try {
  // 1. The math.
  const grey = core.presetFor([0.5, 0.5, 0.5]);
  const dark = core.presetFor([1, 1, 1], [0.05, 0.05, 0.05]);
  check(Math.abs(grey.preset[0] - 0.214) < 0.002 && grey.reached && !dark.reached && dark.preset[0] === 2, `1 presetFor: mid grey on a mid surface ${grey.preset.map(r3).join(" ")}; white on a very dark one ${dark.reached ? "reached" : "not reached, clamped to 2"}`);

  // 2. The copy.
  const game = (await core.templatesFrom(bridge, [surface])).templates[0];
  const near = core.nearestColors(core.describeSurface(game), beige, 1)[0];
  const made = await core.addSurfaceColor(bridge, lib, dir, archive, surface, "beige");
  const rows = await rowsOf(made.file);
  const again = await core.addSurfaceColor(bridge, lib, dir, archive, surface, "beige");
  const rows2 = await rowsOf(made.file);
  const row = rows.find((x) => x.n.$value === made.name);
  check(
    made.surface.endsWith("iron_cast_painted\\edgemat\\iron_cast_painted_01_300.mltemplate") && rows.length === game.colors.length + 1 && !!row && again.existed && rows2.length === rows.length,
    `2 the copy: ${made.surface}, ${rows.length} colors (the game's ${game.colors.length}, nearest to beige ${near.plain} at ${near.distance}); ${made.name} = ${made.preset.map(r3).join(" ")}${made.reached ? "" : " (not reached)"}; again: ${again.existed ? "already there, nothing written" : "written twice!"}`,
  );

  // 3. A setup on it.
  const o = await core.openSetup(bridge, lib, dir, { gamePath: setupPath }, maskPath);
  const before = o.setup.layers[0];
  const edit = core.applyLayerEdit(o.setup, 0, { material: made.surface, colorScale: made.name }, lib);
  const target = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\ml_medium_dumpsters_newcolor.mlsetup";
  const saved = await core.saveToProject(bridge, { setup: edit.setup, archive, target, from: setupPath, meshes: [dumpster], suffix: "newcolor" });
  const reopened = await core.openSetup(bridge, lib, dir, { file: path.join(archive, target), gamePath: target }, maskPath);
  const l0 = reopened.info.layers[0], raw0 = reopened.setup.layers[0];
  const kept = ["roughLevelsOut", "roughLevelsIn", "metalLevelsOut", "metalLevelsIn", "normalStrength"].every((k) => raw0[k] === before[k]);
  check(
    l0.color?.name === made.name && !l0.warnings.length && kept && saved.meshes.length === 1,
    `3 the setup on the copy: layer 0's color ${l0.color?.name} (${l0.color?.plain}), ${l0.warnings.length ? `warnings: ${l0.warnings.join("; ")}` : "no warnings"}; finish and bumps ${kept ? "kept" : "changed!"}; meshes pointed ${saved.meshes.length}`,
  );

  // 4. The bake, where layer 0 shows alone.
  const out = await core.renderMaterials(bridge, lib, dir, { mesh: path.join(archive, dumpster), materials: ["ml_medium_dumpsters_masksset_all"] }, () => {});
  const baked = out.ml_medium_dumpsters_masksset_all?.baseColor && PNG.sync.read(Buffer.from(out.ml_medium_dumpsters_masksset_all.baseColor));
  const masks = reopened.masks.files.map((f) => PNG.sync.read(fs.readFileSync(f)));
  const sum = [0, 0, 0];
  let n = 0;
  if (baked) {
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4;
      if (masks[0].data[i] < 250 || masks.slice(1).some((m) => m.data[i] > 0)) continue;
      const bx = Math.floor((x * baked.width) / 512), by = Math.floor((y * baked.height) / 512), j = (by * baked.width + bx) * 4;
      for (let k = 0; k < 3; k++) sum[k] += baked.data[j + k] / 255;
      n++;
    }
  }
  const mean = sum.map((v) => v / Math.max(1, n));
  const apart = core.colorDistance(mean, beige);
  check(!!baked && n > 1000 && apart < 0.08, `4 baked where layer 0 shows alone (${n} mask pixels): mean #${mean.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")} against beige ${made.hex}, ${r3(apart)} apart (under 0.08)`);

  // 5. Two copies merged.
  const other = path.join(scratch, "other", "source", "archive");
  fs.mkdirSync(other, { recursive: true });
  const tanned = await core.addSurfaceColor(bridge, lib, dir, other, surface, "tan");
  const changed = await core.mergeOwnSurface(bridge, tanned.file, made.file);
  const merged = (await rowsOf(made.file)).map((x) => x.n.$value);
  check(changed && merged.includes(made.name) && merged.includes(tanned.name) && merged.length === rows.length + 1, `5 merged: ${merged.length} colors, ${made.name} and ${tanned.name} both there`);
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
if (keep) console.log(`scratch project: ${scratch}`);
else fs.rmSync(scratch, { recursive: true, force: true });
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
