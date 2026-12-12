// The eye view check (M5 step 4): eyes as renderMaterials sends them to REDcode's 3D view.
// 1. Takemura's eyes (he_001_ma_a__takemura.mesh, look default): the eye (eye_gradient.mt) has its iris gradient
// (eye_brown.gradient) and its color map's iris is brown (red over green over blue), the pupil dark; the wet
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

  // 1. The eye: its iris (the ring between radius 0.10 and 0.15 of the map) brown, the pupil (under 0.03) dark.
  const e = eye && out[eye.name];
  const iris = e?.baseColor && ringMean(e.baseColor, 0.1, 0.15);
  const pupil = e?.baseColor && ringMean(e.baseColor, 0, 0.03);
  check(!!eye?.iris && /eye_brown\.gradient$/i.test(eye.iris.gradient ?? "") && !!iris && iris[0] > iris[1] && iris[1] > iris[2] && iris[0] - iris[2] > 20 && pupil[0] < 60,
    `step 1: ${eye?.name ?? "no eye"}: gradient ${path.basename(eye?.iris?.gradient ?? "none")} (${eye?.iris?.stops.length ?? 0} stops); iris ${iris}, pupil ${pupil}`);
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
