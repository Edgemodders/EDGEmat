// The skin view check (M5 step 4): skin as renderMaterials sends it to REDcode's 3D view.
// 1. Takemura's head (h0_001_ma_a__takemura.mesh): every look's skin.mt material sends its color, normal and
// roughness maps. 2. The look 01_ca_pale (TintScale 0) has no skin tone; 06_bl_dark (TintColor 63,51,39 at
// 0.845 through the face's tint mask) has one, and its color map is much darker than the pale one's, evenly
// over the face, neck and chest; 03_ca_senna (a light tint) lies between them. 3. skinTone on small images:
// scale 0 and a black mask change nothing; full strength multiplies by the tint color.
// Run `npm run build` first. Steps: docs/testing.md, "Skin view check".
//
//   node scripts/skin-view-check.mjs [--save <folder>]   (--save writes each look's color map)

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
// The mean color over a region given as fractions of the map's size.
const regionMean = (png, [x0, y0, x1, y1]) => {
  const img = core.readPng(Buffer.from(png));
  const s = [0, 0, 0];
  let n = 0;
  for (let y = Math.floor(y0 * img.height); y < y1 * img.height; y++)
    for (let x = Math.floor(x0 * img.width); x < x1 * img.width; x++) {
      const i = (y * img.width + x) * 4;
      for (let k = 0; k < 3; k++) s[k] += img.data[i + k];
      n++;
    }
  return s.map((v) => Math.round(v / n));
};
const Regions = { forehead: [0.45, 0.12, 0.55, 0.18], neck: [0.15, 0.6, 0.25, 0.68], chest: [0.3, 0.82, 0.7, 0.9] };
const mesh = "base\\characters\\main_npc\\takemura\\h0_001_ma_a__takemura\\h0_001_ma_a__takemura.mesh";

try {
  const drawn = {};
  for (const look of ["01_ca_pale", "03_ca_senna", "06_bl_dark"]) {
    const uses = (await core.meshMaterials(bridge, mesh, look))[0]?.materials ?? [];
    const skin = uses.find((u) => core.isSkin(u.base));
    const out = await core.renderMaterials(bridge, lib, dir, { mesh, appearance: look, materials: uses.map((u) => u.name) }, (l) => console.log(`     ${l}`));
    const m = skin && out[skin.name];
    drawn[look] = { skin, m };
    check(!!m?.baseColor && !!m?.normal && !!m?.roughness, `step 1: ${look}: ${skin?.name ?? "no skin material"} sends color ${!!m?.baseColor}, normal ${!!m?.normal}, roughness ${!!m?.roughness}`);
    if (save && m?.baseColor) fs.writeFileSync(path.join(save, `${look}.png`), m.baseColor);
  }
  const pale = drawn["01_ca_pale"], dark = drawn["06_bl_dark"];
  check(!pale.skin?.skinTone && !!dark.skin?.skinTone && Math.abs(dark.skin.skinTone.scale - 0.845) < 1e-3 && dark.skin.skinTone.color.join() === "63,51,39",
    `step 2: pale tone ${JSON.stringify(pale.skin?.skinTone ?? null)}; dark tone ${JSON.stringify(dark.skin?.skinTone ?? null)}`);
  if (pale.m?.baseColor && dark.m?.baseColor) {
    const lines = [];
    let even = true;
    for (const [name, r] of Object.entries(Regions)) {
      const p = regionMean(pale.m.baseColor, r), d = regionMean(dark.m.baseColor, r);
      const ratio = d[0] / Math.max(1, p[0]);
      if (!(ratio < 0.65)) even = false;
      lines.push(`${name} ${p} -> ${d}`);
    }
    check(even, `step 2: the dark look is darker everywhere (red under 65% of the pale's): ${lines.join("; ")}`);
    // A light tint (senna: 202,177,153 at 0.7) darkens a little: between pale and dark, not lighter than pale.
    const senna = drawn["03_ca_senna"];
    const [p, s, d] = [pale.m.baseColor, senna.m?.baseColor, dark.m.baseColor].map((png) => png && regionMean(png, Regions.forehead));
    check(!!s && s[0] < p[0] && s[0] > d[0], `step 2: 03_ca_senna between them on the forehead: pale ${p}, senna ${s}, dark ${d}`);
  }

  // 3. Unit.
  const img = (vals) => ({ width: vals.length, height: 1, data: new Uint8Array(vals.flatMap(([r, g, b]) => [r, g, b, 255])) });
  const albedo = img([[200, 100, 50], [100, 50, 25]]);
  const none = core.skinTone(albedo, undefined, [10, 20, 30], 0);
  const masked = core.skinTone(albedo, img([[0, 0, 0], [0, 0, 0]]), [10, 20, 30], 1);
  // A multiply: 200 × 90/255 is 71, 100 × 60/255 is 24, 50 × 30/255 is 6; the second texel half of each.
  const full = core.skinTone(albedo, undefined, [90, 60, 30], 1);
  check(none.data.join() === albedo.data.join() && masked.data.join() === albedo.data.join() && [...full.data.slice(0, 3)].join() === "71,24,6" && [...full.data.slice(4, 7)].join() === "35,12,3",
    `step 3: scale 0 and a black mask leave it; full: ${[...full.data.slice(0, 3)]} and ${[...full.data.slice(4, 7)]}`);
} catch (e) {
  check(false, e instanceof Error ? e.stack : String(e));
} finally {
  bridge.stop();
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
