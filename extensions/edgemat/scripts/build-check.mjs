// The build check (design, "Match a picture", T2 Build): a part's layered material made from a picture of
// its texture. The known answer: the game dumpster's body, its own layered material baked as View
// in 3D draws it (a picture in the mesh's UV space, as a Tripo texture is), then built back from that
// picture onto a copy of the mesh. 1. The build writes the mask set, the setup, its .mi and the part's
// entry, one layer per region. 2. Its bake is close to the picture (mean OKLab distance under 0.1 overall).
// 3. The setup opens in the setup editor's reader with the mask set and as many layers as regions, each
// showing. 4. The comparison picture (the picture beside the bake) is written. 5. A choice for region 1 is
// kept. 6. With three tries, no region comes out farther than with the best alone, and the files are the kept build's.
// 7. A picture that repeats is scattered by microblends. 8. No raised shapes the picture lacks; the part's size is read.
// 9. Words for one region name its surface, the others keep theirs. 10. A flat part of one color, with its own normal map:
// compared, its color almost exact and no bumps added, and the same when its choice is built again (EDGEmat #31).
// 11. Regions given by the caller (EDGEmat #32): the clean paint, rust as wear over it, a drawing left out. Run `npm run build` first. Steps: docs/testing.md, "Build check".
//
//   node scripts/build-check.mjs [--keep]
//   node scripts/build-check.mjs --picture <file> [--words <w>] [--given <json of regions>]   builds that picture onto the dumpster's body and prints the answer

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const keep = process.argv.includes("--keep");
const argOf = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);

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
const nameOf = (v) => (v && typeof v === "object" ? v.$value : v);
let last = "";
const progress = (m, d, t) => {
  if (t && d % 50 !== 0 && d !== t) return;
  const line = t ? `${m} ${d}/${t}` : m;
  if (line !== last) console.log(`     ${line}`);
  last = line;
};

// The dumpster: its body is green paint with rust, so its picture has more than one region.
const ac = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";
const mesh = "edgemat\\tests\\build\\dumpster_built.mesh";
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-build-"));
const archive = path.join(scratch, "source", "archive");
for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(scratch, "source", d), { recursive: true });

try {
  fs.mkdirSync(path.dirname(core.onDisk(archive, mesh)), { recursive: true });
  await bridge.extract(ac, core.onDisk(archive, mesh));
  const meshJson = JSON.parse((await bridge.fileToJson(core.onDisk(archive, mesh))).json).Data.RootChunk;
  const body = meshJson.materialEntries.map((e) => nameOf(e.name)).find((n) => /masksset/i.test(n));

  // The picture: the body's own material, baked in its UV space.
  let picture = argOf("--picture") ? path.resolve(argOf("--picture")) : undefined;
  if (!picture) {
    const looks = await core.meshMaterials(bridge, ac);
    const use = looks.flatMap((l) => l.materials).find((m) => m.name === body && m.setup);
    if (!use) throw new Error(`no layered material named ${body} on ${ac}`);
    await core.loadSurfaceTextures(bridge, lib, dir, (await core.readSetup(bridge, { gamePath: use.setup })).layers.map((l) => l.material));
    const opened = await core.openSetup(bridge, lib, dir, { gamePath: use.setup }, use.mask);
    picture = core.bakeColor(opened, lib, dir);
    if (!picture) throw new Error("the body's own material could not be baked");
    console.log(`     the picture: ${use.setup} baked (${opened.info.layers.length} layers), ${picture}`);
  }

  const r = await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, words: argOf("--words"), normal: argOf("--normal"), used: argOf("--used"), given: argOf("--given") && JSON.parse(fs.readFileSync(argOf("--given"), "utf8")), tries: argOf("--picture") ? 2 : 1, mesh, part: body, onPart: true }, undefined, progress);
  for (const l of r.layerList) console.log(`     layer ${l.index}: region ${l.region} (${Math.round(l.share * 100)}%), ${l.surface} in ${l.color}${l.newColor ? " (a new color)" : ""}`);
  for (const n of r.notes) console.log(`     note: ${n}`);
  if (r.difference) console.log(`     difference: ${r.difference.overall} overall; ${r.difference.regions.map((x) => `region ${x.region} ${x.distance}, color ${x.color}${x.bumps ? `, bumps ${JSON.stringify(x.bumps)}` : ""}`).join("; ")}`);
  console.log(`     compare: ${r.compare}`);
  if (argOf("--picture")) process.exit(0);

  // 1. Written.
  const files = [r.mask, r.setup, r.mi, mesh];
  check(files.every((f) => fs.existsSync(core.onDisk(archive, f))) && r.layerList.length === r.match.regions.length,
    `1. written: the mask set, the setup, its .mi and the mesh; ${r.layerList.length} layers for ${r.match.regions.length} regions`);
  // 2. Close to the picture.
  check(!!r.difference && r.difference.overall < 0.1, `2. the bake against the picture: ${r.difference?.overall} mean OKLab distance (under 0.1)`);
  // 3. Opens with its mask set, every layer showing.
  const opened = await core.openSetup(bridge, lib, dir, { file: core.onDisk(archive, r.setup) }, r.mask);
  check(!!opened.masks && opened.info.layers.length === r.layerList.length && opened.info.layers.every((l) => l.shown),
    `3. the setup opens with its mask set (${opened.masks ? "found" : "missing"}), ${opened.info.layers.length} layers, ${opened.info.layers.filter((l) => l.shown).length} showing`);
  // 4. The comparison.
  check(!!r.compare && fs.existsSync(r.compare), `4. the picture beside its bake: ${r.compare}`);
  // 5. A choice kept.
  const other = r.match.regions[0].candidates[1];
  if (other) {
    const r2 = await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, mesh, part: body, onPart: true, choices: [{ region: 1, surface: other.surface }] }, undefined, () => undefined);
    const layer0 = (await core.readSetup(bridge, { file: core.onDisk(archive, r2.setup) })).layers[0].material;
    check(r2.layerList[0].surface.replace(/\\edgemat\\([^\\]+)$/i, "\\$1").toLowerCase() === other.surface.toLowerCase() && layer0.toLowerCase().includes(path.win32.basename(other.surface, ".mltemplate").toLowerCase()),
      `5. region 1 on the second choice, ${other.title}: layer 0 reads ${layer0}`);
  } else check(false, "5. region 1 has no second candidate");
  // 6. The search: with three tries a region far from the picture tries its next candidates; none comes out
  // farther than with the best alone, and the files on disk are the kept build's.
  const copies = () => fs.readdirSync(archive, { recursive: true }).map((p) => String(p).replace(/\//g, "\\").toLowerCase()).filter((p) => /\\edgemat\\[^\\]+\.mltemplate$/.test(p));
  const copiesBefore = new Set(copies());
  const r3 = await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, mesh, part: body, onPart: true, tries: 3 }, undefined, () => undefined);
  const before = r.difference?.regions ?? [], after = r3.difference?.regions ?? [];
  const noWorse = after.every((a, i) => a.distance <= (before[i]?.distance ?? Infinity) + 0.002);
  const onDisk = (await core.readSetup(bridge, { file: core.onDisk(archive, r3.setup) })).layers.map((l) => path.win32.basename(l.material, ".mltemplate").toLowerCase());
  const kept = r3.layerList.map((l) => path.win32.basename(l.surface, ".mltemplate").toLowerCase());
  const tried = r3.notes.find((n) => n.startsWith("Tried other surfaces"));
  console.log(`     ${tried ?? "no region over 0.06: nothing tried"}`);
  check(noWorse && JSON.stringify(onDisk) === JSON.stringify(kept),
    `6. three tries: ${after.map((a) => `region ${a.region} ${a.distance}`).join(", ")} (with the best alone ${before.map((b) => b.distance).join(", ")}); the setup on disk is the kept build's`);
  const keptPaths = new Set(r3.layerList.map((l) => l.surface.toLowerCase())), left = copies().filter((p) => !copiesBefore.has(p) && !keptPaths.has(p));
  check(!left.length, `6. no surface copy left from a try that was not kept${left.length ? `: ${left.join(", ")}` : ` (${copies().length} in the project, ${copiesBefore.size} before)`}`);
  // 7. A picture that repeats: the layers above the base scattered by microblends, as Compose does.
  const r4 = await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, mesh, part: body, onPart: true, layout: "tile" }, undefined, () => undefined);
  const opened4 = await core.openSetup(bridge, lib, dir, { file: core.onDisk(archive, r4.setup) }, r4.mask);
  const mbs = r4.layerList.slice(1).map((l) => l.microblend);
  console.log(`     tile: ${r4.layerList.map((l) => `${path.win32.basename(l.surface, ".mltemplate")} ${Math.round(l.share * 100)}%${l.microblend ? ` by ${path.win32.basename(l.microblend, ".xbm")}` : ""}`).join(" · ")}`);
  check(mbs.length === r4.layerList.length - 1 && mbs.every((m) => m && !/default/i.test(m)) && opened4.info.layers.length === r4.layerList.length && opened4.setup.layers.slice(1).every((l, i) => l.microblend.toLowerCase() === mbs[i].toLowerCase()) && !r4.difference,
    `7. a picture that repeats: ${r4.layerList.length} layers, each above the base scattered by a microblend; not compared with the picture`);
  // 8. Relief and size (seen in the game, 2026-12-22): on painted metal no layer takes a surface with raised
  // shapes the picture does not have (studs), and the part's size is read though only a later look wears it.
  const r5 = await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, words: "metal painted", mesh, part: body, onPart: true, tries: 3 }, undefined, () => undefined);
  const reliefs = r5.layerList.map((l) => r5.match.regions[l.region - 1].candidates.find((c) => c.surface.toLowerCase() === l.surface.replace(/\\edgemat\\([^\\]+)$/i, "\\$1").toLowerCase()));
  check(reliefs.every((c) => c && c.relief < 0.06) && !r5.layerList.some((l) => /stud|corrugated/.test(l.surface)) && r5.notes.some((n) => /the part spans about/.test(n)),
    `8. metal painted: ${reliefs.map((c) => `${c?.title} (relief ${c?.relief})`).join(", ")}; ${r5.difference?.overall} from the picture; ${r5.notes.find((n) => /^Tiling|Tiling \d/.test(n))}`);
  // 9. Words for one region: the brown of the painted metal is rust, the others stay painted.
  const brown = r5.match.regions.find((x) => /brown/.test(x.color.plain) && x.index > 0);
  const r6 = brown && await core.buildFromPicture(bridge, lib, dir, archive, { file: picture, words: "metal painted", regionWords: [{ region: brown.index + 1, words: "rust" }], mesh, part: body, onPart: true, tries: 3 }, undefined, () => undefined);
  check(!!r6 && r6.layerList.every((l) => (l.region === brown.index + 1 ? /rust/i : /painted/i).test(l.surface)),
    `9. rust for region ${brown ? brown.index + 1 : "?"} (${brown?.color.plain}): ${r6?.layerList.map((l) => path.win32.basename(l.surface, ".mltemplate")).join(", ")}; ${r6?.difference?.overall} from the picture`);
  // 10. A flat part in a color no preset is (a cool dark grey), with its own flat normal map.
  {
    const { PNG } = require("pngjs");
    const plain = (name, rgb) => {
      const img = new PNG({ width: 512, height: 512 });
      for (let i = 0; i < 512 * 512; i++) img.data.set([...rgb, 255], i * 4);
      const f = path.join(scratch, name);
      fs.writeFileSync(f, PNG.sync.write(img));
      return f;
    };
    const flat = { file: plain("grey.png", [0x31, 0x36, 0x3b]), normal: plain("flat.png", [128, 128, 255]), words: "metal paint plastic", mesh, part: body, onPart: true };
    const a = await core.buildFromPicture(bridge, lib, dir, archive, { ...flat, tries: 2 }, undefined, () => undefined);
    const good = (d) => !!d && d.regions[0].color <= 0.006 && d.regions[0].bumps.added < 0.6;
    const l = a.layerList[0], c = a.match.regions[0].candidates.find((x) => x.surface.toLowerCase() === l.surface.replace(/\\edgemat\\([^\\]+)$/i, "\\$1").toLowerCase());
    check(a.layerList.length === 1 && good(a.difference), `10. a flat part of one color: ${path.win32.basename(l.surface, ".mltemplate")} in ${l.color}, ${JSON.stringify(a.difference?.regions[0])}`);
    const b = await core.buildFromPicture(bridge, lib, dir, archive, { ...flat, choices: [{ region: 1, surface: c.surface, color: "#31363b", ...(c.bumps ? { bumps: c.bumps.name } : {}) }] }, undefined, () => undefined);
    check(good(b.difference) && b.layerList[0].surface === l.surface && b.layerList[0].color === l.color, `10. its choice built again: ${b.layerList[0].color}, ${JSON.stringify(b.difference?.regions[0])}`);
    // A surface the match did not list, with no bumps named: its bumps go to the part's all the same.
    const other = lib.templates.find((t) => t.name === "enameled_hq_01_30");
    const e = await core.buildFromPicture(bridge, lib, dir, archive, { ...flat, choices: [{ region: 1, surface: other.path }] }, undefined, () => undefined);
    check(good(e.difference), `10. enameled hq chosen instead: ${e.layerList[0].color}, ${JSON.stringify(e.difference?.regions[0])}`);
  }
  // 11. The same grey with rust painted over a fifth of it, fading at its edge, and pink lettering that no mask covers.
  {
    const { PNG } = require("pngjs");
    const S = 512, image = (name, at) => {
      const img = new PNG({ width: S, height: S });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) img.data.set([...at(x, y), 255], (y * S + x) * 4);
      const f = path.join(scratch, name);
      fs.writeFileSync(f, PNG.sync.write(img));
      return f;
    };
    const grey = [0x31, 0x36, 0x3b], rusts = [[0x7a, 0x45, 0x26], [0x5c, 0x33, 0x20], [0x94, 0x5a, 0x2c]];
    const share = (x, y) => Math.max(0, Math.min(1, (130 - Math.hypot(x - 180, y - 200)) / 16 + 0.5));
    const pink = (x, y) => x > 380 && x < 470 && y > 60 && y < 460;
    const rustAt = (x, y) => rusts[(Math.floor(x / 9) * 7 + Math.floor(y / 7) * 5) % 3];
    const file = image("dirty.png", (x, y) => (pink(x, y) ? [0xff, 0x50, 0xa0] : grey.map((g, k) => Math.round(g + (rustAt(x, y)[k] - g) * share(x, y)))));
    const rust = image("rust-mask.png", (x, y) => Array(3).fill(Math.round(share(x, y) * 255)));
    const clean = image("paint-mask.png", (x, y) => Array(3).fill(pink(x, y) ? 0 : Math.round((1 - share(x, y)) * 255)));
    const ask = { file, normal: image("flat-512.png", () => [128, 128, 255]), words: "metal paint plastic", mesh, part: body, onPart: true, given: [{ mask: clean }, { mask: rust, words: "rust", kind: "wear" }] };
    const a = await core.buildFromPicture(bridge, lib, dir, archive, { ...ask, tries: 2 }, undefined, () => undefined);
    const [base, wear] = a.match.regions, d = a.difference?.regions ?? [], name = (l) => path.win32.basename(l.surface, ".mltemplate");
    console.log(`     given: ${a.layerList.map((l) => `${name(l)} in ${l.color}`).join(", ")}; ${JSON.stringify(d)}; ${a.compare}`);
    check(a.layerList.length === 2 && base.color.hex === "#31363b" && d[0]?.color <= 0.006 && d[0].bumps.added < 0.6, `11. the base from its own mask: ${base.color.hex}, ${JSON.stringify(d[0])}`);
    check(/rust/.test(name(a.layerList[1])) && wear.kind === "wear" && !wear.bumps && !wear.candidates[0].bumps && d[1]?.color < 0.1, `11. rust where it was painted: ${wear.candidates.map((c) => c.title).join(", ")}; ${JSON.stringify(d[1])}`);
    const o = await core.openSetup(bridge, lib, dir, { file: core.onDisk(archive, a.setup) }, a.mask);
    const m = PNG.sync.read(fs.readFileSync(o.masks.files[1])), at = (x, y) => m.data[(Math.floor((y * m.height) / S) * m.width + Math.floor((x * m.width) / S)) * 4];
    check(at(180, 200) > 240 && at(425, 260) < 15 && at(310, 200) > 60 && at(310, 200) < 200, `11. the rust layer's mask: ${at(180, 200)} inside, ${at(310, 200)} at its fading edge, ${at(425, 260)} on the lettering`);
    const surfaceOf = (l) => l.surface.replace(/\\edgemat\\([^\\]+)$/i, "\\$1");
    const b = await core.buildFromPicture(bridge, lib, dir, archive, { ...ask, choices: a.layerList.map((l, i) => ({ region: i + 1, surface: surfaceOf(l), color: l.newColor ? a.match.regions[i].color.hex : l.color })) }, undefined, () => undefined);
    check(JSON.stringify(b.layerList) === JSON.stringify(a.layerList), `11. its choices built again: ${b.layerList.map((l) => `${name(l)} in ${l.color}`).join(", ")}`);
  }
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
if (keep) console.log(`scratch project: ${scratch}`);
else fs.rmSync(scratch, { recursive: true, force: true });
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
