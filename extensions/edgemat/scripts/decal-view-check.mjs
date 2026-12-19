// The decal view check (M5 step 4, REDcode #48): mesh decals as renderMaterials sends them to REDcode's 3D view.
// 1. The dumpster (medium_dumpster_a.mesh, look appearance_4): every material on a mesh_decal shader comes with
// decal: true and an alphaMap with clear parts; the patches the look does not show (`off`, chunk_invisible.mi, a
// cut-out) an all-clear alphaMap and no decal; the metal neither. 2. A gradient-recolor decal
// (the graffiti): colors from its strip, not grey. 3. As a picture (RenderOptions.basic): no decal fields.
// 4. bakeDecal on a plain picture: its alpha becomes the alphaMap, a solid one leaves it out. 5. A decal made from a
// picture (meshDecal) on the dumpster's sticker patch, in a scratch project: drawn with the picture's shape.
// 6. A gradient decal's edges: smooth lines, not texel steps (#29).
// Run `npm run build` first. Steps: docs/testing.md, "Decal view check".
//
//   node scripts/decal-view-check.mjs [--save <folder>]   (--save writes each decal's color and alpha PNGs)

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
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
  let sum = 0, clear = 0, sat = 0;
  const n = p.width * p.height;
  for (let i = 0; i < n; i++) {
    const [r, g, b] = [p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]];
    sum += r / 255;
    if (r < 13) clear++;
    if (Math.max(r, g, b) - Math.min(r, g, b) > 40) sat++;
  }
  return { mean: sum / n, clear: clear / n, colored: sat / n, size: `${p.width}x${p.height}` };
};
const pct = (x) => `${Math.round(x * 100)}%`;
const dumpster = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";
// appearance_4 wears both kinds: two gradient-recolor graffiti (z_decals_a, z_decals_f) and a plain sticker (z_decals_e).
const look = "appearance_4";

try {
  const meshes = await core.meshMaterials(bridge, dumpster, look);
  const uses = meshes[0]?.materials ?? [];
  const decals = uses.filter((u) => u.decal).map((u) => u.name);
  const out = await core.renderMaterials(bridge, lib, dir, { mesh: dumpster, materials: uses.map((u) => u.name) }, (l) => console.log(`     ${l}`));
  const lines = [];
  let ok = decals.length > 0;
  for (const u of uses) {
    const m = out[u.name];
    if (!m) continue;
    if (u.decal) {
      const a = m.alphaMap && stats(m.alphaMap);
      // A sticker is mostly solid with clear edges (the NOTICE sticker: about 11% clear); graffiti mostly clear.
      if (!m.decal || !a || a.clear < 0.05) ok = false;
      lines.push(`${u.name} (${path.basename(u.base)}): decal ${m.decal}, alphaMap ${a ? `${a.size}, ${pct(a.clear)} clear` : "none"}`);
      if (save) {
        fs.mkdirSync(save, { recursive: true });
        fs.writeFileSync(path.join(save, `${u.name}.color.png`), m.baseColor);
        if (m.alphaMap) fs.writeFileSync(path.join(save, `${u.name}.alpha.png`), m.alphaMap);
      }
    } else if (u.cutout) {
      // chunk_invisible.mi: a look's unused patches, cut out whole (an all-clear texture, threshold 1).
      const a = m.alphaMap && stats(m.alphaMap);
      if (m.decal || !a || a.clear < 0.99) ok = false;
      lines.push(`${u.name} (${path.basename(u.base)}, cut out at ${u.cutout.threshold}): alphaMap ${a ? `${pct(a.clear)} clear` : "none"}`);
    } else {
      if (m.decal || m.alphaMap) ok = false;
      lines.push(`${u.name} (${path.basename(u.base)}): ${m.decal || m.alphaMap ? "decal fields!" : "solid"}`);
    }
  }
  check(ok, `1 dumpster: ${decals.length} decal materials of ${uses.length}\n       ${lines.join("\n       ")}`);

  const gradient = uses.find((u) => u.decal?.gradient && out[u.name]);
  const gs = gradient && stats(out[gradient.name].baseColor);
  check(!!gs && gs.colored > 0.05, `2 gradient decal ${gradient?.name}: ${gs ? `${pct(gs.colored)} of its color map in color` : "none found"}`);

  const basic = await core.renderMaterials(bridge, lib, dir, { mesh: dumpster, materials: decals }, () => {}, undefined, { basic: true });
  check(Object.values(basic).every((m) => !m.decal && !m.alphaMap), `3 as a picture (basic): ${Object.keys(basic).length} drawn, no decal fields`);

  const pic = { width: 4, height: 4, data: new Uint8Array(64) };
  for (let i = 0; i < 16; i++) pic.data.set([200, 50, 50, i < 8 ? 0 : 255], i * 4);
  const solid = { width: 4, height: 4, data: new Uint8Array(64).fill(255) };
  const b1 = core.bakeDecal(pic, undefined, undefined, undefined, 1);
  const b2 = core.bakeDecal(solid, undefined, undefined, undefined, 1);
  check(!!b1.alpha && b1.alpha.data[0] === 0 && b1.alpha.data[15 * 4] === 255 && !b2.alpha, `4 bakeDecal: half clear gives an alphaMap (0 then 255), solid gives none`);

  // 6. A gradient decal's edges are smooth lines, not texel steps (#29): an 8 x 8 grey with a diagonal edge, a strip
  // red then green. Picked per texel, the edge would sit at 8 places at most; picked from the enlarged grey, each
  // row of the 32 x 32 result moves it.
  const diag = { width: 8, height: 8, data: new Uint8Array(256) };
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) diag.data.set(x + y < 8 ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * 8 + x) * 4);
  const strip = { width: 64, height: 4, data: new Uint8Array(64 * 4 * 4) };
  for (let y = 0; y < 4; y++) for (let x = 0; x < 64; x++) strip.data.set(x < 32 ? [255, 0, 0, 255] : [0, 255, 0, 255], (y * 64 + x) * 4);
  const smooth = core.bakeDecal(diag, strip, undefined, undefined, 1).color;
  const edges = new Set();
  for (let y = 0; y < smooth.height; y++) {
    let x = 0;
    while (x < smooth.width && smooth.data[(y * smooth.width + x) * 4 + 1] < 128) x++;
    edges.add(x);
  }
  check(smooth.width === 32 && edges.size > 16, `6 a gradient decal's edge: ${smooth.width} x ${smooth.height} from 8 x 8, the edge at ${edges.size} places (more than 16: a smooth line)`);

  // 5. A decal from a picture (EDGEmat #23's meshDecal: a red disc on see-through) on the dumpster's sticker patch,
  // in a scratch project's copy of the mesh: drawn as a decal whose alphaMap is the disc's shape.
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-decalview-"));
  const archive = path.join(scratch, "source", "archive");
  fs.mkdirSync(archive, { recursive: true });
  const disc = new PNG({ width: 256, height: 128 });
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) disc.data.set((x - 128) ** 2 + (y - 64) ** 2 < 60 ** 2 ? [220, 30, 30, 255] : [0, 0, 0, 0], (y * 256 + x) * 4);
  const discFile = path.join(scratch, "disc.png");
  fs.writeFileSync(discFile, PNG.sync.write(disc));
  const made = await core.meshDecal(bridge, archive, { from: { picture: discFile }, folder: "edgemat_decalview\\decals", name: "disc" });
  await core.applyMaterial(bridge, archive, dumpster, "z_decals_e", made.mi);
  const own = await core.renderMaterials(bridge, lib, dir, { mesh: path.join(archive, dumpster), materials: ["z_decals_e"] }, () => {});
  const dm = own.z_decals_e;
  const da = dm?.alphaMap && stats(dm.alphaMap);
  // The disc covers pi * 60^2 / (256 * 128), about 35% of the picture: about 65% clear.
  check(!!dm?.decal && !!da && da.clear > 0.55 && da.clear < 0.75, `5 a picture's decal on the sticker patch: decal ${dm?.decal}, alphaMap ${da ? `${da.size}, ${pct(da.clear)} clear (the disc's shape, about 65%)` : "none"}`);
  fs.rmSync(scratch, { recursive: true, force: true });
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
