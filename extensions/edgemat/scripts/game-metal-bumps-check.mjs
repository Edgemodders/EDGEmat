// Metal and bumps in the game (design, "Toward the game's look"; after the color and shine checks of
// 2026-12-22): two sets of three flat floor panels for the Shadow Box, each set one grey, one shine:
//   metal: A a plain material (metal_base) whose metal map is the surface's own, each pixel through its In
//          preset, then its Out preset (the bake's reading); B a one-layer setup of that surface; C the same
//          map through the Out preset alone (In ignored)
//   bumps: A a plain material whose normal map is the surface's own, its slopes (X and Y) times the preset
//          chosen (the bake's reading); B a one-layer setup of that surface on that preset; C the map as it
//          is (the preset ignored)
// The surface is chosen where the readings differ most. Writes a WolvenKit project and packs it. Run
// `npm run build` first. Steps: docs/testing.md, "Metal and bumps in the game".
//
//   node scripts/game-metal-bumps-check.mjs --project <folder>

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const projectArg = process.argv.includes("--project") ? path.resolve(process.argv[process.argv.indexOf("--project") + 1]) : undefined;
if (!projectArg) {
  console.error("Usage: node scripts/game-metal-bumps-check.mjs --project <folder>");
  process.exit(1);
}
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
const dir = core.defaultCacheDir();
const lib = core.loadLibrary(dir);
const looksFile = path.join(dir, "looks.json");
if (!game || !choice || !lib || !fs.existsSync(looksFile)) {
  console.error("FAIL: needs the game, REDbridge, the library (npm run smoke) and looks.json (npm run match-check)");
  process.exit(1);
}
core.loadSurfaceMeans(dir);
const looks = JSON.parse(fs.readFileSync(looksFile, "utf8"));
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lv = (p, x) => clamp01(p.scale * x + p.bias);
const r3 = (v) => Math.round(v * 1000) / 1000;
// A level preset by name, else the surface's default, else no change (bake.ts's levelPreset).
const level = (t, kind, name) => t[kind].find((p) => p.name === name) ?? t[kind].find((p) => p.name === t.defaults[kind]) ?? { name: "", scale: 1, bias: 0 };
const images = new Map();
/** A game texture as a PNG, or one flat value where it is one of the game's flat defaults. */
const image = async (texture) => {
  if (!images.has(texture)) images.set(texture, PNG.sync.read(fs.readFileSync(await core.wholeTexture(bridge, dir, { gamePath: texture }, 512))));
  return images.get(texture);
};
const mapped = async (texture, f) => {
  const flat = core.flatTextureValue(texture);
  const src = flat === undefined && texture ? await image(texture) : undefined;
  const out = new PNG({ width: src?.width ?? 64, height: src?.height ?? 64 });
  for (let i = 0; i < out.width * out.height; i++) {
    const v = Math.round(clamp01(f(src ? src.data[i * 4] / 255 : flat ?? 0.5)) * 255);
    out.data.set([v, v, v, 255], i * 4);
  }
  return PNG.sync.write(out);
};
const mean = async (texture) => {
  const flat = core.flatTextureValue(texture);
  if (flat !== undefined || !texture) return flat ?? 0.5;
  const p = await image(texture);
  let s = 0;
  for (let i = 0; i < p.width * p.height; i++) s += p.data[i * 4] / 255;
  return s / (p.width * p.height);
};
const smooth = (t) => t.textures.color && !/car_paint|chrome|debug/i.test(t.name) && t.category !== "custom" && (looks.textures[t.textures.color.toLowerCase()]?.looks[0].strength ?? 1) < 0.03;
const greyOf = (t) => t.colors.find((c) => Math.max(...c.rgb) - Math.min(...c.rgb) < 0.04 && core.presetOnScreen(c.rgb, core.surfaceMeanOf(t))[0] > 0.45 && core.presetOnScreen(c.rgb, core.surfaceMeanOf(t))[0] < 0.8);

const Plane = "engine\\ink\\util\\advertisement_plane.mesh";
const PlaneMaterial = "screen_UI";

try {
  const name = path.basename(projectArg);
  const archive = path.join(projectArg, "source", "archive");
  for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(projectArg, "source", d), { recursive: true });
  const proj = path.join(projectArg, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);

  /** One set: the surface as B, and A and C as plain materials with its color, its roughness, and the maps given. */
  const set = async (kind, t, words, maps) => {
    const Folder = `edgemat\\tests\\${kind}`;
    const meshes = Object.fromEntries(["a", "b", "c"].map((k) => [k, `${Folder}\\panel_${k}.mesh`]));
    for (const m of Object.values(meshes)) {
      fs.mkdirSync(path.dirname(core.onDisk(archive, m)), { recursive: true });
      await bridge.extract(Plane, core.onDisk(archive, m));
    }
    const grey = greyOf(t), rough = level(t, "roughLevelsOut", ""), roughIn = level(t, "roughLevelsIn", "");
    const g = core.presetOnScreen(grey.rgb, core.surfaceMeanOf(t)).map((v) => Math.round(v * 255));
    const flat = new PNG({ width: 64, height: 64 });
    for (let i = 0; i < 64 * 64; i++) flat.data.set([...g, 255], i * 4);
    const color = `${Folder}\\grey_d.xbm`, roughness = `${Folder}\\rough_r.xbm`;
    await core.writeTexture(bridge, archive, color, PNG.sync.write(flat), "color");
    await core.writeTexture(bridge, archive, roughness, await mapped(t.textures.roughness, (x) => lv(rough, lv(roughIn, x))), "rough");
    for (const k of ["a", "c"]) {
      const material = { baseColor: color, roughness, layerTile: t.tiling, ...(await maps(k, Folder)) };
      await core.writeTexturedMaterial(bridge, archive, `${Folder}\\${k}.mi`, material);
      await core.applyMaterial(bridge, archive, meshes[k], PlaneMaterial, `${Folder}\\${k}.mi`);
    }
    const r = await core.useSurface(bridge, lib, archive, meshes.b, PlaneMaterial, { surface: t.path, color: grey.name, roughness: rough.name, tile: 1, ...words }, `${Folder}\\materials`, dir);
    const l = (await core.readSetup(bridge, { file: core.onDisk(archive, r.setup) })).layers[0];
    return { meshes, layer: { color: l.colorScale, roughOut: l.roughLevelsOut, metalIn: l.metalLevelsIn, metalOut: l.metalLevelsOut, bumps: l.normalStrength }, grey: g };
  };

  // 1. Metal: the default In preset changes the map's mean most.
  let metal;
  for (const t of lib.templates.filter((t) => smooth(t) && greyOf(t))) {
    const pin = level(t, "metalLevelsIn", "");
    if (Math.abs(pin.scale - 1) < 0.05 && Math.abs(pin.bias) < 0.05) continue;
    const m = await mean(t.textures.metalness);
    for (const out of t.metalLevelsOut) {
      const bake = lv(out, lv(pin, m)), other = lv(out, m), gap = Math.abs(bake - other);
      if (!metal || gap > metal.gap) metal = { t, pin, out, m, bake, other, gap };
    }
  }
  check(!!metal && metal.gap > 0.25, metal ? `1. metal: ${metal.t.title}, map mean ${r3(metal.m)}, In ${metal.pin.name} (${r3(metal.pin.scale)}, ${r3(metal.pin.bias)}), Out ${metal.out.name} (${r3(metal.out.scale)}, ${r3(metal.out.bias)}): A ${r3(metal.bake)}, C ${r3(metal.other)}` : "1. metal: no surface fits");
  const noBumps = (t) => t.normalStrength.slice().sort((a, b) => a.value - b.value)[0];
  const made = {};
  if (metal && metal.gap > 0.05) {
    const { t, pin, out } = metal;
    made.metal = await set("metal", t, { metal: out.name, bumps: noBumps(t)?.name }, async (k, Folder) => {
      const map = `${Folder}\\metal_${k}_m.xbm`;
      await core.writeTexture(bridge, archive, map, await mapped(t.textures.metalness, (x) => lv(out, k === "a" ? lv(pin, x) : x)), "rough");
      // The surface's own bumps too, where it has no preset without them.
      const strength = noBumps(t)?.value ?? 1;
      return { metalnessMap: map, metalnessScale: 1, metalness: 0, ...(strength > 0.01 && t.textures.normal ? { normal: t.textures.normal, normalStrength: strength } : {}) };
    });
    console.log(`     B: ${JSON.stringify(made.metal.layer)}, bumps ${noBumps(t)?.value}`);
  }

  // 2. Bumps: a surface not metal, with strong shapes, on a preset well under 1.
  let bumps;
  for (const t of lib.templates.filter((t) => smooth(t) && greyOf(t) && t.textures.normal && t.tiling <= 2 && t.category !== "fabric")) {
    const metalX = lv(level(t, "metalLevelsIn", ""), await mean(t.textures.metalness));
    const dull = t.metalLevelsOut.find((p) => lv(p, metalX) < 0.02);
    if (!dull && !(t.metalLevelsOut.length === 0 && metalX < 0.02)) continue;
    const swing = looks.bumps[t.textures.normal.toLowerCase()]?.cells?.["64"] ?? 0;
    for (const p of t.normalStrength.filter((p) => p.value >= 0.2 && p.value <= 0.5)) {
      const score = swing * (1 - p.value);
      if (!bumps || score > bumps.score) bumps = { t, p, dull, swing, score };
    }
  }
  check(!!bumps && bumps.swing > 0.05, bumps ? `2. bumps: ${bumps.t.title}, slopes ${bumps.swing}, preset ${bumps.p.name} (${r3(bumps.p.value)}): A the map times ${r3(bumps.p.value)}, C the map as it is` : "2. bumps: no surface fits");
  if (bumps) {
    const { t, p } = bumps;
    made.bumps = await set("bumps", t, { bumps: p.name, metal: bumps.dull?.name }, async (k, Folder) => {
      const src = await image(t.textures.normal), out = new PNG({ width: src.width, height: src.height });
      for (let i = 0; i < src.width * src.height; i++) {
        const s = k === "a" ? p.value : 1, x = (src.data[i * 4] / 127.5 - 1) * s, y = (src.data[i * 4 + 1] / 127.5 - 1) * s;
        out.data.set([Math.round((x + 1) * 127.5), Math.round((y + 1) * 127.5), Math.round((Math.sqrt(Math.max(0, 1 - x * x - y * y)) + 1) * 127.5), 255], i * 4);
      }
      const normal = `${Folder}\\normal_${k}_n.xbm`;
      await core.writeTexture(bridge, archive, normal, PNG.sync.write(out), "normal");
      return { normal, metalness: 0 };
    });
    console.log(`     B: ${JSON.stringify(made.bumps.layer)}`);
  }

  // 3. Packed.
  const packed = path.join(projectArg, "packed", "archive", "pc", "mod");
  fs.mkdirSync(packed, { recursive: true });
  const p = await bridge.pack(archive, packed, name);
  check(fs.existsSync(p.archive) && made.metal?.layer.metalOut === metal?.out.name && made.bumps?.layer.bumps === bumps?.p.name, `3. packed ${p.files} files into ${p.archive}`);
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
