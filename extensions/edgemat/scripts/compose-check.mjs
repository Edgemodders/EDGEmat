// The compose check (design, "Compose a material"): a whole layered material from a recipe in words, on a part
// of a prop, with no painted mask: each layer's mask is one flat value, and its microblend places it.
// 1. Coverage words as shares; maskForShare on a ramp microblend gives back the share asked. 2. composeMaterial on
// a copy of the game's air conditioner's body: beige painted iron (a new color: the surface has none), light rust
// through scratches_and_flakes_a, dirt patches through dirt_stains, as the appearance "beige_weathered": the
// .mlmask is made, each layer's cut lets through about the share asked, the beige copy is written. 3. The setup
// opens with that mask, and each upper layer's share of the part is about what was asked (less where the
// layers above take it). 4. View in 3D's bake of the new appearance: warm and light where the base shows, not
// flat. 5. A partial coverage with no microblend is refused with a plain message. Without --project: 6. the same
// recipe on the part itself (onPart), twice, adds no look and no entry. 7. useSurface with newColor puts the exact
// color on a copy of the surface, and takes the composed mask away. 8. A name and onPart together, or neither: refused.
// 9. No flat mask stays in source\raw, and source\archive holds only files the calls listed in `written`.
// 10. A texture written into the same project imports.
// Run `npm run build` first. Steps: docs/testing.md, "Compose check".
//
//   node scripts/compose-check.mjs [--project <folder>] [--long]
//     --project: into that project, packed, for the game. --long: in a scratch folder so deep that every path
//     passes 260 characters, where WolvenKit's image reader stops (EDGEweb's CM4, 2026-12-20).

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const projectArg = process.argv.includes("--project") ? path.resolve(process.argv[process.argv.indexOf("--project") + 1]) : undefined;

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
const pct = (v) => `${Math.round(v * 100)}%`;
const nameOf = (v) => (v && typeof v === "object" ? v.$value : v);

const scratch = projectArg ?? fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-compose-"));
const root = process.argv.includes("--long") && !projectArg ? path.join(scratch, ...Array(5).fill("a_folder_name_of_fifty_characters_for_a_long_path_")) : scratch;
const archive = path.join(root, "source", "archive"), raw = path.join(root, "source", "raw");
for (const d of [archive, raw, path.join(root, "source", "resources")]) fs.mkdirSync(d, { recursive: true });
if (projectArg) {
  const name = path.basename(projectArg);
  const proj = path.join(projectArg, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);
}
const ac = "base\\environment\\decoration\\electronics\\appliances\\rich_airconditioner\\rich_airconditioner_a.mesh";
// At a path of its own, so nothing of the game's is replaced.
const mesh = "edgemat\\tests\\compose\\airconditioner_composed.mesh";

try {
  // 1. Words and shares.
  const words = ["all", "most", "half", "patches", "light wear", "scratches", "specks", "30%", "0.2"].map((w) => `${w} ${core.coverageShare(w)}`);
  const ramp = { size: 64, alpha: Uint8Array.from({ length: 64 * 64 }, (_, i) => Math.round(((i % 64) / 63) * 255)) };
  const backs = [0.1, 0.3, 0.6].map((s) => [s, core.coveredShare(ramp, core.maskForShare(ramp, s))]);
  check(backs.every(([s, b]) => Math.abs(s - b) < 0.02), `1 coverage: ${words.join(", ")}; on a ramp microblend ${backs.map(([s, b]) => `${pct(s)} gives ${pct(b)}`).join(", ")}`);

  // 2. Compose on the air conditioner's body.
  fs.mkdirSync(path.dirname(path.join(archive, mesh)), { recursive: true });
  await bridge.extract(ac, path.join(archive, mesh));
  const meshJson = JSON.parse((await bridge.fileToJson(path.join(archive, mesh))).json).Data.RootChunk;
  const body = meshJson.materialEntries.map((e) => nameOf(e.name)).find((n) => /masksset/i.test(n));
  const req = {
    mesh,
    part: body,
    appearance: "beige_weathered",
    base: { surface: "base\\surfaces\\materials\\metal\\iron_cast_painted\\iron_cast_painted_01_300.mltemplate", color: "beige" },
    layers: [
      { surface: "rust thick flaky", coverage: "light wear", microblend: "scratches_and_flakes_a" },
      { surface: "dirt universal", coverage: "patches", microblend: "dirt_stains", color: "warm black" },
    ],
  };
  const r = await core.composeMaterial(bridge, lib, dir, archive, raw, req);
  const near = r.layerList.slice(1).every((l) => Math.abs(l.covers - l.asked) < 0.05);
  const beige = r.layerList[0].surface.endsWith("iron_cast_painted\\edgemat\\iron_cast_painted_01_300.mltemplate") && fs.existsSync(path.join(archive, r.layerList[0].surface));
  check(fs.existsSync(path.join(archive, r.mask)) && near && beige, `2 composed ${body} as ${r.appearance}: ${r.layerList.map((l) => `layer ${l.index} ${path.win32.basename(l.surface, ".mltemplate")}${l.color ? ` ${l.color}` : ""}: mask ${l.mask}, covers ${pct(l.covers)} of ${pct(l.asked)}`).join("; ")}; mask ${r.mask}`);
  for (const n of r.notes) console.log(`     ${n}`);

  // 3. The setup's shares with that mask.
  const o = await core.openSetup(bridge, lib, dir, { file: path.join(archive, r.setup), gamePath: r.setup }, path.join(archive, r.mask));
  const shares = o.info.layers.map((l) => l.share ?? 0);
  // Layer 2 sits on top; layer 1 shows where layer 2 does not.
  const want = [undefined, r.layerList[1].covers * (1 - r.layerList[2].covers), r.layerList[2].covers];
  const close = [1, 2].every((i) => Math.abs(shares[i] - want[i]) < 0.06);
  check(o.masks?.count === 3 && close && !o.info.warnings.length && !o.info.layers.some((l) => l.warnings.length), `3 the setup opens with its mask (${o.masks?.count} layers): shares ${shares.map(pct).join(", ")}, expected about ${pct(1 - want[1] - want[2])}, ${pct(want[1])}, ${pct(want[2])}${o.info.layers.some((l) => l.warnings.length) ? `; warnings: ${o.info.layers.flatMap((l) => l.warnings).join("; ")}` : ""}`);

  // 4. The bake.
  const out = await core.renderMaterials(bridge, lib, dir, { mesh: path.join(archive, mesh), appearance: r.appearance, materials: [r.materialEntry] }, () => {});
  const png = out[r.materialEntry]?.baseColor && PNG.sync.read(Buffer.from(out[r.materialEntry].baseColor));
  let mean = [0, 0, 0], spread = 0;
  if (png) {
    const n = png.width * png.height;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) mean[k] += png.data[i * 4 + k] / n;
    for (let i = 0; i < n; i++) spread += Math.abs(png.data[i * 4] - mean[0]) / n;
  }
  if (projectArg && png) fs.writeFileSync(path.join(projectArg, "baked-beige_weathered.png"), Buffer.from(out[r.materialEntry].baseColor));
  check(!!png && mean[0] > mean[2] + 10 && mean[0] > 90 && spread > 2, `4 baked ${r.materialEntry}: mean ${mean.map(Math.round).join(",")} (warm and light), varied by ${spread.toFixed(1)} on average`);

  // 5. Partial coverage, no microblend.
  const refused = await core.composeMaterial(bridge, lib, dir, archive, raw, { ...req, appearance: "no_microblend", layers: [{ surface: "rust thick flaky", coverage: "patches" }] }).then(() => undefined, (e) => e.message);
  check(!!refused && /needs a microblend/.test(refused), `5 patches without a microblend: ${refused ? `refused: "${refused.slice(0, 110)}..."` : "accepted!"}`);

  if (projectArg) {
    const packed = path.join(projectArg, "packed", "archive", "pc", "mod");
    fs.mkdirSync(packed, { recursive: true });
    const p = await bridge.pack(archive, packed, path.basename(projectArg));
    console.log(`     packed ${p.files} files into ${p.archive}`);
  } else {
    // 6. On the part itself (onPart), twice: the part's own entry, no look and no entry added, the mask beside it.
    const meshRoot = async () => JSON.parse((await bridge.fileToJson(path.join(archive, mesh))).json).Data.RootChunk;
    const counts = (m) => `${m.appearances.length} looks, ${m.materialEntries.length} entries`;
    const before = counts(await meshRoot());
    const { appearance: _, ...recipe } = req;
    await core.composeMaterial(bridge, lib, dir, archive, raw, { ...recipe, onPart: true });
    const on = await core.composeMaterial(bridge, lib, dir, archive, raw, { ...recipe, onPart: true });
    const part = async () => (await core.partsOf(bridge, lib, archive, mesh)).parts.find((p) => p.name === body);
    const worn = await part();
    const exists = (f) => fs.existsSync(path.join(archive, f));
    check(on.materialEntry === body && on.appearance === undefined && counts(await meshRoot()) === before && worn.wears.kind === "layers" && worn.wears.layers.length === 2 && worn.wears.mask === on.mask && exists(on.mask),
      `6 on the part itself, twice: ${body} wears ${worn.wears.plain}; ${counts(await meshRoot())} (${before} before); mask ${path.win32.basename(on.mask)}`);

    // 7. A surface in a color it lacks (useSurface's newColor): the exact color on a copy, the composed mask gone.
    const iron = req.base.surface;
    const made = await core.useSurface(bridge, lib, archive, mesh, body, { surface: iron, color: "beige", newColor: true }, undefined, dir);
    const own = await part();
    const closest = await core.useSurface(bridge, lib, archive, mesh, body, { surface: iron, color: "beige" }, undefined, dir);
    check(own.wears.kind === "surface" && own.wears.color === "edgemat_d8c8a0" && made.written.includes(core.ownSurfacePath(iron)) && !exists(on.mask) && closest.color !== "edgemat_d8c8a0" && closest.surface.path === iron,
      `7 ${path.win32.basename(iron, ".mltemplate")} in beige: newColor wears ${own.wears.color}, without it ${closest.color}; the composed mask ${exists(on.mask) ? "left behind!" : "gone"}`);

    // 9 (EDGEfab relies on it). Nothing stays that `written` does not name: none of the flat masks in source\raw, and
    // in source\archive only files one of the calls listed.
    const filesUnder = (d) => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(d, path.join(e.parentPath, e.name)).replace(/\//g, "\\"));
    const masksLeft = filesUnder(raw).filter((f) => /\.masklist$|_layers\\/i.test(f));
    const listed = new Set([...r.written, ...on.written, ...made.written, ...closest.written].map((f) => f.toLowerCase()));
    const unlisted = filesUnder(archive).filter((f) => !listed.has(f.toLowerCase()));
    check(!masksLeft.length && !unlisted.length, `9 nothing left unlisted: ${masksLeft.length} mask files in source\\raw, ${unlisted.length} unlisted in source\\archive${unlisted.length ? ` (${unlisted.join(", ")})` : ""}`);

    // 10. A texture written into the same project (New Material's and EDGEfab's way).
    const tile = new PNG({ width: 64, height: 64 });
    tile.data.fill(200);
    const tex = "edgemat\\tests\\compose\\a_texture_d01.xbm";
    const wrote = await core.writeTexture(bridge, archive, tex, PNG.sync.write(tile), "color").then((w) => w.length === 1 && exists(tex), (e) => e.message);
    check(wrote === true, `10 a texture imported at ${path.join(raw, tex).length} characters: ${wrote === true ? "written" : wrote}`);

    // 8. Refused before any file is written: neither a name nor onPart, or both.
    const said = async (more) => core.composeMaterial(bridge, lib, dir, archive, raw, { ...recipe, ...more }).then(() => "accepted!", (e) => e.message);
    const [none, both] = [await said({}), await said({ onPart: true, appearance: "x" })];
    check(/Name the new appearance/.test(none) && /not both/.test(both), `8 refused: "${none}"; "${both.slice(0, 60)}..."`);
  }
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
if (projectArg) console.log(`project: ${projectArg}`);
else fs.rmSync(scratch, { recursive: true, force: true });
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
