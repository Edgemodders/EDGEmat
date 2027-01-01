// The make a surface check (design, "Match a picture", T3): a surface made from a picture, in a temporary
// project on a copy of the game's dumpster. 1. A region's piece: found, sized, its painted-in shadow evened out.
// 2. writeSurface: its files, and its default color reads as the picture's. 3. matchPicture says when no surface
// has a region's pattern (planks), and does not for a plain picture. 4. buildFromPicture with `make` puts the
// planks on the part, close to the picture, its files all in `written`; without it a note says the pattern is missing.
// 5. One of two colors made, the other a game surface (the whole picture said to be used). 6. Refused, with nothing written: a region in no large piece,
// and `make` with a picture that repeats. 7. By its path, in a process that has not seen it: on a part, as a layer,
// composed, in a new color. 8. Into another project, with its textures. 9. Only what the part shows of a picture
// is matched: an empty white texture with the part's own pieces painted green is one green. Run `npm run build` first. Steps:
// docs/testing.md, "Make a surface check".
//
//   node scripts/make-surface-check.mjs

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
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

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-make-"));
const project = (name) => {
  for (const d of ["archive", "raw"]) fs.mkdirSync(path.join(scratch, name, "source", d), { recursive: true });
  return path.join(scratch, name, "source", "archive");
};
const archive = project("one"), other = project("two");

/** Six planks that tile, dark gaps between them; `u`, `v` from 0 to 1. */
const plank = (u, v) => {
  const n = Math.floor(v * 6) % 6, at = v * 6 - Math.floor(v * 6);
  if (at < 0.06) return [38, 26, 16];
  const base = [[112, 74, 38], [126, 84, 44], [98, 64, 34], [130, 86, 46], [102, 68, 34], [118, 78, 40]][n];
  const grain = 1 + 0.05 * Math.sin(2 * Math.PI * (at * 9 + 0.15 * Math.sin(2 * Math.PI * (u * 2 + n * 0.3))));
  return base.map((k) => k * grain);
};
const picture = (name, paint, size = 1024) => {
  const png = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) png.data.set([...paint(x / size, y / size).map((k) => Math.max(0, Math.min(255, Math.round(k)))), 255], (y * size + x) * 4);
  const file = path.join(scratch, name);
  fs.writeFileSync(file, PNG.sync.write(png));
  return file;
};
const filesUnder = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length : 0);

const Dumpster = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";
const mesh = "edgemat\\tests\\make\\dumpster.mesh";

try {
  for (const a of [archive, other]) {
    fs.mkdirSync(path.dirname(core.onDisk(a, mesh)), { recursive: true });
    await bridge.extract(Dumpster, core.onDisk(a, mesh));
  }
  const root = JSON.parse((await bridge.fileToJson(core.onDisk(archive, mesh))).json).Data.RootChunk;
  const part = root.materialEntries.map((e) => e.name.$value ?? e.name).find((n) => /masksset/i.test(n));

  // 1. A region's piece: a striped block over the left 60%, darker toward the bottom, flat blue beside it.
  const S = 400, img = { width: S, height: S, data: new Uint8Array(S * S * 4) }, labels = new Int16Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const left = x < S * 0.6, shade = 1 - 0.5 * (y / S), v = (x % 20 < 10 ? 180 : 140) * shade;
    img.data.set(left ? [v, v, v, 255] : [20, 40, 160, 255], (y * S + x) * 4);
    labels[y * S + x] = left ? 0 : 1;
  }
  const piece = core.regionPatch(img, labels, S, S, 0);
  const row = (p, y) => { let s = 0; for (let x = 0; x < p.width; x++) s += p.data[(y * p.width + x) * 4]; return s / p.width; };
  const n = piece?.image.width ?? 0, top = piece && row(piece.image, Math.floor(n * 0.1)), low = piece && row(piece.image, Math.floor(n * 0.9));
  check(piece && Math.abs(piece.share - 0.6) < 0.05 && piece.pure > 0.95, `1. the piece is ${piece?.share.toFixed(2)} of the picture, ${Math.round((piece?.pure ?? 0) * 100)}% its own`);
  const before = (1 - 0.5 * 0.1) / (1 - 0.5 * (0.9 * 0.6 + 0.2));
  check(piece && top / low < 1.15 && top / low > 0.87, `   the shadow over it is evened out: top over bottom ${(top / low).toFixed(2)} (painted about ${before.toFixed(2)})`);
  const stripes = piece && Math.abs(piece.image.data[((n >> 1) * n + 5) * 4] - piece.image.data[((n >> 1) * n + 15) * 4]);
  check(stripes > 20, `   its stripes stay (${stripes} of 255 apart)`);

  // 2. The surface.
  const planks = picture("planks.png", plank);
  const s = await core.writeSurface(bridge, archive, { name: "Old planks", image: fs.readFileSync(planks), shine: "matte", made: { file: planks } });
  const shown = core.describeSurface(s.template).defaultColor;
  check(s.written.length === 4 && s.written.every((f) => fs.existsSync(core.onDisk(archive, f))) && core.isMadeSurface(s.surface), `2. ${s.surface}: ${s.written.length} files`);
  check(/brown/.test(shown?.plain ?? ""), `   its own color reads ${shown?.plain} (${shown?.hex})`);
  const again = await core.writeSurface(bridge, archive, { name: "Old planks", image: fs.readFileSync(planks), shine: "matte" });
  check(again.existed && !again.written.length, "   the same picture again writes nothing");

  // 3. What the match says.
  const plainPic = picture("plain.png", () => [150, 40, 34], 512);
  const m = await core.matchPicture(bridge, lib, dir, { file: planks, regions: 1 }), mp = await core.matchPicture(bridge, lib, dir, { file: plainPic });
  check(m.regions[0].ownPattern === true, `3. planks: no surface has the pattern (nearest ${m.regions[0].candidates[0].title})`);
  check(!mp.regions.some((r) => r.ownPattern), `   a plain red: a game surface does (${mp.regions[0].candidates[0].title})`);

  // 4. The planks on the part.
  const plainBuild = await core.buildFromPicture(bridge, lib, dir, archive, { file: planks, mesh, part, onPart: true, regions: 1 });
  check(plainBuild.notes.some((x) => /pattern is missing/.test(x)), `4. without make: ${path.win32.basename(plainBuild.layerList[0].surface)}, and a note says the pattern is missing`);
  const built = await core.buildFromPicture(bridge, lib, dir, archive, { file: planks, mesh, part, onPart: true, regions: 1, choices: [{ region: 1, make: true }], roughness: 0.8 });
  check(built.layerList[0].made && built.difference.overall < 0.02, `   with make: ${path.win32.basename(built.layerList[0].surface)}, ${built.difference.overall} from the picture (${plainBuild.difference.overall} without)`);
  const textures = built.written.filter((f) => /made\\edgemat/.test(f));
  check(textures.length === 4 && built.written.every((f) => fs.existsSync(core.onDisk(archive, f))), `   written lists the surface and its textures (${textures.length}), all there`);
  const layer = (await core.readSetup(bridge, { file: core.onDisk(archive, built.setup) })).layers[0];
  check(layer.roughLevelsOut === "rough_80" && Math.abs(layer.matTile - 1) < 0.1, `   roughness ${layer.roughLevelsOut}, tiling ${layer.matTile}`);

  // 5. Two colors: the planks made, the red a game surface.
  const two = picture("two.png", (u, v) => (u < 0.5 ? plank(u * 2, v) : [150, 40, 34]));
  const all = picture("all.png", () => [255, 255, 255], 64);
  const mt = await core.matchPicture(bridge, lib, dir, { file: two, regions: 2, used: all });
  const wood = mt.regions.find((r) => /brown/.test(r.color.plain));
  const both = wood && await core.buildFromPicture(bridge, lib, dir, archive, { file: two, used: all, mesh, part, onPart: true, regions: 2, choices: [{ region: wood.index + 1, make: true }] });
  const madeLayer = both?.layerList.find((l) => l.made);
  check(both?.layerList.length === 2 && madeLayer?.region === wood.index + 1, `5. ${both?.layerList.map((l) => `${path.win32.basename(l.surface)}${l.made ? " (made)" : ""}`).join(" and ")}, ${both?.difference.overall} from the picture`);
  const mine = (await core.readSetup(bridge, { file: core.onDisk(archive, both.setup) })).layers[madeLayer.index];
  check(mine.matTile > 1.8 && mine.matTile < 2.6, `   the made one repeats ${mine.matTile} times, so its planks keep their size`);

  // 6. Refused, nothing written.
  const files = filesUnder(path.join(scratch, "one"));
  const specks = picture("specks.png", (u, v) => ((Math.floor(u * 64) + Math.floor(v * 64)) % 2 ? [200, 190, 60] : [20, 40, 160]));
  const refused = await core.buildFromPicture(bridge, lib, dir, archive, { file: specks, mesh, part, onPart: true, choices: [{ region: 1, make: true }, { region: 2, make: true }] }).then(() => "accepted!", (e) => e.message);
  check(/no piece of the picture large enough/.test(refused), `6. ${refused}`);
  const tiled = await core.buildFromPicture(bridge, lib, dir, archive, { file: planks, mesh, part, onPart: true, layout: "tile", choices: [{ region: 1, make: true }] }).then(() => "accepted!", (e) => e.message);
  check(/repeats cannot be made/.test(tiled), `   ${tiled}`);
  check(filesUnder(path.join(scratch, "one")) === files, "   nothing was written");

  // 7. By its path, as a fresh process would.
  core.dropOwnTemplate(s.surface);
  const used = await core.useSurface(bridge, lib, archive, mesh, part, { surface: s.surface, tile: 2 }, undefined, dir);
  check(used.surface?.path === s.surface && used.written.filter((f) => /old_planks/.test(f)).length === 4, `7. on a part: ${used.color}, ${used.written.length} files`);
  core.dropOwnTemplate(s.surface);
  const composed = await core.composeMaterial(bridge, lib, dir, archive, path.join(scratch, "one", "source", "raw"), { mesh, part, onPart: true, base: { surface: lib.templates[0].path }, layers: [{ surface: s.surface, coverage: "all" }] });
  check(composed.layerList[1].surface === s.surface && composed.written.filter((f) => /old_planks/.test(f)).length === 4, `   composed over ${path.win32.basename(composed.layerList[0].surface)}`);
  const tinted = await core.useSurface(bridge, lib, archive, mesh, part, { surface: s.surface, color: "#2f5c3a", newColor: true }, undefined, dir);
  check(/^edgemat_/.test(tinted.color) && tinted.surface?.path === s.surface, `   a new color on it: ${tinted.color}, in the same file`);

  // 8. Into another project.
  const brought = await core.bringSurface(bridge, archive, other, s.surface);
  core.dropOwnTemplate(s.surface);
  const there = await core.madeSurfaces(bridge, other);
  check(brought.length === 4 && there.length === 1 && /brown/.test(core.describeSurface(there[0]).colors.find((c) => c.name === core.AsPicture)?.plain ?? ""), `8. in another project: ${brought.length} files, listed as ${there[0]?.title}`);

  // 9. Only what the part shows.
  const uvs = await core.partUsed(bridge, dir, archive, mesh, part);
  const um = PNG.sync.read(fs.readFileSync(uvs.file));
  const atlas = picture("atlas.png", (u, v) => (um.data[(Math.floor(v * um.height) * um.width + Math.floor(u * um.width)) * 4] ? [40, 96, 52] : [255, 255, 255]));
  const green = await core.buildFromPicture(bridge, lib, dir, archive, { file: atlas, mesh, part, onPart: true });
  check(uvs.share > 0.02 && uvs.share < 0.9 && green.match.regions.length === 1 && /green/.test(green.match.regions[0].color.plain) && green.notes.some((x) => /^The part shows/.test(x)), `9. the part shows ${Math.round(uvs.share * 100)}% of the texture; matched: ${green.match.regions.map((r) => `${r.color.plain} ${Math.round(r.share * 100)}%`).join(", ")}, ${green.difference.overall} from it`);
  const fit = await core.partFit(bridge, dir, archive, mesh, part);
  check(fit.used === uvs.file && fit.tile > 0, `   read for a match of its own too: tiling ${fit.tile}`);
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
  fs.rmSync(scratch, { recursive: true, force: true });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
