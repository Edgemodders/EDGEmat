// The new surface check in the game (design, "Match a picture", T3): does the game draw a surface that is a
// mod's own, .mltemplate and textures both? New colors settled that it reads a mod's copy of a surface; this
// one points at the mod's own textures. Three flat floor panels for the Shadow Box, one picture (boards of
// four browns with a blue L in one corner, so a turned or mirrored picture shows):
//   A  a plain material (metal_base) wearing the picture, its bumps and its shine: what the picture should look like
//   B  a one-layer setup of the surface made from the picture (writeSurface)
//   C  the same surface with a new color added to it (red) and a glossy preset: the presets work on it too
// B like A says yes. Writes a WolvenKit project and packs it. Run `npm run build` first. Steps:
// docs/testing.md, "A new surface in the game".
//
//   node scripts/game-surface-check.mjs --project <folder>

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const projectArg = process.argv.includes("--project") ? path.resolve(process.argv[process.argv.indexOf("--project") + 1]) : undefined;
if (!projectArg) {
  console.error("Usage: node scripts/game-surface-check.mjs --project <folder>");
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

/** Boards that tile: four across, each its own brown, grain along them, dark gaps, and a blue L high on the left. */
function boards(size = 1024) {
  const png = new PNG({ width: size, height: size });
  const browns = [[150, 104, 62], [122, 82, 48], [168, 122, 78], [104, 70, 44]];
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, b = Math.floor(u * 4), inBoard = u * 4 - b;
    const wave = Math.sin(tau * (u * 40 + 0.6 * Math.sin(tau * (v * 2 + b * 0.31)))) + 0.6 * Math.sin(tau * (u * 97 + 0.9 * Math.sin(tau * (v * 3 + b * 0.17))));
    let c = browns[b].map((k) => k * (1 + 0.09 * wave));
    if (inBoard < 0.035 || inBoard > 0.965) c = [26, 18, 12];
    const L = (u > 0.07 && u < 0.12 && v > 0.1 && v < 0.42) || (u > 0.07 && u < 0.2 && v > 0.36 && v < 0.42);
    if (L) c = [30, 74, 168];
    png.data.set([...c.map((k) => Math.max(0, Math.min(255, Math.round(k)))), 255], (y * size + x) * 4);
  }
  return PNG.sync.write(png);
}

const Plane = "engine\\ink\\util\\advertisement_plane.mesh";
const PlaneMaterial = "screen_UI";
const Folder = "edgemat\\tests\\surface";
const panels = { A: `${Folder}\\panel_a_picture.mesh`, B: `${Folder}\\panel_b_surface.mesh`, C: `${Folder}\\panel_c_red.mesh` };
const Tile = 2;

try {
  const name = path.basename(projectArg);
  const archive = path.join(projectArg, "source", "archive");
  for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(projectArg, "source", d), { recursive: true });
  const proj = path.join(projectArg, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);
  for (const p of Object.values(panels)) {
    const file = core.onDisk(archive, p);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await bridge.extract(Plane, file);
  }

  // 1. The surface.
  const image = boards();
  const made = await core.writeSurface(bridge, archive, { name: "Test boards", image, shine: "satin", bumps: 1 });
  check(made.surface.startsWith(core.MadeSurfaces), `1. ${made.surface}${made.existed ? " (there already)" : `, ${made.written.length} files`}`);
  check(made.existed || made.blended.length === 0, `   the picture tiles, so nothing was blended (${made.blended.join(", ") || "none"})`);

  // 2. The files as the game will read them: the template's paths and presets, the textures' groups.
  const back = core.parseTemplate(made.surface, JSON.parse((await bridge.fileToJson(core.onDisk(archive, made.surface))).json));
  const want = { color: "TEXG_Multilayer_Color", normal: "TEXG_Multilayer_Normal", roughness: "TEXG_Multilayer_Grayscale" };
  for (const [kind, group] of Object.entries(want)) {
    const x = JSON.parse((await bridge.fileToJson(core.onDisk(archive, back.textures[kind]))).json).Data.RootChunk;
    check(x.setup.group === group && x.width === 1024, `2. ${path.win32.basename(back.textures[kind])}: ${x.width} px, ${x.setup.group}, ${x.setup.compression}`);
  }
  check(back.colors.length >= 1 && back.roughLevelsOut.length === 10 && back.normalStrength.length === 8 && back.metalLevelsOut.length === 3, `   ${back.colors.length} color(s), ${back.roughLevelsOut.length} roughness, ${back.normalStrength.length} bumps, ${back.metalLevelsOut.length} metal presets`);

  // 3. Panel A: the same picture on metal_base, with the same bumps and the same roughness.
  const img = core.readPng(image);
  const tex = { d: `${Folder}\\boards_d.xbm`, n: `${Folder}\\boards_n.xbm`, r: `${Folder}\\boards_r.xbm` };
  await core.writeTexture(bridge, archive, tex.d, image, "color");
  await core.writeTexture(bridge, archive, tex.n, core.writePng(core.normalMap(img, 1)), "normal");
  await core.writeTexture(bridge, archive, tex.r, core.writePng(core.roughnessMap(img)), "rough");
  const rough = back.roughLevelsOut[0];
  const mi = `${Folder}\\boards.mi`;
  await core.writeTexturedMaterial(bridge, archive, mi, { baseColor: tex.d, normal: tex.n, roughness: tex.r, roughnessScale: rough.scale, roughnessBias: rough.bias, metalness: 0, layerTile: Tile });
  await core.applyMaterial(bridge, archive, panels.A, PlaneMaterial, mi);
  check(true, `3. panel A: the picture on metal_base, roughness ${rough.scale} x map + ${rough.bias}`);

  // 4. Panel B: the surface as made.
  const b = await core.useSurface(bridge, lib, archive, panels.B, PlaneMaterial, { surface: made.surface, tile: Tile }, `${Folder}\\materials\\b`, dir);
  const sb = (await core.readSetup(bridge, { file: core.onDisk(archive, b.setup) })).layers[0];
  check(sb.material === made.surface && sb.colorScale === core.AsPicture, `4. panel B: ${b.setup}, color ${sb.colorScale}, tiling ${sb.matTile}`);

  // 5. Panel C: a new color on it, and a glossy preset.
  const c = await core.useSurface(bridge, lib, archive, panels.C, PlaneMaterial, { surface: made.surface, color: "#a02018", newColor: true, roughness: "rough_10", tile: Tile }, `${Folder}\\materials\\c`, dir);
  const sc = (await core.readSetup(bridge, { file: core.onDisk(archive, c.setup) })).layers[0];
  check(sc.material === made.surface && /^edgemat_/.test(sc.colorScale) && sc.roughLevelsOut === "rough_10", `5. panel C: color ${sc.colorScale}, roughness ${sc.roughLevelsOut}`);

  // 6. The bake of B, beside the picture: EDGEmat's own previews know the surface too.
  await core.loadSurfaceTextures(bridge, lib, dir, [made.surface]);
  const white = path.join(projectArg, "source", "raw", "white.png");
  const w = new PNG({ width: 512, height: 512 });
  w.data.fill(255);
  fs.writeFileSync(white, PNG.sync.write(w));
  let opened = await core.openSetup(bridge, lib, dir, { file: core.onDisk(archive, b.setup) });
  opened = core.withSetup({ ...opened, masks: { source: { file: white }, name: "all over", count: 1, files: [white] } }, opened.setup, lib, dir);
  const baked = core.bakeColor(opened, lib, dir);
  if (baked) {
    const out = PNG.sync.read(fs.readFileSync(baked)), pic = PNG.sync.read(image);
    let sum = 0;
    for (let i = 0; i < 4000; i++) {
      const x = (i * 7919) % out.width, y = (i * 104729) % out.height, o = (y * out.width + x) * 4;
      const px = Math.floor(((x / out.width) * Tile * pic.width) % pic.width), py = Math.floor(((y / out.height) * Tile * pic.height) % pic.height), p = (py * pic.width + px) * 4;
      for (let k = 0; k < 3; k++) sum += Math.abs(out.data[o + k] - pic.data[p + k]);
    }
    check(sum / 12000 < 8, `6. the bake of panel B is ${(sum / 12000).toFixed(1)} of 255 from the picture`);
  } else check(false, "6. the bake could not be drawn");

  // 7. Packed.
  const packed = path.join(projectArg, "packed", "archive", "pc", "mod");
  fs.mkdirSync(packed, { recursive: true });
  const p = await bridge.pack(archive, packed, name);
  check(fs.existsSync(p.archive), `7. packed ${p.files} files into ${p.archive}`);
  fs.writeFileSync(path.join(projectArg, "surface-check.json"), JSON.stringify({ surface: made.surface, panels, archive: p.archive }, null, 2));
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
