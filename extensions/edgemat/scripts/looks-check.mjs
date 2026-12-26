// The looks check (design, "The Looks editor"): a game mesh's looks read and changed on a copy, through EDGEmat's
// core (looks.ts), as the Looks editor and mat_looks run it. 1. The dumpster's looks, parts, distances and
// materials in plain words. 2. A new look is a copy on the same materials. 3. ownMaterial gives it its own copy
// of the body's material, near and far, which draws the same; the other looks keep theirs. 4. A game surface on
// that copy changes the new look alone. 5. Another of the mesh's materials on a part, on one submesh, and
// refusals. 6. A part hidden with the game's invisible material. 7. Undo puts the mesh and files back, and
// refuses once something else changed them. 8. Rename and remove: the game's looks refused; a removed look
// takes its own material and files. 9. A Desk entry with a changed look goes into a project with its mesh and
// files. 10. A mesh that keeps its external materials in the preload list (Takemura's hair).
// Run `npm run build` first. Steps: docs/testing.md, "Looks check".
//
//   node scripts/looks-check.mjs [--project <folder>]   (--project: the dumpster with three new looks at a path of its own, packed, for the game)

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { freshOwnFolder } from "./ownFolder.mjs";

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
const said = (p) => p.then(() => "accepted!", (e) => e.message);

const dumpster = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";
const body = "ml_medium_dumpsters_masksset_all";
const iron = "base\\surfaces\\materials\\metal\\iron_cast_painted\\iron_cast_painted_01_300.mltemplate";
const root = projectArg ?? fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-looks-"));
const archive = path.join(root, "source", "archive");
fs.mkdirSync(archive, { recursive: true });
const file = (p) => path.join(archive, p);

try {
  if (projectArg) {
    // For the game: a mesh at a path of its own, so nothing of the game's is replaced.
    for (const d of ["raw", "resources"]) fs.mkdirSync(path.join(root, "source", d), { recursive: true });
    const name = path.basename(root);
    const proj = path.join(root, `${name}.cpmodproj`);
    if (!fs.existsSync(proj)) fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);
    const mesh = "edgemat\\tests\\looks\\dumpster_looks.mesh";
    freshOwnFolder(root, file("edgemat"));
    fs.mkdirSync(path.dirname(file(mesh)), { recursive: true });
    await bridge.extract(dumpster, file(mesh));
    // red_body: the body in dark red painted iron of its own. no_graffiti: the decals hidden.
    await core.addLook(bridge, archive, mesh, "red_body", "appearance_4");
    const own = await core.ownMaterial(bridge, archive, mesh, { look: "red_body", part: body });
    await core.useSurface(bridge, lib, archive, mesh, own.material, { surface: iron, color: "dark red" }, undefined, dir);
    // recolored: the body's own layers on a copy of its setup, the green paint (layer 0) blue, the rest as it was.
    await core.addLook(bridge, archive, mesh, "recolored", "appearance_4");
    const layered = await core.ownMaterial(bridge, archive, mesh, { look: "recolored", part: body });
    const setupFile = layered.written.find((f) => f.endsWith(".mlsetup"));
    const setup = await core.readSetup(bridge, { file: file(setupFile), gamePath: setupFile });
    const blue = core.applyLayerEdit(setup, 0, core.patchFromWords(setup, 0, { color: "blue" }, lib).patch, lib).setup;
    await bridge.fromJson(file(setupFile), { json: JSON.stringify(core.setupToJson(blue)) });
    await core.addLook(bridge, archive, mesh, "no_graffiti", "appearance_4");
    const at = (await core.readLooks(bridge, lib, archive, mesh)).looks.find((l) => l.name === "no_graffiti");
    for (const p of at.parts.filter((x) => /decal/i.test(x.material))) await core.hidePart(bridge, archive, mesh, { look: "no_graffiti", part: p.material });
    const read = await core.readLooks(bridge, lib, archive, mesh);
    for (const l of read.looks.slice(-3)) console.log(`     ${l.name}: ${l.parts.map((p) => `${p.material}${p.hidden ? " (hidden)" : ""}`).join(", ")}`);
    const packed = path.join(root, "packed", "archive", "pc", "mod");
    fs.mkdirSync(packed, { recursive: true });
    const p = await bridge.pack(archive, packed, name);
    console.log(`     packed ${p.files} files into ${p.archive}`);
  } else {
    const mesh = dumpster;
    fs.mkdirSync(path.dirname(file(mesh)), { recursive: true });
    await bridge.extract(dumpster, file(mesh));
    const read = () => core.readLooks(bridge, lib, archive, mesh);
    const look = (r, n) => r.looks.find((l) => l.name === n);
    const part = (r, n, m) => look(r, n)?.parts.find((p) => p.material === m);

    // 1. Reading.
    const r1 = await read();
    const b1 = part(r1, "default", body);
    const hidden = r1.materials.find((m) => m.name === "off");
    check(r1.looks.length === 6 && r1.looks.every((l) => l.game) && b1.submeshes.join() === "0,8,15" && r1.submeshes[0].lods.join() === "1" && r1.submeshes[8].lods.join() === "2" && hidden?.hidden && b1.sharedWith.includes("appearance_4"),
      `1 ${r1.looks.length} looks, ${r1.materials.length} materials, ${r1.submeshes.length} submeshes; the body "${r1.materials.find((m) => m.name === body).plain}" is submeshes ${b1.submeshes.join(", ")} (distances ${b1.submeshes.map((i) => r1.submeshes[i].lods.join("/")).join(", ")}), shared with ${b1.sharedWith.join(", ")}; off is ${hidden?.plain}`);

    // 2. A new look.
    const baked = async (l, m) => Buffer.from((await core.renderMaterials(bridge, lib, dir, { mesh: file(mesh), appearance: l, materials: [m] }))[m].baseColor);
    await core.addLook(bridge, archive, mesh, "mine", "appearance_4");
    const r2 = await read();
    const twice = await said(core.addLook(bridge, archive, mesh, "Mine"));
    const badName = await said(core.addLook(bridge, archive, mesh, "my look"));
    check(r2.looks.length === 7 && !look(r2, "mine").game && JSON.stringify(look(r2, "mine").parts.map((p) => [p.material, p.submeshes])) === JSON.stringify(look(r2, "appearance_4").parts.map((p) => [p.material, p.submeshes])) && /already/.test(twice) && /letters/.test(badName),
      `2 a look "mine" from appearance_4: ${look(r2, "mine").parts.length} parts, the same materials; the same name again: "${twice}"`);

    // 3. Its own copy of the body's material.
    const before = await baked("mine", body);
    const own = await core.ownMaterial(bridge, archive, mesh, { look: "mine", part: body });
    const r3 = await read();
    const copy = part(r3, "mine", own.material);
    const alike = before.equals(await baked("mine", own.material));
    const ownSetup = r3.materials.find((m) => m.name === own.material)?.setup;
    const againOwn = await core.ownMaterial(bridge, archive, mesh, { look: "mine", part: own.material });
    check(own.material === `${body}_mine` && copy?.submeshes.join() === "0,8,15" && !copy.sharedWith.length && !!part(r3, "appearance_4", body) && alike && !againOwn.written.length && ownSetup === own.written.find((f) => f.endsWith(".mlsetup")) && own.written.every((f) => fs.existsSync(file(f))),
      `3 its own copy ${own.material} on submeshes ${copy?.submeshes.join(", ")}, drawn ${alike ? "the same" : "differently!"}, with a setup of its own (${ownSetup?.split("\\").pop()}); the others keep ${body}; again: ${againOwn.notes[0]}`);

    // 4. A surface on it.
    const others = await baked("appearance_4", body);
    await core.useSurface(bridge, lib, archive, mesh, own.material, { surface: iron, color: "dark red" }, undefined, dir);
    const r4 = await read();
    const red = await baked("mine", own.material);
    check(!red.equals(before) && others.equals(await baked("appearance_4", body)) && /red/.test(r4.materials.find((m) => m.name === own.material).plain),
      `4 a game surface on the copy: mine wears ${r4.materials.find((m) => m.name === own.material).plain}; appearance_4 draws as before`);

    // 5. Other materials of the mesh on a part, or on one submesh.
    await core.setLookMaterial(bridge, archive, mesh, { look: "mine", part: own.material }, "ml_medium_dumpster_masksset_a_appearance_1");
    await core.setLookMaterial(bridge, archive, mesh, { look: "mine", submeshes: [8] }, body);
    const r5 = await read();
    const noPart = await said(core.setLookMaterial(bridge, archive, mesh, { look: "mine", part: "nothing" }, body));
    const noMaterial = await said(core.setLookMaterial(bridge, archive, mesh, { look: "mine", submeshes: [0] }, "nothing"));
    const noChunk = await said(core.setLookMaterial(bridge, archive, mesh, { look: "mine", submeshes: [99] }, body));
    check(part(r5, "mine", "ml_medium_dumpster_masksset_a_appearance_1")?.submeshes.join() === "0,15" && part(r5, "mine", body)?.submeshes.join() === "8" && /does not wear/.test(noPart) && /has no material/.test(noMaterial) && /0 to 21/.test(noChunk),
      `5 the part on appearance_1's material, submesh 8 back on ${body}; refused: "${noPart.slice(0, 50)}...", "${noChunk}"`);

    // 6. Hidden.
    const hid = await core.hidePart(bridge, archive, mesh, { look: "mine", part: "xdecal" });
    const r6 = await read();
    const gameHas = await bridge.toJson(core.HiddenMaterial).then((x) => !!x.json, () => false);
    check(gameHas && hid.material === "off" && !part(r6, "mine", "xdecal") && part(r6, "mine", "off").hidden && !!part(r6, "appearance_4", "xdecal"),
      `6 xdecal hidden in mine with the mesh's own "${hid.material}" (${core.HiddenMaterial}, ${gameHas ? "in the game" : "not in the game!"}); appearance_4 keeps it`);

    // 7. Undo.
    const was = fs.readFileSync(file(mesh));
    const c1 = await core.undoable(archive, mesh, () => core.ownMaterial(bridge, archive, mesh, { look: "mine", submeshes: [8] }));
    const made = c1.result.written.find((f) => f.endsWith(".mi"));
    const there = fs.existsSync(file(made));
    const undone = c1.undo() && was.equals(fs.readFileSync(file(mesh))) && there && !fs.existsSync(file(made));
    const c2 = await core.undoable(archive, mesh, () => core.hidePart(bridge, archive, mesh, { look: "mine", submeshes: [0] }));
    await core.addLook(bridge, archive, mesh, "later");
    const refused = !c2.undo();
    check(undone && refused, `7 undo: the mesh byte for byte as before and ${path.win32.basename(made)} gone; after another change it ${refused ? "refuses" : "overwrote it!"}`);

    // 8. Rename and remove.
    await core.renameLook(bridge, archive, mesh, "later", "second");
    const own8 = await core.ownMaterial(bridge, archive, mesh, { look: "second", part: body });
    await core.useSurface(bridge, lib, archive, mesh, own8.material, { surface: iron, color: "blue" }, undefined, dir);
    const files8 = [".mi", ".mlsetup"].map((x) => own8.written.find((f) => f.endsWith(".mi")).replace(/\.mi$/, x));
    const had = files8.every((f) => fs.existsSync(file(f)));
    const gone = await core.removeLook(bridge, archive, mesh, "second");
    const r8 = await read();
    const noRename = await said(core.renameLook(bridge, archive, mesh, "appearance_4", "x"));
    const noRemove = await said(core.removeLook(bridge, archive, mesh, "default"));
    check(had && !look(r8, "second") && !look(r8, "later") && !r8.materials.some((m) => m.name === own8.material) && files8.every((f) => !fs.existsSync(file(f))) && gone.deleted.length === 2 && /not renamed/.test(noRename) && /not removed/.test(noRemove) && !!part(r8, "appearance_4", body),
      `8 renamed, then removed with ${gone.deleted.length} files of its own; the game's looks refused: "${noRemove.slice(0, 70)}..."`);

    // 9. From the Desk into a project.
    const desk = new core.Desk(path.join(root, "cache"));
    const entry = desk.open("mesh", dumpster).entry;
    const deskArchive = await desk.partArchive(bridge, entry);
    await core.addLook(bridge, deskArchive, dumpster, "desk_look", "appearance_4");
    const changed9 = await core.changedLooks(bridge, deskArchive, dumpster);
    const own9 = await core.ownMaterial(bridge, deskArchive, dumpster, { look: "desk_look", part: body }, core.deskPartFolder(dumpster));
    desk.markLooks(entry.id, changed9);
    const fresh = desk.open("mesh", dumpster);
    const into = path.join(root, "project", "source", "archive");
    fs.mkdirSync(into, { recursive: true });
    const put = await desk.toProject(bridge, { archive: into }, "check", { ids: [entry.id] });
    const r9 = await core.readLooks(bridge, lib, into, dumpster);
    const ownFile = own9.written.find((f) => f.endsWith(".mi"));
    const clash = path.join(root, "clash", "source", "archive");
    fs.mkdirSync(path.dirname(path.join(clash, dumpster)), { recursive: true });
    await bridge.extract(dumpster, path.join(clash, dumpster));
    const conflict = await desk.conflicts(bridge, { archive: clash }, "check", [entry.id]);
    check(changed9.join() === "desk_look" && fresh.created && put.written.includes(dumpster) && put.written.includes(ownFile) && fs.existsSync(path.join(into, ownFile)) && r9.looks.some((l) => l.name === "desk_look") && conflict[0]?.parts.includes("the look desk_look"),
      `9 Desk to project: ${put.written.length} files, the new look with them; a project with its own copy is asked about (${conflict[0]?.parts.join(", ")}); the dumpster again on the Desk is a new variation`);

    // 10. External materials in the preload list.
    const hair = (await bridge.search("hh_085_ma__takemura", 50)).items.map((i) => i.name).find((n) => n.endsWith("\\hh_085_ma__takemura.mesh"));
    fs.mkdirSync(path.dirname(file(hair)), { recursive: true });
    await bridge.extract(hair, file(hair));
    const h0 = await core.readLooks(bridge, lib, archive, hair);
    const cap0 = h0.materials.find((m) => m.name === "hair_cap").mi;
    await core.addLook(bridge, archive, hair, "no_cap");
    await core.hidePart(bridge, archive, hair, { look: "no_cap", part: "hair_cap" });
    await core.ownMaterial(bridge, archive, hair, { look: "no_cap", part: "takemura_custom_cards" });
    const h1 = await core.readLooks(bridge, lib, archive, hair);
    const cards = h1.looks.find((l) => l.name === "no_cap").parts.find((p) => p.material === "takemura_custom_cards_no_cap");
    check(h1.materials.find((m) => m.name === "hair_cap").mi === cap0 && !!cap0 && h1.looks.find((l) => l.name === "no_cap").parts.some((p) => p.hidden) && cards?.submeshes.length === h0.looks[0].parts.find((p) => p.material === "takemura_custom_cards").submeshes.length,
      `10 Takemura's hair: hair_cap still names ${cap0?.split("\\").pop()}; in no_cap it is hidden and the cards have their own copy`);
  }
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
if (projectArg) console.log(`project: ${root}`);
else fs.rmSync(root, { recursive: true, force: true });
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
