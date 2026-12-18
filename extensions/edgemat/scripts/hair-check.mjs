// The hair check (M5 step 4): how the game reads a hair profile's two gradients at each sampleCount its files
// use (127, 64 and 43), to settle where the colors along a strand end. A copy of a game hairstyle with seven
// looks in plain bands, each quarter of the lookup in one color (red, green, blue, white), packed as a new mesh:
// nothing of the game's is replaced. Placed in the game with REDnode (world_spawn, a mesh on its own), the
// bands show on the strands. Run `npm run build` first. Steps: docs/testing.md, "Hair check".
// Set 2 (2026-12-18, after set 1 in the game: the sample count changed nothing, no green showed, the ID
// gradient did not color the hair, yet Takemura's hair fits EDGEmat's rule): seven looks on hair_check2.mesh,
// each changing one thing: the stops' order, their spacing, a stop's alpha, the sample count with plain stops,
// and Takemura's own profile as a control.
//
//   node scripts/hair-check.mjs <project folder> [--set 2]

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

const projDir = process.argv[2] && !process.argv[2].startsWith("--") && path.resolve(process.argv[2]);
const set2 = process.argv.includes("--set") && process.argv[process.argv.indexOf("--set") + 1] === "2";
if (!projDir) {
  console.error("Usage: node scripts/hair-check.mjs <project folder>");
  process.exit(1);
}
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${game ? "REDbridge.exe not found" : "no game folder found"}`);
  process.exit(1);
}
const name = path.basename(projDir);
const archive = path.join(projDir, "source", "archive");
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.on("error", (e) => console.error(`bridge error: ${e.message}`));
bridge.start();

const Source = "base\\characters\\common\\hair\\hh_028_wa__corpo_bun\\hh_028_ma__corpo_bun.mesh";
const Profile = "base\\characters\\common\\hair\\textures\\hair_profiles\\red_merlot.hp";
const Folder = "edgemat\\tests\\hair";
const Mesh = set2 ? `${Folder}\\hair_check2.mesh` : `${Folder}\\hair_check.mesh`;
const Prefix = set2 ? "check2_" : "check_";
const [Red, Green, Blue, White] = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
const bands = [[0, ...Red], [0.249, ...Red], [0.251, ...Green], [0.499, ...Green], [0.501, ...Blue], [0.749, ...Blue], [0.751, ...White], [1, ...White]];
const plain = [[0, ...White], [1, ...White]];
// Two stops at one place, as Takemura's sides have: a sharp step from red to green if the file's order is kept.
const twice = [[0, ...Red], [0.5, ...Red], [0.5, ...Green], [1, ...Green]];
// Each test takes the place of one of the hairstyle's looks, whose name picks it in the game.
const tests = [
  { look: "black_carbon", id: plain, along: bands, count: 127, says: "bands root to tip, 127 samples" },
  { look: "blonde_dishwater", id: plain, along: bands, count: 64, says: "bands root to tip, 64 samples" },
  { look: "blonde_golden", id: plain, along: bands, count: 43, says: "bands root to tip, 43 samples" },
  { look: "blonde_platinum", id: bands, along: plain, count: 127, says: "bands by strand, 127 samples" },
  { look: "blue_sapphire", id: bands, along: plain, count: 64, says: "bands by strand, 64 samples" },
  { look: "blue_steel", id: bands, along: plain, count: 43, says: "bands by strand, 43 samples" },
  { look: "brown_liquorice", id: twice, along: plain, count: 127, says: "two stops at one place" },
];
// Set 2. Four stops spaced evenly, no two near one place; the game's files list stops unsorted or descending.
const four = [[0, ...Red], [0.333, ...Green], [0.667, ...Blue], [1, ...White]];
const descending = (list) => [...list].reverse();
// black_carbon's own ID stops, in its file's order and values, with its first stop's alpha 0, recolored:
// 0.0625 black (alpha 0, as the file has it), 0.3125 red, 0.621 green, 0.842 blue.
const carbonId = [[0.621324003, ...Green], [0.841911972, ...Blue], [0.3125, ...Red], [0.0625, 0, 0, 0, 0]];
const carbonIdSolid = carbonId.map(([v, r, g, b]) => [v, r, g, b, 255]);
const Takemura = "base\\characters\\main_npc\\takemura\\h0_001_ma_a__takemura\\hb_001_ma_a__takemura.hp";
const tests2 = [
  { look: "black_carbon", id: plain, along: descending(bands), count: 127, says: "set 1's bands root to tip, stops listed descending" },
  { look: "blonde_dishwater", id: plain, along: four, count: 127, says: "four stops root to tip (red, green, blue, white), evenly spaced, ascending" },
  { look: "blonde_golden", id: plain, along: descending(four), count: 127, says: "the same four, descending" },
  { look: "blonde_platinum", id: carbonId, along: plain, count: 127, says: "black_carbon's ID stops recolored (red, green, blue), its first alpha 0" },
  { look: "blue_sapphire", id: carbonIdSolid, along: plain, count: 127, says: "the same, every alpha 255" },
  { look: "blue_steel", id: plain, along: four, count: 43, says: "the four stops ascending, 43 samples" },
  { look: "brown_liquorice", profile: Takemura, says: "Takemura's own profile (the control)" },
];

const file = (p) => path.join(archive, p);
const write = async (p, json) => {
  fs.mkdirSync(path.dirname(file(p)), { recursive: true });
  await bridge.fromJson(file(p), { json: JSON.stringify(json) });
};
const gameJson = async (p) => JSON.parse((await bridge.toJson(p)).json);
const val = (x) => (x && typeof x === "object" ? ("$value" in x ? x.$value : "DepotPath" in x ? val(x.DepotPath) : x) : x);
let failed = false;
try {
  for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(projDir, "source", d), { recursive: true });
  const proj = path.join(projDir, `${name}.cpmodproj`);
  if (!fs.existsSync(proj)) {
    fs.writeFileSync(proj, `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);
  }
  fs.mkdirSync(path.dirname(file(Mesh)), { recursive: true });
  await bridge.extract(Source, file(Mesh));

  const profile = await gameJson(Profile);
  const entry = profile.Data.RootChunk.gradientEntriesID[0];
  // A stop: [value, red, green, blue] or with a fifth number, its alpha (255 when left out). Written in the list's order.
  const stops = (list) => list.map(([value, Red, Green, Blue, Alpha = 255]) => ({ ...entry, color: { ...entry.color, Red, Green, Blue, Alpha }, value }));
  const looks = await core.meshMaterials(bridge, Source);
  const run = set2 ? tests2 : tests;
  for (const [i, t] of run.entries()) {
    const cards = looks.find((l) => l.appearance === t.look)?.materials.find((m) => m.hair);
    if (!cards) throw new Error(`${t.look} has no hair strands on ${Source}`);
    const own = t.profile ? await gameJson(t.profile) : profile;
    if (!t.profile) {
      const root = own.Data.RootChunk;
      root.gradientEntriesID = stops(t.id);
      root.gradientEntriesRootToTip = stops(t.along);
      root.sampleCount = t.count;
    }
    t.count ??= own.Data.RootChunk.sampleCount;
    t.id ??= own.Data.RootChunk.gradientEntriesID;
    t.along ??= own.Data.RootChunk.gradientEntriesRootToTip;
    const hp = `${Folder}\\${Prefix}${i + 1}.hp`, mi = `${Folder}\\${Prefix}${i + 1}.mi`;
    await write(hp, own);
    // The look's own strand material, with the test's profile in place of its own.
    const material = await gameJson(cards.instances[0]);
    const named = material.Data.RootChunk.values.find((v) => "HairProfile" in v);
    if (!named) throw new Error(`${cards.instances[0]} names no HairProfile`);
    named.HairProfile.DepotPath = { ...named.HairProfile.DepotPath, $storage: "string", $value: hp };
    await write(mi, material);
    await core.applyMaterial(bridge, archive, Mesh, cards.name, mi);
    // Read back: the look's strands name the test's material, and that names the test's profile.
    const back = JSON.parse((await bridge.fileToJson(file(mi))).json).Data.RootChunk.values.find((v) => "HairProfile" in v);
    const made = JSON.parse((await bridge.fileToJson(file(hp))).json).Data.RootChunk;
    const ok = val(back?.HairProfile) === hp && made.sampleCount === t.count && made.gradientEntriesRootToTip.length === t.along.length && made.gradientEntriesID.length === t.id.length;
    console.log(`${ok ? "ok  " : "FAIL"} ${i + 1} ${t.look.padEnd(17)} ${cards.name}: ${t.says}`);
    if (!ok) failed = true;
  }
  const mesh = JSON.parse((await bridge.fileToJson(file(Mesh))).json).Data.RootChunk;
  const local = mesh.localMaterialBuffer?.materials?.length ? mesh.localMaterialBuffer.materials : (mesh.preloadLocalMaterialInstances ?? []).map((m) => m.Data ?? m);
  const external = [...(mesh.externalMaterials ?? []), ...(mesh.preloadExternalMaterials ?? [])].map(val);
  const worn = run.filter((t, i) => JSON.stringify([external, local.map((m) => val(m.baseMaterial))]).includes(`${Prefix}${i + 1}.mi`)).length;
  console.log(`${worn === run.length ? "ok  " : "FAIL"} ${worn} of ${run.length} test materials on ${Mesh}`);
  if (worn !== run.length) failed = true;

  const packed = path.join(projDir, "packed", "archive", "pc", "mod");
  fs.mkdirSync(packed, { recursive: true });
  const p = await bridge.pack(archive, packed, name);
  console.log(`packed ${p.files} files into ${p.archive}`);
} catch (e) {
  failed = true;
  console.error(`FAIL: ${e instanceof Error ? e.stack ?? e.message : e}`);
} finally {
  await bridge.stopAndWait();
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
