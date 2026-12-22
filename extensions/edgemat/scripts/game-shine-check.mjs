// The shine check in the game (design, "Toward the game's look"; after the color check of 2026-12-22): how
// the game reads a layered surface's roughness presets. The bake (bake.ts) takes a roughness map through the
// layer's In preset, then its Out preset, each scale × x + bias, clamped to 0 to 1. Three flat floor panels
// for the Shadow Box, all one grey (the color as the game draws it, settled by the color check), not metal:
//   A  a plain material (metal_base, no roughness map) at the bake's roughness
//   B  a one-layer setup: a game surface with a flat roughness map, its default In preset and an Out preset
//      where the two readings differ most
//   C  a plain material at the other reading's roughness: the Out preset alone (In ignored), or In after Out
// Under a lamp straight overhead, seen from straight above, a smoother panel shows a smaller, brighter
// highlight; B matching A says the bake is right. Writes a WolvenKit project and packs it. Run `npm run build`
// first. Steps: docs/testing.md, "Shine in the game".
//
//   node scripts/game-shine-check.mjs --project <folder>

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const projectArg = process.argv.includes("--project") ? path.resolve(process.argv[process.argv.indexOf("--project") + 1]) : undefined;
if (!projectArg) {
  console.error("Usage: node scripts/game-shine-check.mjs --project <folder>");
  process.exit(1);
}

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
core.loadSurfaceMeans(dir);
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lv = (p, x) => clamp01(p.scale * x + p.bias);
// A level preset by name, else the surface's default, else no change (bake.ts's levelPreset).
const levelPreset = (t, kind, name) => (t[kind] ?? []).find((p) => p.name === name) ?? (t[kind] ?? []).find((p) => p.name === t.defaults[kind]) ?? { name: "", scale: 1, bias: 0 };
const r3 = (v) => Math.round(v * 1000) / 1000;

const Plane = "engine\\ink\\util\\advertisement_plane.mesh";
const PlaneMaterial = "screen_UI";
const Folder = "edgemat\\tests\\shine";
const panels = { A: `${Folder}\\panel_a_bake.mesh`, B: `${Folder}\\panel_b_surface.mesh`, C: `${Folder}\\panel_c_other.mesh` };

try {
  const name = path.basename(projectArg);
  const archive = path.join(projectArg, "source", "archive");
  for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(projectArg, "source", d), { recursive: true });
  const proj = path.join(projectArg, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);

  // 1. The surface: a non-identity default In preset, an Out preset where the bake and the other reading differ
  // by 0.3 or more on the roughness map's mean (both between 0.05 and 0.95), a metal preset at 0, and a mid grey
  // color preset. Smooth color maps first. The map's mean is read from the game (cached).
  const looks = JSON.parse(fs.readFileSync(path.join(dir, "looks.json"), "utf8")).textures;
  const roughMaps = new Map();
  const roughMap = async (texture) => {
    if (!roughMaps.has(texture)) {
      const file = await core.wholeTexture(bridge, dir, { gamePath: texture }, 512).catch(() => undefined);
      roughMaps.set(texture, file ? PNG.sync.read(fs.readFileSync(file)) : undefined);
    }
    return roughMaps.get(texture);
  };
  let best;
  const why = { metal: 0, grey: 0, passed: 0 };
  for (const t of lib.templates) {
    if (!t.textures.color || !t.textures.roughness || /car_paint|chrome/i.test(t.name)) continue;
    const look = looks[t.textures.color.toLowerCase()];
    if (!look || look.looks[0].strength > 0.04) continue;
    const pin0 = levelPreset(t, "roughLevelsIn", "");
    if (Math.abs(pin0.scale - 1) < 0.01 && Math.abs(pin0.bias) < 0.01) continue;
    let m = core.flatTextureValue(t.textures.roughness);
    if (m === undefined) {
      const img = await roughMap(t.textures.roughness);
      if (!img) continue;
      let s = 0;
      for (let i = 0; i < img.width * img.height; i++) s += img.data[i * 4];
      m = s / (img.width * img.height) / 255;
    }
    if (!look || look.looks[0].strength > 0.04) continue;
    const pin = levelPreset(t, "roughLevelsIn", "");
    const metalX = lv(levelPreset(t, "metalLevelsIn", ""), core.flatTextureValue(t.textures.metalness) ?? 0.5);
    // Not metal: an Out preset at 0, or no metal presets over a black map.
    const metal = t.metalLevelsOut.length ? t.metalLevelsOut.find((p) => lv(p, metalX) < 0.02) : metalX < 0.02 ? { name: undefined } : undefined;
    if (!metal) { why.metal++; continue; }
    const grey = t.colors.find((c) => Math.max(...c.rgb) - Math.min(...c.rgb) < 0.04 && (() => { const s = core.presetOnScreen(c.rgb, look.mean); return s[0] > 0.25 && s[0] < 0.8; })());
    if (!grey) { why.grey++; continue; }
    why.passed++;
    for (const pout of t.roughLevelsOut) {
      const bake = lv(pout, lv(pin, m));
      const others = [{ how: "the Out preset alone (In ignored)", v: lv(pout, m) }, { how: "In after Out", v: lv(pin, lv(pout, m)) }];
      for (const o of others) {
        const gap = Math.abs(bake - o.v);
        if (gap < 0.3 || Math.min(bake, o.v) < 0.05 || Math.max(bake, o.v) > 0.95) continue;
        const score = look.looks[0].strength * 10 - gap;
        if (!best || score < best.score) best = { t, m, pin, pout, bake, other: o, metal, grey, mean: look.mean, score };
      }
    }
  }
  if (!best) console.log(`     left out after the In preset test: ${JSON.stringify(why)} (passed: no Out preset with a gap of 0.3)`);
  check(!!best, best ? `1. surface ${best.t.title}: roughness map mean ${r3(best.m)}, In ${best.pin.name} (scale ${r3(best.pin.scale)}, bias ${r3(best.pin.bias)}), Out ${best.pout.name} (scale ${r3(best.pout.scale)}, bias ${r3(best.pout.bias)}); metal ${best.metal.name}; color ${best.grey.name}` : "1. no surface fits");
  if (!best) throw new Error("no surface fits");
  console.log(`     predicted roughness on the map's mean: the bake ${r3(best.bake)} (panel A), ${best.other.how} ${r3(best.other.v)} (panel C)`);

  // 2. Three panels.
  for (const p of Object.values(panels)) {
    const file = core.onDisk(archive, p);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await bridge.extract(Plane, file);
  }
  // 3. A and C: one flat color texture, the grey as the game draws B's preset; no roughness map, roughness = bias.
  const screen = core.presetOnScreen(best.grey.rgb, best.mean);
  const png = new PNG({ width: 256, height: 256 });
  const g = screen.map((v) => Math.round(v * 255));
  for (let i = 0; i < 256 * 256; i++) png.data.set([g[0], g[1], g[2], 255], i * 4);
  const tex = `${Folder}\\grey_${g.join("_")}_d.xbm`;
  await core.writeTexture(bridge, archive, tex, PNG.sync.write(png), "color");
  // Their roughness maps: the surface's own map, each pixel through the bake's reading (A) or the other (C),
  // repeated as often as B's layer repeats it (its tile 1 times the surface's own tiling); a flat map, one value.
  const src = core.flatTextureValue(best.t.textures.roughness) === undefined ? await roughMap(best.t.textures.roughness) : undefined;
  const reading = (x) => (best.other.how.startsWith("In after") ? lv(best.pin, lv(best.pout, x)) : lv(best.pout, x));
  for (const [key, mesh, f] of [["a_bake", panels.A, (x) => lv(best.pout, lv(best.pin, x))], ["c_other", panels.C, reading]]) {
    const mi = `${Folder}\\shine_${key}.mi`;
    let material;
    if (src) {
      const out = new PNG({ width: src.width, height: src.height });
      for (let i = 0; i < src.width * src.height; i++) { const v = Math.round(f(src.data[i * 4] / 255) * 255); out.data.set([v, v, v, 255], i * 4); }
      const rough = `${Folder}\\shine_${key}_r.xbm`;
      await core.writeTexture(bridge, archive, rough, PNG.sync.write(out), "rough");
      material = { baseColor: tex, roughness: rough, metalness: 0, layerTile: best.t.tiling };
    } else material = { baseColor: tex, roughnessScale: 0, roughnessBias: r3(f(best.m)), metalness: 0 };
    await core.writeTexturedMaterial(bridge, archive, mi, material);
    await core.applyMaterial(bridge, archive, mesh, PlaneMaterial, mi);
  }
  check(true, `2-3. panels A (roughness ${r3(best.bake)}) and C (${r3(best.other.v)}), plain, grey ${g.join(" ")}`);

  // 4. B: the surface, its color, the Out preset, not metal, the weakest bumps, one repeat.
  const bumps = best.t.normalStrength.slice().sort((a, b) => a.value - b.value)[0];
  const r = await core.useSurface(bridge, lib, archive, panels.B, PlaneMaterial, { surface: best.t.path, color: best.grey.name, roughness: best.pout.name, metal: best.metal.name, bumps: bumps?.name, tile: 1 }, `${Folder}\\materials`, dir);
  const setup = await core.readSetup(bridge, { file: core.onDisk(archive, r.setup) });
  const l0 = setup.layers[0];
  check(l0.roughLevelsOut === best.pout.name, `4. panel B: ${r.setup}, Out ${l0.roughLevelsOut}, In ${l0.roughLevelsIn}, metal ${l0.metalLevelsOut}, bumps ${l0.normalStrength}`);

  // 5. Packed.
  const packed = path.join(projectArg, "packed", "archive", "pc", "mod");
  fs.mkdirSync(packed, { recursive: true });
  const p = await bridge.pack(archive, packed, name);
  check(fs.existsSync(p.archive), `5. packed ${p.files} files into ${p.archive}`);
  fs.writeFileSync(path.join(projectArg, "shine-check.json"), JSON.stringify({ surface: best.t.path, roughnessMap: best.m, in: best.pin, out: best.pout, bake: r3(best.bake), other: { how: best.other.how, value: r3(best.other.v) }, grey: g, panels, archive: p.archive }, null, 2));
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
