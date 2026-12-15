// The eye view check (M5 step 4): eyes as renderMaterials sends them to REDcode's 3D view.
// 1. Takemura's eyes (he_001_ma_a__takemura.mesh, look default): the eye (eye_gradient.mt) has its iris gradient
// (eye_brown.gradient), and its iris is sized as in the game (IrisSize 0.265): the pupil's black out to a white
// ring and a dark rim; a common brown eye (IrisSize 0.85) keeps its brown iris round a dark pupil; the wet
// shadow shell (eye_shadow.mt) is a decal whose alphaMap is clear over the eye's middle and shows at the edges;
// the lashes (hair.mt) are strands with an alphaMap. 2. As a picture (RenderOptions.basic): the shell sends
// nothing. 3. irisColor and eyeShadowAlpha on small images.
// Run `npm run build` first. Steps: docs/testing.md, "Eye view check".
//
//   node scripts/eye-view-check.mjs [--save <folder>]   (--save writes the maps)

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
// The mean color of a ring round the map's middle, radii as fractions of its width.
const ringMean = (png, r0, r1) => {
  const img = core.readPng(Buffer.from(png));
  const s = [0, 0, 0];
  let n = 0;
  const cx = img.width / 2, cy = img.height / 2;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const r = Math.hypot(x - cx, y - cy) / img.width;
      if (r < r0 || r > r1) continue;
      const i = (y * img.width + x) * 4;
      for (let k = 0; k < 3; k++) s[k] += img.data[i + k];
      n++;
    }
  return s.map((v) => Math.round(v / n));
};
const mesh = "base\\characters\\main_npc\\takemura\\h0_001_ma_a__takemura\\he_001_ma_a__takemura.mesh";

try {
  const uses = (await core.meshMaterials(bridge, mesh, "default"))[0]?.materials ?? [];
  const out = await core.renderMaterials(bridge, lib, dir, { mesh, appearance: "default", materials: uses.map((u) => u.name) }, (l) => console.log(`     ${l}`));
  const eye = uses.find((u) => core.isIrisGradient(u.base));
  const shell = uses.find((u) => core.isEyeShadow(u.base));
  const lashes = uses.find((u) => u.hair);
  if (save) for (const [name, m] of Object.entries(out)) for (const k of ["baseColor", "alphaMap"]) if (m[k]) fs.writeFileSync(path.join(save, `${name}_${k}.png`), m[k]);

  // 1. The eye as the game shows it (2026-12-15): IrisSize 0.265 makes the pupil's black fill most of the iris,
  // out to the white ring, inside the dark rim; no brown is left.
  const e = eye && out[eye.name];
  const black = e?.baseColor && ringMean(e.baseColor, 0, 0.105);
  const ring = e?.baseColor && ringMean(e.baseColor, 0.132, 0.148);
  const rim = e?.baseColor && ringMean(e.baseColor, 0.157, 0.162);
  check(!!eye?.iris && /eye_brown\.gradient$/i.test(eye.iris.gradient ?? "") && !!eye.irisZoom && Math.abs(eye.irisZoom.scale - 0.315) < 0.002 && !!black && black[0] < 40 && ring.every((c) => c > 180) && rim[0] < 90,
    `step 1: ${eye?.name ?? "no eye"}: gradient ${path.basename(eye?.iris?.gradient ?? "none")} (${eye?.iris?.stops.length ?? 0} stops), iris shown at ${eye?.irisZoom?.scale.toFixed(3)}; pupil ${black}, ring ${ring}, rim ${rim}`);
  // A common eye (IrisSize 0.85): the pupil a little larger than its texture's, the iris brown round it.
  const common = "ep1\\characters\\main_npc\\theo\\h0_001_ma_c__hugo\\he_001_ma_c__hugo.mesh";
  const cu = (await core.meshMaterials(bridge, common, "gradient_brown"))[0]?.materials.find((u) => core.isIrisGradient(u.base));
  const co = cu && (await core.renderMaterials(bridge, lib, dir, { mesh: common, appearance: "gradient_brown", materials: [cu.name] }, () => {}))[cu.name];
  if (save && co?.baseColor) fs.writeFileSync(path.join(save, "common_eye_baseColor.png"), co.baseColor);
  const cp = co?.baseColor && ringMean(co.baseColor, 0, 0.058);
  const ci = co?.baseColor && ringMean(co.baseColor, 0.09, 0.14);
  check(!!cp && cp[0] < 30 && ci[0] > ci[1] && ci[1] > ci[2] && ci[0] - ci[2] > 10, `step 1: a common brown eye: shown at ${cu?.irisZoom?.scale.toFixed(3)}; pupil ${cp}, iris ${ci}`);
  const s = shell && out[shell.name];
  const a = s?.alphaMap && core.readPng(Buffer.from(s.alphaMap));
  let most = 0, clear = 0;
  if (a) for (let i = 0; i < a.data.length; i += 4) {
    most = Math.max(most, a.data[i]);
    if (a.data[i] < 13) clear++;
  }
  check(!!shell?.eyeShadow && s?.decal === true && !!a && most > 20 && clear / (a.width * a.height) > 0.5,
    `step 1: ${shell?.name ?? "no shell"}: decal ${s?.decal}, alphaMap ${a ? `${a.width}x${a.height}, most ${most}, ${Math.round((clear / (a.width * a.height)) * 100)}% clear` : "none"}, color ${shell?.eyeShadow?.color}`);
  const l = lashes && out[lashes.name];
  check(!!l?.baseColor && !!l?.alphaMap, `step 1: ${lashes?.name ?? "no lashes"}: strands, alphaMap ${!!l?.alphaMap}`);

  // 2. As a picture.
  const basic = await core.renderMaterials(bridge, lib, dir, { mesh, appearance: "default", materials: [shell.name] }, () => {}, undefined, { basic: true });
  check(!basic[shell.name], `step 2: basic: the shell ${basic[shell.name] ? "sent" : "left out"}`);

  // 3. Unit.
  const img = (px) => ({ width: px.length, height: 1, data: new Uint8Array(px.flat()) });
  const albedo = img([[100, 100, 100, 255], [100, 100, 100, 255]]);
  const mask = img([[128, 128, 128, 255], [128, 128, 128, 0]]);
  const colored = core.irisColor(albedo, mask, [[0, 0, 0, 0], [1, 200, 100, 50]]);
  const alpha = core.eyeShadowAlpha(img([[0, 0, 0, 255], [0, 0, 0, 64]]), 0.5, 1);
  check([...colored.data.slice(0, 3)].join() === "100,50,25" && [...colored.data.slice(4, 7)].join() === "100,100,100" && alpha.data[0] === 128 && alpha.data[4] === 32,
    `step 3: irisColor ${[...colored.data.slice(0, 3)]} (iris) and ${[...colored.data.slice(4, 7)]} (outside); eyeShadowAlpha ${alpha.data[0]} and ${alpha.data[4]}`);
} catch (e) {
  check(false, e instanceof Error ? e.stack : String(e));
} finally {
  bridge.stop();
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
