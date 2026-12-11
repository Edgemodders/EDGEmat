// The layer check (EDGEmat #22, for EDGEfab's FM): a prop's part as several layers through a mask, as a new
// appearance, through EDGEmat's core (`layerPart` in parts.ts), as the API and mat_layer_part run it.
// 1. A two-layer mask made the way EDGEfab makes one (a .masklist of 8-bit PNGs; REDbridge's import makes the
// .mlmask): layer 1 white on the top half, layer 2 white on the left half. 2. layerPart: a base surface, rust,
// then dirt, as the appearance "weathered". 3. The mesh: the new appearance and entry, every other one as it
// was. 4. Again with the same name: replaced, not added. 5. partsOf: the new entry wears layers, used by
// "weathered" only. 6. renderMaterials draws "weathered" with the project's own mask: the halves differ.
// 7. No base: the part's own surface is layer 0. 8. openSetup (the setup editor) finds the project's mask.
// 9. keep (#25): a copy of the game's air conditioner, its layered body keeps its 4 layers under the new 2.
// Run `npm run build` first. Steps: docs/testing.md, "Layer check".
//
//   node scripts/layer-check.mjs <project folder> [--mesh <game path>] [--part <material entry>]
//
// The project is changed: use a copy. The mesh defaults to the first with an EDGEfab record, the part to its
// second material entry (the vending machine's body in EDGEmat_PropParts).

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const projDir = args[0] && !args[0].startsWith("--") ? path.resolve(args[0]) : undefined;
if (!projDir) {
  console.error("Usage: node scripts/layer-check.mjs <project folder> [--mesh <game path>] [--part <material entry>]");
  process.exit(1);
}
const archive = path.join(projDir, "source", "archive");
const raw = path.join(projDir, "source", "raw");

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${game ? "REDbridge.exe not found" : "no game folder found"}`);
  process.exit(1);
}
const lib = core.loadLibrary(core.defaultCacheDir());
if (!lib) {
  console.error("FAIL: no Game Materials library: run the smoke test or open EDGEmat once");
  process.exit(1);
}
const dir = core.defaultCacheDir();
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const meshRoot = async (mesh) => (await bridge.fileToJson(path.join(archive, mesh)).then((r) => JSON.parse(r.json))).Data.RootChunk;
const nameOf = (x) => String(x?.$value ?? x);
try {
  let mesh = opt("mesh");
  if (!mesh) {
    const found = [];
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith(".mesh")) found.push(path.relative(archive, p));
      }
    };
    walk(archive);
    mesh = found.find((m) => core.propRecord(archive, m));
  }
  if (!mesh) throw new Error("No mesh with an EDGEfab record in the project: pass --mesh");
  const before = await meshRoot(mesh);
  const entriesBefore = before.materialEntries.map((e) => nameOf(e.name));
  const part = opt("part", entriesBefore[1] ?? entriesBefore[0]);
  console.log(`Mesh ${mesh}, part ${part}`);

  // 1. The mask, as EDGEfab writes one: layer 0 white 4×4, then one 512×512 picture per layer.
  const side = 512;
  const grey = (f) => {
    const data = new Uint8Array(side * side * 4);
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      const v = f(x, y) ? 255 : 0, i = (y * side + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
    return { width: side, height: side, data };
  };
  const rel = path.join("edgemat_layercheck", part);
  const folder = path.join(raw, rel);
  fs.mkdirSync(path.join(folder, "layers"), { recursive: true });
  const white4 = { width: 4, height: 4, data: new Uint8Array(64).fill(255) };
  const pictures = [white4, grey((x, y) => y < side / 2), grey((x) => x < side / 2)];
  pictures.forEach((img, i) => fs.writeFileSync(path.join(folder, "layers", `${i}.png`), core.writePng(img)));
  const masklist = path.join(folder, `${part}.masklist`);
  fs.writeFileSync(masklist, pictures.map((_, i) => `layers/${i}.png`).join("\n") + "\n");
  const imported = await bridge.importFile(masklist, raw, archive);
  const mask = path.join(rel, `${part}.mlmask`);
  check(imported.ok && fs.existsSync(path.join(archive, mask)), `1. the mask imported: ${mask}${imported.ok ? "" : ` (${imported.error ?? JSON.stringify(imported).slice(0, 200)})`}`);

  // 2. layerPart.
  const req = {
    mesh, part, appearance: "weathered", mask,
    base: { surface: "car paint metallic", color: "red" },
    layers: [{ surface: "rust thick flaky" }, { surface: "dirt universal", opacity: 0.8 }],
  };
  const r = await core.layerPart(bridge, lib, archive, req);
  console.log(`   ${r.setup}\n   ${r.mi}\n   entry ${r.materialEntry}; notes: ${r.notes.join(" | ")}`);
  const setup = core.parseSetup((await bridge.fileToJson(path.join(archive, r.setup)).then((x) => JSON.parse(x.json))));
  check(setup.layers.length === 3, `2. the setup has 3 layers: ${setup.layers.map((l) => path.basename(l.material, ".mltemplate")).join(", ")}`);
  check(/rust/i.test(setup.layers[1].material) && /dirt/i.test(setup.layers[2].material) && Math.abs(setup.layers[2].opacity - 0.8) < 1e-6, "2. rust on layer 1, dirt at 0.8 on layer 2");
  check(setup.layers[1].matTile === setup.layers[0].matTile, `2. the layers take the base's tiling (${setup.layers[0].matTile})`);
  const mi = (await bridge.fileToJson(path.join(archive, r.mi)).then((x) => JSON.parse(x.json))).Data.RootChunk;
  const value = (k) => mi.values.find((v) => v[k])?.[k]?.DepotPath?.$value;
  check(/multilayered\.mt$/i.test(mi.baseMaterial.DepotPath.$value) && value("MultilayerSetup") === r.setup && value("MultilayerMask") === mask, "2. the .mi: multilayered.mt, the setup and the mask");

  // 3. The mesh.
  const after = await meshRoot(mesh);
  const apps = after.appearances.map((a) => a.Data ?? a);
  const app = apps.find((a) => nameOf(a.name) === "weathered");
  const first = before.appearances.map((a) => a.Data ?? a)[0];
  check(apps.length === before.appearances.length + 1 && !!app, `3. one appearance added: ${apps.map((a) => nameOf(a.name)).join(", ")}`);
  const swapped = app ? app.chunkMaterials.map((c, i) => [nameOf(c), nameOf(first.chunkMaterials[i])]) : [];
  check(swapped.length === first.chunkMaterials.length && swapped.every(([now, was]) => (was.toLowerCase() === part.toLowerCase() ? now === r.materialEntry : now === was)), `3. weathered: the part's ${swapped.filter(([, was]) => was.toLowerCase() === part.toLowerCase()).length} submeshes on ${r.materialEntry}, the rest as the first appearance`);
  check(JSON.stringify(apps[0]) === JSON.stringify(first), "3. the first appearance unchanged");
  const entriesAfter = after.materialEntries.map((e) => nameOf(e.name));
  check(entriesAfter.length === entriesBefore.length + 1 && entriesAfter.slice(0, entriesBefore.length).join() === entriesBefore.join(), "3. one material entry added, the others as they were");
  const added = after.materialEntries.find((e) => nameOf(e.name) === r.materialEntry);
  check(added && !added.isLocalInstance && after.externalMaterials[added.index]?.DepotPath?.$value === r.mi, "3. the new entry: an external material, the .mi");

  // 4. The same name again: replaced.
  await core.layerPart(bridge, lib, archive, { ...req, layers: [{ surface: "rust thick spots" }, req.layers[1]] });
  const again = await meshRoot(mesh);
  check(again.appearances.length === after.appearances.length && again.materialEntries.length === after.materialEntries.length && again.externalMaterials.length === after.externalMaterials.length, "4. again with the same name: nothing added");
  const setup2 = core.parseSetup((await bridge.fileToJson(path.join(archive, r.setup)).then((x) => JSON.parse(x.json))));
  check(/rust_thick_spots/i.test(setup2.layers[1].material), "4. the setup rewritten (rust thick spots)");

  // 5. partsOf.
  const { parts } = await core.partsOf(bridge, lib, archive, mesh);
  const layered = parts.find((p) => p.name === r.materialEntry);
  const own = parts.find((p) => p.name.toLowerCase() === part.toLowerCase());
  check(layered?.wears.kind === "layers" && layered.wears.layers?.length === 2 && layered.wears.mask === mask, `5. the new entry wears layers: ${layered?.wears.plain}`);
  check(layered?.appearances.join() === "weathered" && !own?.appearances.includes("weathered"), `5. appearances: ${r.materialEntry} in ${layered?.appearances.join(", ")}; ${part} in ${own?.appearances.join(", ")}`);

  // 6. renderMaterials draws the appearance with the project's mask.
  const meshFile = path.join(archive, mesh);
  const maps = await core.renderMaterials(bridge, lib, dir, { mesh: meshFile, appearance: "weathered" }, (l) => console.log(`   log: ${l}`), undefined, { basic: true });
  const png = maps[r.materialEntry]?.baseColor;
  check(!!png, `6. weathered drawn: ${Object.keys(maps).length} materials, ${r.materialEntry} ${png ? "has a color map" : "missing"}`);
  if (png) {
    const img = core.readPng(Buffer.from(png));
    const mean = (x0, y0, x1, y1) => {
      let s = [0, 0, 0], n = 0;
      for (let y = Math.floor(y0 * img.height); y < y1 * img.height; y += 4) for (let x = Math.floor(x0 * img.width); x < x1 * img.width; x += 4) {
        const i = (y * img.width + x) * 4;
        s = s.map((v, k) => v + img.data[i + k]);
        n++;
      }
      return s.map((v) => Math.round(v / n));
    };
    // Layer 1 (rust) on the top half, layer 2 (dirt) on the left half: four quarters, four looks.
    const q = { "top left": mean(0, 0, 0.5, 0.5), "top right": mean(0.5, 0, 1, 0.5), "bottom left": mean(0, 0.5, 0.5, 1), "bottom right": mean(0.5, 0.5, 1, 1) };
    console.log(`   quarters: ${Object.entries(q).map(([k, v]) => `${k} ${v.join(",")}`).join("; ")}`);
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 12;
    check(far(q["top right"], q["bottom right"]) && far(q["bottom left"], q["bottom right"]), "6. the mask's halves show: rust above, dirt on the left, the red base bottom right");
    const out = path.join(projDir, "layer-check.png");
    fs.writeFileSync(out, Buffer.from(png));
    console.log(`   picture: ${out}`);
  }

  // 7. With no base: the surface the part wears now (useSurface's one-layer setup) is layer 0.
  const worn = await core.useSurface(bridge, lib, archive, mesh, part, { surface: "car paint metallic", color: "blue" });
  const r7 = await core.layerPart(bridge, lib, archive, { mesh, part, appearance: "rusty", mask, layers: [{ surface: "rust thick flaky" }] });
  const s7 = core.parseSetup((await bridge.fileToJson(path.join(archive, r7.setup)).then((x) => JSON.parse(x.json))));
  check(s7.layers.length === 2 && s7.layers[0].material === setup.layers[0].material && s7.layers[0].colorScale === worn.color && Math.abs(s7.layers[0].matTile - worn.tile) < 1e-4, `7. no base: layer 0 is the part's own surface (${path.basename(s7.layers[0].material, ".mltemplate")}, ${s7.layers[0].colorScale}, tiling ${s7.layers[0].matTile})`);
  const final = await meshRoot(mesh);
  check(final.appearances.length === before.appearances.length + 2, `7. appearances: ${final.appearances.map((a) => nameOf((a.Data ?? a).name)).join(", ")}`);
  await core.layerPart(bridge, lib, archive, { mesh, part, appearance: "default", mask, layers: req.layers }).then(
    () => check(false, "7. the appearance copied from refused as the new name"),
    (e) => check(/name of its own/.test(e.message), `7. refused: ${e.message}`),
  );

  // 8. The setup editor's read: the setup with the mask its material names (a game path, as the Desk passes
  // it), which is in the project's archive only.
  const opened = await core.openSetup(bridge, lib, dir, { file: path.join(archive, r.setup) }, mask);
  check(!!opened.masks && "file" in opened.masks.source && opened.masks.count >= 3 && !!opened.composite, `8. the setup opens with the project's mask: ${opened.masks ? `${opened.masks.count} masks from ${"file" in opened.masks.source ? "the project" : "the game"}` : opened.maskError}`);

  // 9. keep (EDGEmat #25): a game prop whose body is already layered keeps every one of its own layers, the
  // new ones on top. The air conditioner's body: a local multilayered.mt instance, 4 layers, its own .mlmask.
  const ac = "base\\environment\\decoration\\electronics\\appliances\\rich_airconditioner\\rich_airconditioner_a.mesh";
  const acCopy = path.join("edgemat_layercheck", "rich_airconditioner_a.mesh");
  const extracted = await bridge.extract(ac, path.join(archive, acCopy));
  const acRoot = await meshRoot(acCopy);
  const body = acRoot.materialEntries.map((e) => nameOf(e.name)).find((n) => /masksset/i.test(n));
  const acBody = (await core.namedMaterials(bridge, ac, [body]))[0];
  const ownSetup = core.parseSetup(JSON.parse((await bridge.toJson(acBody.setup)).json));
  const r9 = await core.layerPart(bridge, lib, archive, { mesh: acCopy, part: body, appearance: "rusty", mask, keep: true, layers: [{ surface: "rust thick flaky" }, { surface: "dirt universal", opacity: 0.8 }] });
  const s9 = core.parseSetup((await bridge.fileToJson(path.join(archive, r9.setup)).then((x) => JSON.parse(x.json))));
  const n = ownSetup.layers.length;
  const same = ownSetup.layers.every((l, i) => JSON.stringify(l) === JSON.stringify(s9.layers[i]));
  check(!!extracted && !!body && n === 4 && r9.kept === n && r9.keptMask === acBody.mask, `9. keep on ${body}: kept ${r9.kept} of its own ${n} layers, its mask ${r9.keptMask}`);
  check(s9.layers.length === n + 2 && same && /rust/i.test(s9.layers[n].material) && /dirt/i.test(s9.layers[n + 1].material), `9. the setup: ${s9.layers.map((l) => path.basename(l.material, ".mltemplate")).join(", ")} (the first ${n} as the game's: ${same})`);
  await core.layerPart(bridge, lib, archive, { mesh: acCopy, part: body, appearance: "rusty2", mask, keep: true, base: { surface: "rust thick flaky" }, layers: req.layers }).then(
    () => check(false, "9. keep with base refused"),
    (e) => check(/keep or base/.test(e.message), `9. keep with base refused: ${e.message}`),
  );
  const decalPart = acRoot.materialEntries.map((e) => nameOf(e.name)).find((nm) => nm !== body);
  await core.layerPart(bridge, lib, archive, { mesh: acCopy, part: decalPart, appearance: "rusty3", mask, keep: true, layers: req.layers }).then(
    () => check(false, `9. keep on ${decalPart} (not layered) refused`),
    (e) => check(/no layered material/.test(e.message), `9. keep on ${decalPart} refused: ${e.message}`),
  );
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  bridge.stop?.();
}
console.log(failed ? "Layer check FAILED" : "Layer check passed");
process.exit(failed ? 1 : 0);
