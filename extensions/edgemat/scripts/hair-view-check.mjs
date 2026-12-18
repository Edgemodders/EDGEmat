// The hair view check (M5 step 4): hair as renderMaterials sends it to REDcode's 3D view.
// 1. Takemura's hair (hh_085_ma__takemura.mesh): both strand materials (hair.mt) come with a color map in
// their hair profile's colors and an alphaMap that is mostly clear between the strands, the main hair near black
// and the sides grey, as the game shows them; the cap, an external
// material kept only in the mesh's preloadExternalMaterials and EmbeddedFiles, resolves to its gradient-recolor
// mesh decal. 2. A red profile (red_merlot.hp) on the same strands: the color map is red, not grey.
// 3. As a picture (RenderOptions.basic): colors, no alphaMap. 4. bakeHair and hairGradientAt on small images.
// Run `npm run build` first. Steps: docs/testing.md, "Hair view check".
//
//   node scripts/hair-view-check.mjs [--save <folder>]   (--save writes each material's color and alpha PNGs)

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { PNG } from "pngjs";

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
const stats = (bytes) => {
  const p = PNG.sync.read(Buffer.from(bytes));
  let r = 0, g = 0, b = 0, clear = 0;
  const n = p.width * p.height;
  for (let i = 0; i < n; i++) {
    r += p.data[i * 4];
    g += p.data[i * 4 + 1];
    b += p.data[i * 4 + 2];
    if (p.data[i * 4] < 13) clear++;
  }
  return { rgb: [r / n, g / n, b / n].map(Math.round), clear: clear / n, size: `${p.width}x${p.height}` };
};
const pct = (x) => `${Math.round(x * 100)}%`;
const mesh = "base\\characters\\common\\hair\\hh_085_ma__takemura\\hh_085_ma__takemura.mesh";

try {
  // 1. Takemura's hair.
  const uses = (await core.meshMaterials(bridge, mesh))[0]?.materials ?? [];
  const out = await core.renderMaterials(bridge, lib, dir, { mesh, materials: uses.map((u) => u.name) }, (l) => console.log(`     ${l}`));
  const strands = uses.filter((u) => u.hair);
  check(strands.length === 2, `step 1: ${strands.length} strand materials on hair.mt (${strands.map((u) => u.name).join(", ")})`);
  for (const u of strands) {
    const m = out[u.name];
    const c = m?.baseColor && stats(m.baseColor);
    const a = m?.alphaMap && stats(m.alphaMap);
    check(!!c && !!a && a.clear > 0.3 && u.hair.idStops.length > 0 && u.hair.rootToTipStops.length > 0,
      `step 1: ${u.name}: profile ${path.basename(u.hair.profile ?? "none")} (${u.hair.idStops.length} ID, ${u.hair.rootToTipStops.length} root-to-tip stops), color ${c ? `${c.size} mean ${c.rgb}` : "none"}, alphaMap ${a ? `${pct(a.clear)} clear` : "none"}`);
    if (save && m) for (const k of ["baseColor", "alphaMap"]) if (m[k]) fs.writeFileSync(path.join(save, `${u.name}_${k}.png`), m[k]);
  }
  // The game colors hair by the root-to-tip gradient alone, over the whole lookup (testing, "Hair check", 2026-12-18).
  // Takemura's main gradient darkens from 0.6 on, the sides' from 0.75, so the main hair is the darker. Where the
  // strands that show sit (mostly the upper range) makes both darker in the game than these texture means.
  const strandMean = (m) => {
    const c = core.readPng(Buffer.from(m.baseColor)), a = core.readPng(Buffer.from(m.alphaMap));
    let sum = 0, n = 0;
    for (let i = 0; i < c.data.length; i += 4) if (a.data[i] > 127) { sum += c.data[i + 1]; n++; }
    return Math.round(sum / n);
  };
  const [main, sides] = strands.map((u) => (out[u.name]?.alphaMap ? strandMean(out[u.name]) : 255));
  // Since 2026-12-18 the strand position is read through the sRGB curve (strandPosition): both darker than read raw (129, 148).
  check(main < sides - 10 && main < 110 && sides < 130, `step 1: the main hair's strands ${main}, darker than the sides' ${sides} (the root-to-tip gradient alone, the strand position through the sRGB curve)`);
  const cap = uses.find((u) => u.name === "hair_cap");
  check(!!cap?.decal && /mesh_decal_gradientmap_recolor\.mt$/i.test(cap.base) && !!out.hair_cap?.alphaMap,
    `step 1: hair_cap: base ${cap?.base || "none"}, decal ${!!cap?.decal}, alphaMap ${out.hair_cap?.alphaMap ? "yes" : "none"}`);

  // 2. The same strands under a red profile.
  const strand = strands[0];
  const merlot = await core.meshMaterials(bridge, mesh);
  const red = (merlot[0]?.materials ?? []).find((u) => u.name === strand.name);
  const redStops = JSON.parse((await bridge.toJson("base\\characters\\common\\hair\\textures\\hair_profiles\\red_merlot.hp")).json).Data.RootChunk;
  const sorted = (list) => list.map((e) => [e.value, e.color.Red, e.color.Green, e.color.Blue]).sort((x, y) => x[0] - y[0]);
  red.hair = { ...red.hair, idStops: sorted(redStops.gradientEntriesID), rootToTipStops: sorted(redStops.gradientEntriesRootToTip) };
  const tex = async (p) => PNG.sync.read(fs.readFileSync(await core.wholeTexture(bridge, dir, { gamePath: p })));
  const toImage = (p) => ({ width: p.width, height: p.height, data: new Uint8Array(p.data) });
  const [id, along, alpha] = [await tex(red.hair.id), await tex(red.hair.gradient), await tex(red.hair.alpha)].map(toImage);
  const baked = core.bakeHair(id, along, alpha, red.hair.idStops, red.hair.rootToTipStops, red.hair.cutoff);
  // Weigh the color by the alpha, so the clear gaps between strands do not count.
  let r = 0, g = 0, b = 0, w = 0;
  for (let i = 0; i < baked.color.data.length; i += 4) {
    const k = baked.alpha ? baked.alpha.data[i] / 255 : 1;
    r += baked.color.data[i] * k;
    g += baked.color.data[i + 1] * k;
    b += baked.color.data[i + 2] * k;
    w += k;
  }
  const rgb = [r / w, g / w, b / w].map(Math.round);
  check(rgb[0] > rgb[1] * 1.5 && rgb[0] > rgb[2] * 1.5, `step 2: red_merlot.hp on ${strand.name}: the strands' mean color ${rgb} (red over green and blue)`);

  // 3. As a picture.
  const basic = await core.renderMaterials(bridge, lib, dir, { mesh, materials: [strand.name] }, () => {}, undefined, { basic: true });
  check(!!basic[strand.name]?.baseColor && !basic[strand.name]?.alphaMap, `step 3: basic: color ${!!basic[strand.name]?.baseColor}, alphaMap ${!!basic[strand.name]?.alphaMap}`);

  // 4. Unit: the gradient between and beyond its stops, the multiply and the cutoff.
  const stops = [[0, 0, 0, 0], [1, 200, 100, 50]];
  const mid = core.hairGradientAt(stops, 0.5);
  const img = (vals) => ({ width: vals.length, height: 1, data: new Uint8Array(vals.flatMap((v) => [v, v, v, 255])) });
  const unit = core.bakeHair(img([255, 255]), img([255, 0]), img([255, 50]), [[0, 255, 255, 255]], [[0, 0, 0, 0], [1, 128, 128, 128]], 0.33);
  check(mid.join() === "100,50,25" && core.hairGradientAt(stops, 2).join() === "200,100,50" && unit.color.data[0] === 128 && unit.color.data[4] === 0 && unit.alpha?.data[4] === 0 && unit.alpha?.data[0] === 255,
    `step 4: hairGradientAt mid ${mid}, beyond ${core.hairGradientAt(stops, 2)}; bakeHair ${unit.color.data[0]} and ${unit.color.data[4]}, alpha ${unit.alpha?.data[0]} and ${unit.alpha?.data[4]} (50 under the cutoff)`);
  // The ID gradient does not color hair (the game, 2026-12-18): a red ID gradient leaves the color as it was.
  const redId = core.bakeHair(img([255, 255]), img([255, 0]), img([255, 50]), [[0, 255, 0, 0], [1, 255, 0, 0]], [[0, 0, 0, 0], [1, 128, 128, 128]], 0.33);
  check(Array.from(redId.color.data).join() === Array.from(unit.color.data).join(), `step 4: a red ID gradient changes nothing: ${Array.from(redId.color.data.slice(0, 3)).join(",")} as without it`);
} catch (e) {
  check(false, e instanceof Error ? e.stack : String(e));
} finally {
  bridge.stop();
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
