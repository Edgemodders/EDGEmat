// The color check (design, "Match a picture"; the swatch question of 2026-12-22): how the game draws a
// layered surface's color preset. Two ideas disagree: EDGEmat's swatches show a preset as a screen color
// (sRGB), while the bake draws it as preset × 2 × the surface texture's mean, in linear light. Three flat
// floor panels side by side, for the Shadow Box (same lamp, same view, same tone mapping):
//   A  a plain textured material, flat grey at the bake's prediction
//   B  a one-layer setup: a smooth game surface in one of its grey presets, rough, not metal
//   C  a plain textured material, flat grey at the swatch's prediction
// B matching A says the bake is right; B matching C says the swatches are. The plain materials' textures
// are color textures (the game reads them as screen values), always rough, not metal, as B is.
// Writes a WolvenKit project and packs it; the panels are copies of engine\ink\util\advertisement_plane.mesh
// (1 m square, lying flat) at paths of their own, so no game file is replaced. Run `npm run build` first.
// Steps: docs/testing.md, "Color check".
//
//   node scripts/color-check.mjs --project <folder>

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const projectArg = process.argv.includes("--project") ? path.resolve(process.argv[process.argv.indexOf("--project") + 1]) : undefined;
if (!projectArg) {
  console.error("Usage: node scripts/color-check.mjs --project <folder>");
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
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toScreen = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const byte = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);

const Plane = "engine\\ink\\util\\advertisement_plane.mesh";
const PlaneMaterial = "screen_UI";
const Folder = "edgemat\\tests\\color";
const panels = { A: `${Folder}\\panel_a_bake.mesh`, B: `${Folder}\\panel_b_surface.mesh`, C: `${Folder}\\panel_c_swatch.mesh` };

try {
  const name = path.basename(projectArg);
  const archive = path.join(projectArg, "source", "archive");
  for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(projectArg, "source", d), { recursive: true });
  const proj = path.join(projectArg, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);

  // 1. The surface: smooth (little detail in its color map), a preset that is always rough and one not metal,
  // and a grey preset where the two ideas differ by 50 of 255 or more, both between 40 and 215.
  const looks = JSON.parse(fs.readFileSync(path.join(dir, "looks.json"), "utf8")).textures;
  // An Out preset's value over the texture (its flat value, or a middle grey when it has detail), as the bake takes it.
  const valued = (list, texture) => {
    const x = core.flatTextureValue(texture) ?? 0.5;
    return list.map((p) => ({ p, v: Math.max(0, Math.min(1, p.scale * x + p.bias)) }));
  };
  const reasons = { category: 0, look: 0, rough: 0, metal: 0, color: 0 };
  let best;
  for (const t of lib.templates) {
    // Not car paints: they carry flakes and a clear coat of their own.
    if (!/^(plastic|paint|metal|concrete|plaster)$/.test(t.category) || !t.textures.color || /car_paint|metallic|chrome/i.test(t.name)) { reasons.category++; continue; }
    const m = looks[t.textures.color.toLowerCase()];
    if (!m || m.looks[0].strength > 0.04) { reasons.look++; continue; }
    const roughs = valued(t.roughLevelsOut, t.textures.roughness).sort((a, b) => b.v - a.v);
    const metals = valued(t.metalLevelsOut, t.textures.metalness).sort((a, b) => a.v - b.v);
    if (!roughs.length || roughs[0].v < 0.8) { reasons.rough++; continue; }
    if (!metals.length || metals[0].v > 0.1) { reasons.metal++; continue; }
    const rough = roughs[0].p, metal = metals[0].p;
    reasons.color++;
    const mean = m.mean;
    for (const c of t.colors) {
      const [r, g, b] = c.rgb;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 0.02) continue;
      const p = (r + g + b) / 3;
      const swatch = Math.min(1, p);
      const bake = toScreen(Math.min(1, p * 2 * ((mean[0] + mean[1] + mean[2]) / 3)));
      const gap = Math.abs(bake - swatch);
      if (gap < 50 / 255 || Math.min(bake, swatch) < 40 / 255 || Math.max(bake, swatch) > 215 / 255) continue;
      // Prefer the smoothest surface, then the widest gap.
      const score = m.looks[0].strength * 10 - gap;
      if (!best || score < best.score) best = { t, c, p, mean, swatch, bake, rough, metal, strength: m.looks[0].strength, score };
    }
  }
  if (!best) console.log(`     surfaces left out: ${JSON.stringify(reasons)} (color: passed the rest, no grey preset fits)`);
  check(!!best, best ? `1. surface ${best.t.title}, preset ${best.c.name} (${best.p.toFixed(3)} grey), texture mean ${best.mean.map((v) => v.toFixed(3)).join(" ")} linear, detail ${best.strength}; rough ${best.rough.name}, metal ${best.metal.name}` : "1. no surface fits");
  if (!best) throw new Error("no surface fits");
  const bakeByte = byte(best.bake), swatchByte = byte(best.swatch);
  console.log(`     predicted: the bake ${bakeByte} of 255 (panel A), the swatch ${swatchByte} of 255 (panel C)`);

  // 2. The panels: three copies of the plane at paths of their own.
  for (const p of Object.values(panels)) {
    const file = core.onDisk(archive, p);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await bridge.extract(Plane, file);
  }
  check(Object.values(panels).every((p) => fs.existsSync(core.onDisk(archive, p))), "2. three panels copied");

  // 3. A and C: flat grey color textures on metal_base, rough (its default white roughness), not metal.
  const flat = (v) => {
    const png = new PNG({ width: 256, height: 256 });
    for (let i = 0; i < 256 * 256; i++) { png.data[i * 4] = png.data[i * 4 + 1] = png.data[i * 4 + 2] = v; png.data[i * 4 + 3] = 255; }
    return PNG.sync.write(png);
  };
  for (const [key, value] of [["a_bake", bakeByte], ["c_swatch", swatchByte]]) {
    const tex = `${Folder}\\grey_${key}_${value}_d.xbm`, mi = `${Folder}\\grey_${key}_${value}.mi`;
    await core.writeTexture(bridge, archive, tex, flat(value), "color");
    await core.writeTexturedMaterial(bridge, archive, mi, { baseColor: tex });
    await core.applyMaterial(bridge, archive, key === "a_bake" ? panels.A : panels.C, PlaneMaterial, mi);
  }
  check(true, `3. panel A grey ${bakeByte}, panel C grey ${swatchByte}, both plain textured materials`);

  // 4. B: the surface in that preset, rough, not metal, one repeat across the panel.
  // The weakest bumps, so its bumps' shading does not darken or lighten it.
  const bumps = best.t.normalStrength.slice().sort((a, b) => a.value - b.value)[0];
  const r = await core.useSurface(bridge, lib, archive, panels.B, PlaneMaterial, { surface: best.t.path, color: best.c.name, roughness: best.rough.name, metal: best.metal.name, bumps: bumps?.name, tile: 1 }, `${Folder}\\materials`, dir);
  console.log(`     bumps ${bumps?.name} (${bumps?.value})`);
  check(!!r.setup, `4. panel B: ${r.setup} on ${r.mi}`);
  for (const n of r.notes ?? []) console.log(`     note: ${n}`);

  // 5. Packed.
  const packed = path.join(projectArg, "packed", "archive", "pc", "mod");
  fs.mkdirSync(packed, { recursive: true });
  const p = await bridge.pack(archive, packed, name);
  check(fs.existsSync(p.archive), `5. packed ${p.files} files into ${p.archive}`);
  console.log("     Shadow Box: the three meshes side by side, A left, B middle, C right:");
  console.log(`       ${panels.A}\n       ${panels.B}\n       ${panels.C}`);
  fs.writeFileSync(path.join(projectArg, "color-check.json"), JSON.stringify({ surface: best.t.path, preset: best.c.name, value: best.p, mean: best.mean, bake: bakeByte, swatch: swatchByte, panels, archive: p.archive }, null, 2));
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
