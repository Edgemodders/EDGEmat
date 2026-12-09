// The coat check (M5 step 4, REDcode #46): car paint's clear coat as renderMaterials sends it to REDcode's 3D view.
// 1. The Quadra Turbo-R's body paint (default_ext_01, on vehicle_destr_blendshape.mt, CoatLayerMin 0 and Max 0):
// clearcoat 1, a coat map where layer 0 shows (white over most of it, darker where upper layers cover it), the
// tint passed on. 2. Its LOD body (lod_ext_player, CoatLayerMax -1): no coat. 3. The same paint as a picture
// (RenderOptions.basic): no coat. 4. A garment (the s1_055 sneakers, multilayered.mt): no coat.
// Run `npm run build` first. Steps: docs/testing.md, "Coat check".
//
//   node scripts/coat-check.mjs

import { createRequire } from "node:module";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${game ? "REDbridge.exe not found" : "no game folder found"}`);
  process.exit(1);
}
const lib = core.loadLibrary(core.defaultCacheDir());
if (!lib) {
  console.error("FAIL: no Game Materials library: run the smoke test or open EDGEmat once");
  process.exit(1);
}
const dir = core.defaultCacheDir();
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const body = "base\\vehicles\\sport\\v_sport1_quadra_turbo\\entities\\meshes\\v_sport1_quadra_turbo__ext01_body_01.mesh";
const sneakers = "base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\s1_055_pwa_shoe__converse.mesh";
const log = (line) => console.log(`     ${line}`);
const greys = (bytes) => {
  const p = PNG.sync.read(Buffer.from(bytes));
  let sum = 0, white = 0, black = 0;
  const n = p.width * p.height;
  for (let i = 0; i < n; i++) {
    const g = p.data[i * 4] / 255;
    sum += g;
    if (g > 0.95) white++;
    if (g < 0.05) black++;
  }
  return { size: p.width, mean: sum / n, white: white / n, black: black / n };
};
const pct = (x) => `${Math.round(x * 100)}%`;

try {
  const t0 = Date.now();
  const out = await core.renderMaterials(bridge, lib, dir, { mesh: body, materials: ["default_ext_01", "lod_ext_player"] }, log);
  const paint = out.default_ext_01;
  const g = paint?.clearcoatMap && greys(paint.clearcoatMap);
  check(
    paint?.clearcoat === 1 && g && g.mean > 0.3 && g.white > 0.2 && paint.coatTint?.facing?.length === 3 && paint.baseColor,
    `1 body paint: clearcoat ${paint?.clearcoat}, coat map ${g?.size} px, mean ${g && g.mean.toFixed(2)}, white ${g && pct(g.white)}, black ${g && pct(g.black)}; tint facing ${JSON.stringify(paint?.coatTint?.facing)}, grazing ${JSON.stringify(paint?.coatTint?.grazing)}, bias ${paint?.coatTint?.bias} (${Date.now() - t0} ms)`,
  );
  const lod = out.lod_ext_player;
  check(!!lod?.baseColor && lod.clearcoat === undefined && lod.clearcoatMap === undefined, `2 LOD body (CoatLayerMax -1): drawn, ${lod?.clearcoat === undefined ? "no coat" : "a coat"}`);

  const basic = await core.renderMaterials(bridge, lib, dir, { mesh: body, materials: ["default_ext_01"] }, log, undefined, { basic: true });
  check(!!basic.default_ext_01?.baseColor && basic.default_ext_01.clearcoat === undefined, `3 as a picture (basic): ${basic.default_ext_01?.clearcoat === undefined ? "no coat" : "a coat"}`);

  const shoe = await core.renderMaterials(bridge, lib, dir, { mesh: sneakers, appearance: "red_yellow_graphic" }, log);
  const coated = Object.entries(shoe).filter(([, m]) => m.clearcoat !== undefined).map(([k]) => k);
  check(Object.keys(shoe).length > 0 && coated.length === 0, `4 sneakers: ${Object.keys(shoe).length} materials drawn, ${coated.length ? `coated: ${coated.join(", ")}` : "none coated"}`);

  // 5. A parked car's proxy: metal_base.remt with EmissiveEV 7.5 and a white EmissiveColor but no Emissive mask.
  // metal_base's own mask is black, so it does not glow (it was drawn glowing white before 2026-12-09).
  const proxy = await core.renderMaterials(bridge, lib, dir, { mesh: "base\\vehicles\\appearances\\sport\\proxy\\quadra_turbo_basic_player\\quadra_turbo_basic_player.mesh", materials: ["Body"] }, log);
  check(!!proxy.Body?.baseColor && proxy.Body.emissive === undefined, `5 parked car's proxy: Body drawn, ${proxy.Body?.emissive ? "glowing" : "no glow"}`);

  // 6. A glow with its own mask still glows: the sneakers' light strip (dec_lights).
  const strip = shoe.dec_lights;
  check(!!strip?.emissive && strip.emissiveIntensity > 0, `6 sneakers' light strip: ${strip?.emissive ? `glows, intensity ${strip.emissiveIntensity}` : "no glow"}`);
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
