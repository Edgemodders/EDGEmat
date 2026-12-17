// The cover check (EDGEmat #28): how a microblend cuts a layer's mask. 1. microblendCover on its own: a layer
// painted whole is solid even where the microblend is black, one not painted never shows, and the two cases
// measured in the game on 2026-10-26 hold (the slim-fits' piping solid, their denim layer hidden). 2. The
// Type-66 Avenger's body (avenger__ext01_03): its dark fender, painted whole on layer 9 under a microblend with
// black specks, is even in the color map. 3. The slim-fits' leather look: the share each layer has.
// Run `npm run build` first. Steps: docs/testing.md, "Cover check".
//
//   node scripts/cover-check.mjs [--save <folder>]   (--save writes the fender's color map)

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const args = process.argv.slice(2);
const save = args.includes("--save") ? path.resolve(args[args.indexOf("--save") + 1]) : undefined;

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${game ? "REDbridge.exe not found" : "no game folder found"}`);
  process.exit(1);
}
const dir = core.defaultCacheDir();
const lib = core.loadLibrary(dir);
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
try {
  // 1. The rule.
  const c = core.microblendCover;
  check(c(1, 0) === 1 && c(1, 1) === 1 && c(0, 1) === 0 && c(0, 0) === 0 && Math.abs(c(0.5, 0.5) - 0.5) < 1e-9, `step 1: whole ${c(1, 0)} and ${c(1, 1)}, not painted ${c(0, 1)} and ${c(0, 0)}, half and half ${c(0.5, 0.5)}`);
  check(c(0.65, 0.41) === 1 && c(0.55, 0) === 0, `step 1: the slim-fits' piping (0.65, 0.41) ${c(0.65, 0.41)}, their denim layer (0.55, 0) ${c(0.55, 0)}`);

  // 2. The Avenger's fender: where layer 9 is painted whole and nothing is painted over it, one even dark color.
  const car = "base\\vehicles\\sport\\v_sport2_quadra_type66\\entities\\meshes\\v_sport2_quadra_type66_vtech__ext01_body_01.mesh";
  const use = (await core.meshMaterials(bridge, car, "avenger_03"))[0].materials.find((m) => m.name === "avenger__ext01_03");
  const out = (await core.renderMaterials(bridge, lib, dir, { mesh: car, appearance: "avenger_03", materials: [use.name] }, () => {}))[use.name];
  if (save) fs.writeFileSync(path.join(save, "fender_baseColor.png"), out.baseColor);
  const color = core.readPng(Buffer.from(out.baseColor));
  const opened = await core.openSetup(bridge, lib, dir, { gamePath: use.setup }, use.mask);
  const masks = opened.masks.files.map((f) => core.readPng(fs.readFileSync(f)));
  const shown = opened.setup.layers.map((l, i) => i > 9 && l.opacity > 0 && i < masks.length);
  let n = 0, pale = 0;
  const sum = [0, 0, 0];
  for (let y = 0; y < color.height / 2; y++) for (let x = 0; x < color.width / 2; x++) {
    // A pixel and its neighbours in the mask, so an edge does not count.
    const at = (m) => {
      const px = Math.floor((x * m.width) / color.width), py = Math.floor((y * m.height) / color.height);
      return [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => m.data[(Math.min(m.height - 1, Math.max(0, py + dy)) * m.width + Math.min(m.width - 1, Math.max(0, px + dx))) * 4]);
    };
    if (at(masks[9]).some((v) => v < 255) || shown.some((s, i) => s && at(masks[i]).some((v) => v > 0))) continue;
    const i = (y * color.width + x) * 4;
    n++;
    for (let k = 0; k < 3; k++) sum[k] += color.data[i + k];
    if (color.data[i + 1] > 90) pale++;
  }
  const mean = sum.map((v) => Math.round(v / n));
  check(n > 5000 && pale / n < 0.002, `step 2: the Avenger's dark fender: ${n} pixels, mean ${mean}, ${((pale / n) * 100).toFixed(2)}% pale`);

  // 3. The slim-fits' leather look, the rule's own measure: its layers' shares.
  const jeans = "base\\characters\\garment\\player_equipment\\legs\\l1_012_pants__jeans_tight\\l1_012_pwa_pants__jeans_tight.mesh";
  const ml = (await core.meshMaterials(bridge, jeans, "leather"))[0].materials.find((m) => m.setup);
  const leather = await core.openSetup(bridge, lib, dir, { gamePath: ml.setup }, ml.mask);
  const counts = leather.setup.layers.map((_, i) => leather.composite.pick.filter((p) => p === i).length);
  const shares = counts.map((n) => Math.round((n / leather.composite.pick.length) * 1000) / 10);
  check(shares.length > 3 && shares[0] > 50, `step 3: the slim-fits' leather look, where each layer shows most, in %: ${shares.join(", ")}`);
} catch (e) {
  check(false, e instanceof Error ? e.stack : String(e));
} finally {
  bridge.stop();
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
