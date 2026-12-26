// The decal check (EDGEmat #23, for EDGEfab's decals): mesh decal materials written into a scratch project
// through EDGEmat's core (`meshDecal` in decal.ts), as the API and mat_mesh_decal run it.
// 1. A picture: a PNG with see-through, imported as a texture, on mesh_decal.mt. 2. A world graffiti on
// decal_gradientmap_recolor.mt: mesh_decal_gradientmap_recolor.mt with its three textures. 3. A letter cut from
// an atlas by SubRegion: mesh_decal.mt with a UV offset and scale, the letter's size. 4. A quarter of a
// guideline by SubUVx. 5. A glowing graffiti on decal_emissive_color.mt: mesh_decal_emissive.mt, Emissive as
// DiffuseTexture. 6. A mesh decal already: named as the base. 7. A road marking: refused. 8. A glitching tarot
// card (.mi on .mi on decal_glitch.mt): the chain followed. 9. The same name again: the same file, written over.
// 10. A texture used as a mask (#33): the recolor shader with the game's see-through strip. 11. World decals are
// shown in full (the mesh shaders' own default is not at all). 12. A mask decal's picture for View in 3D.
// Run `npm run build` first. Steps: docs/testing.md, "Decal check".
//
//   node scripts/decal-check.mjs [<scratch folder>]
//
// The scratch folder (default: a new one in the system's temp folder) gets a source\archive; nothing else is touched.

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

const scratch = path.resolve(process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-decal-")));
const archive = path.join(scratch, "source", "archive");
fs.mkdirSync(archive, { recursive: true });

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${game ? "REDbridge.exe not found" : "no game folder found"}`);
  process.exit(1);
}
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const folder = "edgemat_decalcheck\\decals";
const miRoot = async (mi) => JSON.parse((await bridge.fileToJson(path.join(archive, mi))).json).Data.RootChunk;
const base = (root) => String(root.baseMaterial?.DepotPath?.$value ?? "");
const names = (root) => (root.values ?? []).map((v) => Object.keys(v).find((k) => k !== "$type"));
const val = (root, n) => {
  const v = (root.values ?? []).find((x) => n in x);
  return v ? v[n] : undefined;
};
const near = (a, b) => Math.abs(Number(a) - b) < 0.002;

try {
  // 1. A picture: a red disc on see-through, 256 by 128.
  const png = new PNG({ width: 256, height: 128 });
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4, inside = (x - 128) ** 2 + (y - 64) ** 2 < 60 ** 2;
    png.data.set(inside ? [220, 30, 30, 255] : [0, 0, 0, 0], i);
  }
  const pic = path.join(scratch, "sticker.png");
  fs.writeFileSync(pic, PNG.sync.write(png));
  const r1 = await core.meshDecal(bridge, archive, { from: { picture: pic }, folder, name: "sticker" });
  const m1 = await miRoot(r1.mi);
  check(
    r1.width === 256 && r1.height === 128 && base(m1) === core.MeshDecal && String(val(m1, "DiffuseTexture")?.DepotPath?.$value) === `${folder}\\sticker_d.xbm` && fs.existsSync(path.join(archive, folder, "sticker_d.xbm")),
    `1 picture: ${r1.mi} on ${path.basename(base(m1))}, ${r1.width} by ${r1.height}, texture ${r1.written[0]}`,
  );

  // 2. A world graffiti on decal_gradientmap_recolor.mt.
  const r2 = await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\graffiti\\valentinos\\valentinos_dec_v13.mi" }, folder, name: "graffiti" });
  const m2 = await miRoot(r2.mi);
  check(
    /mesh_decal_gradientmap_recolor\.mt$/.test(base(m2)) && ["DiffuseTexture", "GradientMap", "MaskTexture"].every((n) => names(m2).includes(n)) && r2.width > 1,
    `2 graffiti: ${path.basename(base(m2))}, values ${names(m2).join(" ")}, ${r2.width} by ${r2.height}`,
  );

  // 3. A letter cut from an atlas by SubRegion (X 146, Y 326, Z 146 wide, W 171 high).
  const r3 = await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\lettering\\entropy\\entropy_01_letter_l_white.mi" }, folder, name: "letter" });
  const m3 = await miRoot(r3.mi);
  check(
    base(m3) === core.MeshDecal && r3.width === 146 && r3.height === 171 && val(m3, "UVScaleX") > 0 && val(m3, "UVScaleX") < 1 && !names(m3).includes("SubRegion"),
    `3 atlas letter: ${r3.width} by ${r3.height}, UV offset ${val(m3, "UVOffsetX")?.toFixed?.(3)}, ${val(m3, "UVOffsetY")?.toFixed?.(3)}, scale ${val(m3, "UVScaleX")?.toFixed?.(3)}, ${val(m3, "UVScaleY")?.toFixed?.(3)}`,
  );

  // 4. A quarter of a guideline by SubUVx 4 (frame 0).
  const r4 = await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\megabuiding\\guidelines\\mb_a_guideline_a_r_line_a_quarter - copy.mi" }, folder, name: "guideline" });
  const m4 = await miRoot(r4.mi);
  check(near(val(m4, "UVScaleX"), 0.25) && near(val(m4, "UVScaleY"), 1) && near(val(m4, "UVOffsetX"), 0), `4 SubUVx 4: scale ${val(m4, "UVScaleX")}, ${val(m4, "UVScaleY")}; notes: ${r4.notes.length}`);

  // 5. A glowing graffiti on decal_emissive_color.mt.
  const r5 = await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\graffiti\\voodoo_boys\\voodoo_boys_dec_v9_emissive_b.mi" }, folder, name: "glow" });
  const m5 = await miRoot(r5.mi);
  check(
    /mesh_decal_emissive\.mt$/.test(base(m5)) && names(m5).includes("DiffuseTexture") && names(m5).includes("DiffuseColor") && names(m5).includes("EmissiveEV") && !names(m5).includes("Emissive"),
    `5 glow: ${path.basename(base(m5))}, values ${names(m5).join(" ")}`,
  );

  // 6. A mesh decal already.
  const dumpster = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\z_decals_bigguylying.mi";
  const r6 = await core.meshDecal(bridge, archive, { from: { mi: dumpster }, folder, name: "dumpster" });
  const m6 = await miRoot(r6.mi);
  check(base(m6) === dumpster && names(m6).length === 0 && /mesh_decal_gradientmap_recolor/.test(r6.shader), `6 mesh decal: based on ${path.basename(base(m6))}, shader ${path.basename(r6.shader)}, ${r6.width} by ${r6.height}`);

  // 7. A road marking: refused.
  let refused = "";
  try {
    await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\road_markings\\materials\\road_markings_yellow_old.mi" }, folder, name: "road" });
  } catch (e) {
    refused = e.message;
  }
  check(/no mesh decal matches/.test(refused) && !fs.existsSync(path.join(archive, folder, "road.mi")), `7 road marking refused: ${refused.slice(0, 110)}`);

  // 8. A glitching tarot card: .mi on .mi on decal_glitch.mt.
  const r8 = await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\graffiti\\tarot\\king_of_cups_glitch.mi" }, folder, name: "tarot" });
  const m8 = await miRoot(r8.mi);
  check(/mesh_decal_gradientmap_recolor\.mt$/.test(base(m8)) && names(m8).includes("DiffuseTexture") && !names(m8).some((n) => /^Glitch/.test(n)), `8 chain: ${path.basename(base(m8))}, values ${names(m8).join(" ")}`);

  // 9. The same name again.
  const before = fs.readdirSync(path.join(archive, folder)).length;
  const r9 = await core.meshDecal(bridge, archive, { from: { mi: "base\\surfaces\\textures\\decals\\graffiti\\valentinos\\valentinos_dec_v13.mi" }, folder, name: "graffiti" });
  check(r9.mi === r2.mi && fs.readdirSync(path.join(archive, folder)).length === before, `9 same name: ${before} files before and after`);

  // 10. A mask under a color: the recolor shader with the game's see-through strip, shown in full, and drawn so.
  const strip = "base\\surfaces\\textures\\decals\\gradients\\gradient_white_a_g.xbm";
  for (const [name, mi, color] of [
    ["mask_white", "base\\surfaces\\textures\\decals\\graffiti\\tyger_claws\\tyger_claws_29_white.mi", undefined],
    ["mask_grey", "base\\surfaces\\textures\\decals\\megabuilding_numbers\\megabuilding_type_0.mi", 210],
  ]) {
    const r = await core.meshDecal(bridge, archive, { from: { mi }, folder, name });
    const m = await miRoot(r.mi);
    check(
      /mesh_decal_gradientmap_recolor\.mt$/.test(base(m)) && String(val(m, "GradientMap")?.DepotPath?.$value) === strip && val(m, "DiffuseAlpha") === 1 && val(m, "DiffuseColor")?.Red === color && r.width > 1,
      `10 mask ${name}: ${path.basename(base(m))}, values ${names(m).join(" ")}, ${r.width} by ${r.height}`,
    );
  }

  // 11. Every world decal shows in full, as its shader does; a mask cut from an atlas says it will not show right.
  check(
    [m2, m3, m5, m8].every((m) => val(m, "DiffuseAlpha") === 1) && val(m4, "NormalAlpha") === 1 && val(m4, "RoughnessMetalnessAlpha") === 1 && r4.notes.some((n) => /grey rectangle/.test(n)),
    `11 shown in full: DiffuseAlpha ${[m2, m3, m5, m8].map((m) => val(m, "DiffuseAlpha")).join(", ")}; the guideline's bumps ${val(m4, "NormalAlpha")}, shine ${val(m4, "RoughnessMetalnessAlpha")}`,
  );

  // 12. View in 3D's picture of a mask decal: its color everywhere, the see-through from the grey.
  const px = (w, h, rows) => ({ width: w, height: h, data: Uint8Array.from(rows.flat()) });
  const drawn = core.bakeDecal(px(2, 1, [[0, 0, 0, 255], [255, 255, 255, 255]]), px(2, 1, [[255, 255, 255, 0], [255, 255, 255, 255]]), undefined, [230, 220, 20], 1);
  const last = drawn.color.data.length - 4;
  check(drawn.color.data[last] === 230 && drawn.color.data[last + 2] === 20 && drawn.alpha.data[0] === 0 && drawn.alpha.data[last] === 255, `12 drawn: color ${[...drawn.color.data.slice(last, last + 3)].join(", ")}, see-through ${drawn.alpha.data[0]} to ${drawn.alpha.data[last]}`);
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : `PASS (scratch: ${scratch})`);
process.exit(failed ? 1 : 0);
