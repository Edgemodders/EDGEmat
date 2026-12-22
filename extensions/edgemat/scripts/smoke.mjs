// The test outside VS Code (M1 to M3): builds the material library from the game with the bundled core
// (dist/core.js, so run `npm run build` first) and checks its counts against the game's own listing, then the surface page's data and images.
//
//   node scripts/smoke.mjs [--cache <dir>]
//
// Finds the game and REDbridge from the VS Code settings, as the extension does (edgemat.*, then
// redcode.*). The library goes to EDGEmat's normal cache folder unless --cache is given.

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const { PNG } = require("pngjs");

const i = process.argv.indexOf("--cache");
const cache = i >= 0 ? process.argv[i + 1] : core.defaultCacheDir();
const settings = core.vscodeUserSettings();

const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game) { console.error("FAIL: no game folder found"); process.exit(1); }
if (!choice) { console.error("FAIL: REDbridge.exe not found"); process.exit(1); }
console.log(`game   ${game.path} (${game.from})`);
console.log(`bridge ${choice.exe} (${choice.from})`);
console.log(`cache  ${cache}`);

const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.on("error", (e) => console.error(`bridge error: ${e.message}`));
bridge.start();
const checks = [];
const check = (ok, what) => { checks.push(ok); console.log(`${ok ? "ok  " : "FAIL"} ${what}`); };
try {
  const info = await bridge.info();
  console.log(`REDbridge ${info.version}, WolvenKit ${info.wolvenKit}, ${info.archives} archives, ${info.files} files`);
  let last = "";
  const lib = await core.buildLibrary(bridge, cache, (message, done, total) => {
    if (message !== last || (done && done % 100 === 0)) { last = message; console.log(`  ${message}${total ? ` ${done}/${total}` : ""}`); }
  });

  const templatesInGame = (await bridge.search(".mltemplate", 2000)).items.filter((x) => x.name.toLowerCase().endsWith(".mltemplate"));
  const microblendsInGame = (await bridge.search("\\microblends\\", 2000)).items.filter((x) => x.name.toLowerCase().endsWith(".xbm"));
  const thumbs = new Set([...lib.templates, ...lib.microblends].map((x) => x.thumbnail).filter(Boolean));
  const thumbsOnDisk = [...thumbs].filter((t) => fs.existsSync(core.thumbnailFile(cache, t))).length;

  console.log(`\nbuilt in ${lib.seconds} s`);
  check(lib.counts.templates === new Set(templatesInGame.map((x) => x.name)).size, `surfaces: ${lib.counts.templates} in the library, ${new Set(templatesInGame.map((x) => x.name)).size} in the game`);
  check(lib.counts.microblends === new Set(microblendsInGame.map((x) => x.name)).size, `microblends: ${lib.counts.microblends} in the library, ${new Set(microblendsInGame.map((x) => x.name)).size} in the game`);
  check(lib.counts.setups > 0 && lib.counts.masks > 0, `counted ${lib.counts.setups} setups and ${lib.counts.masks} mask sets`);
  check(thumbsOnDisk === thumbs.size && thumbs.size > 0, `thumbnails: ${thumbsOnDisk} of ${thumbs.size} on disk`);
  const colors = lib.templates.reduce((n, t) => n + t.colors.length, 0);
  check(colors > 0 && lib.templates.every((t) => t.defaults.colorScale), `presets: ${colors} colors; every surface has a default color`);
  check(lib.failed.length === 0, `failed files: ${lib.failed.length}${lib.failed.length ? "\n       " + lib.failed.slice(0, 10).join("\n       ") : ""}`);
  console.log(`     missing in the game itself: ${lib.missing.length}${lib.missing.length ? " (" + lib.missing.join(", ") + ")" : ""}`);
  check(await core.isCurrent(core.loadLibrary(cache), bridge), "the cached library reads back and matches the game's archives");
  const leather = core.searchTemplates(lib, "leather");
  check(leather.length > 0, `search "leather": ${leather.length} surfaces, such as ${leather.slice(0, 3).map((t) => t.name).join(", ")}`);
  console.log(`\nlibrary.json ${(fs.statSync(core.libraryFile(cache)).size / 1e6).toFixed(1)} MB, ${path.join(cache, "thumbs")}`);

  // M2: the surface page's data for every surface, and its images for one.
  console.log("\nsurface page");
  const pages = lib.templates.map((t) => core.describeSurface(t));
  const unnamed = pages.flatMap((p) => p.colors).filter((c) => !c.plain || !/^#[0-9a-f]{6}$/.test(c.hex)).length;
  check(pages.every((p) => p.defaultColor && p.roughness.length && p.metal.length && p.bumps.length) && unnamed === 0,
    `every surface described: a default color, roughness, metal and bump presets; ${pages.reduce((n, p) => n + p.colors.length, 0)} colors, ${unnamed} without a plain name or swatch`);
  const names = new Set(pages.flatMap((p) => p.colors.map((c) => c.plain)));
  console.log(`     ${names.size} distinct plain color names`);
  const red = core.parseColor("dark red"), leatherPage = core.describeSurface(leather[0]);
  const nearest = red && core.nearestColors(leatherPage, red, 1)[0];
  check(!!nearest && nearest.plain.includes("red"), `closest to "dark red" on ${leather[0].name}: ${nearest?.plain} (${nearest?.name}, distance ${nearest?.distance})`);
  check(core.parseColor("banana") === undefined && core.swatchHex(core.parseColor("#a03030")) === "#a03030", "reading typed colors: words, hex, and unknown words refused");
  const started = Date.now();
  const tex = leatherPage.textures.filter((x) => !x.isDefault && x.path);
  const made = [];
  for (const x of tex) made.push(await core.textureImage(bridge, cache, x.path, x.kind === "color" ? 512 : 192, x.kind === "normal" ? "relief" : "color", x.kind === "color" ? "soft" : "full"));
  check(made.length > 0 && made[0] && fs.existsSync(core.imageFile(cache, made[0])), `page images for ${leather[0].name}: ${made.filter(Boolean).length} of ${tex.length} made in ${Date.now() - started} ms`);

  // M2: the setup editor's data, on the in-game test sneakers (behavior spec, "In-game tests").
  console.log("\nsetup editor");
  const sneakers = "base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\textures\\ml_s1_055_pma_shoe__red_yellow_graphic.mlsetup";
  const t0 = Date.now();
  const opened = await core.openSetup(bridge, lib, cache, { gamePath: sneakers });
  const layers = opened.info.layers;
  check(layers.length === 20 && opened.info.shownCount === 19 && layers[11].hidden === "opacity 0",
    `read in ${Date.now() - t0} ms: ${layers.length} layers, ${opened.info.shownCount} shown; layer 11 hidden (${layers[11].hidden})`);
  check(opened.masks?.name === "ml_s1_055_pma_shoe__converse_masksset" && opened.masks.count === 20 && opened.maskChoices.length === 2,
    `mask set found beside it: ${opened.masks?.name} (${opened.masks?.count} masks), of ${opened.maskChoices.length} in the folder`);
  check(layers[7].surface.title.startsWith("rubber bumper") && layers[7].share > 0.05 && fs.existsSync(opened.composite.file),
    `layer 7 (the sole, in-game test R1-B): ${layers[7].surface.title}, ${(layers[7].share * 100).toFixed(1)}% of the texture; color map written`);
  check(layers.every((l) => l.surface.unused || l.surface.found) && layers.every((l) => l.warnings.length === 0),
    "every surface found in the library; no warnings on a game setup");
  // The two older WolvenKit JSON shapes, made from the current one.
  const current = JSON.parse((await bridge.toJson(sneakers)).json);
  const wrap = (l) => ({ Properties: l });
  const v001 = { Header: { WKitJsonVersion: "0.0.1" }, Data: { RootChunk: { Properties: { ...current.Data.RootChunk, layers: current.Data.RootChunk.layers.map(wrap) } } } };
  const oldest = { Chunks: [{ Properties: { ...current.Data.RootChunk, layers: current.Data.RootChunk.layers.map(wrap) } }] };
  const same = (a, b) => JSON.stringify(a.layers) === JSON.stringify(b.layers);
  check(same(core.parseSetup(v001), opened.setup) && same(core.parseSetup(oldest), opened.setup), "the 0.0.1 and oldest JSON shapes read the same layers");

  // M2: finding an item's materials (behavior spec, section 1), on the test set.
  console.log("\nfind");
  let t1 = Date.now();
  const items = await core.loadItems(bridge, cache);
  check(items.length > 1500 && items.some((i) => i.name === "Sunny Ammo synthetic high-tops"), `clothing items: ${items.length}, with in-game names, in ${Date.now() - t1} ms`);
  const shoes = core.searchItems(items, "sunny ammo high-tops")[0];
  const jeans = core.searchItems(items, "Pants_03_basic_01")[0];
  check(shoes?.id === "Items.CasualShoes_01_basic_01" && jeans?.id === "Items.Pants_03_basic_01", `search: "sunny ammo high-tops" finds ${shoes?.id}; "Pants_03_basic_01" finds ${jeans?.id}`);
  t1 = Date.now();
  const shoeWalk = await core.itemMaterials(bridge, shoes);
  const ml = (look) => look.meshes.flatMap((m) => m.materials.filter((x) => x.multilayered));
  const fem = shoeWalk.looks.find((l) => l.body === "feminine"), mas = shoeWalk.looks.find((l) => l.body === "masculine");
  check(!!fem && !!mas && ml(fem)[0]?.setup === sneakers && /ml_s1_055_pma_shoe__converse_masksset\.mlmask$/.test(ml(fem)[0]?.mask ?? "") && fem.meshes[0].mesh.includes("_pwa_") && mas.meshes[0].mesh.includes("_pma_"),
    `sneakers walked in ${Date.now() - t1} ms: two bodies (pwa and pma meshes), each with red_yellow_graphic's setup and the converse mask set`);
  const jeansWalk = await core.itemMaterials(bridge, jeans);
  const jf = jeansWalk.looks.find((l) => l.body === "feminine");
  check(!!jf && jf.meshes[0].mesh.includes("l1_066"), `jeans: the feminine body wears ${jf?.meshes[0].mesh.split("\\").pop()} (spec: l1_066 rogue pants)`);
  const jacketPath = "base\\characters\\garment\\corp_arasaka\\torso\\t2_078_jacket__samurai\\t2_078_ma_jacket__samurai.mesh";
  const jacket = await core.meshMaterials(bridge, jacketPath);
  const def = jacket.find((l) => l.appearance === "default"), noBags = jacket.find((l) => l.appearance === "no_bags");
  check(ml({ meshes: [def] }).length === 2 && new Set(ml({ meshes: [def] }).map((x) => x.setup)).size === 1 && noBags?.materials.some((x) => /mesh_decal\.mt$/.test(x.base)),
    `jacket mesh: ${jacket.length} appearances; body and bags share one setup; no_bags hides parts with mesh_decal.mt`);
  const given = await core.openSetup(bridge, lib, cache, { gamePath: ml(fem)[0].setup }, ml(fem)[0].mask);
  check(given.maskFrom === "given" && given.masks?.name === "ml_s1_055_pma_shoe__converse_masksset", "opening a found setup uses the mask set its material names");

  // M2: colors for REDcode's 3D view (renderMaterials, first version: color only).
  console.log("\n3D view");
  const isPng = (u) => !!u && u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47;
  let t2 = Date.now();
  const shoeMaps = await core.renderMaterials(bridge, lib, cache, { mesh: fem.meshes[0].mesh, appearance: "red_yellow_graphic", materials: ["red_yellow_graphic", "dec_lights"] });
  // dec_lights has no color texture but glows (EmissiveColor amber, EmissiveEV 1.4): its glow goes as emissive
  // (REDcode #42) at 2 ** 0.4 = 1.32, capped at 1 for the viewer (ViewerGlowMost), the lit color under it black; for an older viewer (basic) the amber is painted in.
  const px = (u) => (isPng(u) ? PNG.sync.read(Buffer.from(u)).data : undefined);
  const lit = px(shoeMaps.dec_lights?.baseColor), glowing = px(shoeMaps.dec_lights?.emissive);
  const basicMaps = await core.renderMaterials(bridge, lib, cache, { mesh: fem.meshes[0].mesh, appearance: "red_yellow_graphic", materials: ["dec_lights"] }, undefined, undefined, { basic: true });
  const painted = px(basicMaps.dec_lights?.baseColor);
  const amber = (d) => d?.[0] === 255 && d?.[1] === 187 && d?.[2] === 0;
  check(isPng(shoeMaps.red_yellow_graphic?.baseColor) && shoeMaps.red_yellow_graphic.fidelity === "approximate" && amber(glowing) && lit?.[0] === 0 && Math.abs(shoeMaps.dec_lights.emissiveIntensity - 1) < 0.01 && core.glowIntensity(1.4) > 1.3 && Math.abs(core.viewerGlow(8, { width: 1, height: 1, data: new Uint8Array([147, 254, 255, 255]) }) - 1) < 0.01 && amber(painted) && !basicMaps.dec_lights.emissive,
    `sneakers in ${Date.now() - t2} ms: the layered material's color map; dec_lights glows amber at ${shoeMaps.dec_lights?.emissiveIntensity?.toFixed(2)} (emissive; 2 ** 0.4 capped at 1, as a strong cyan is, so a glow keeps its color), painted amber for an older viewer`);
  // Shine: the sneakers' eyelets are metal and their leather panels glossier than the canvas (seen 2026-11-30).
  {
    const grey = (u) => { const p = PNG.sync.read(Buffer.from(u)); let s = 0, hi = 0; for (let i = 0; i < p.data.length; i += 4) { s += p.data[i]; hi = Math.max(hi, p.data[i]); } return { avg: s / (p.data.length / 4) / 255, hi: hi / 255 }; };
    const r = shoeMaps.red_yellow_graphic;
    const rough = isPng(r?.roughness) ? grey(r.roughness) : undefined, metal = isPng(r?.metalness) ? grey(r.metalness) : undefined;
    check(!!rough && rough.avg > 0.4 && rough.avg < 0.9 && !!metal && metal.hi > 0.9 && metal.avg < 0.1 && !shoeMaps.dec_lights?.roughness,
      `sneakers' shine: roughness avg ${rough?.avg.toFixed(2)}, metal up to ${metal?.hi.toFixed(2)} (the eyelets), avg ${metal?.avg.toFixed(2)}; dec_lights sends none`);
  }
  // Bumps: the sneakers' layers and global normal baked into one normal map, sent green up with blue rebuilt
  // (the game's maps are green down with blue 0); a game pixel tilted down the image reads tilted up.
  {
    const n = isPng(shoeMaps.red_yellow_graphic?.normal) ? PNG.sync.read(Buffer.from(shoeMaps.red_yellow_graphic.normal)) : undefined;
    let tilted = 0, blueOk = true;
    if (n) for (let i = 0; i < n.data.length; i += 4) { if (n.data[i + 2] < 128) blueOk = false; if (n.data[i + 2] < 250) tilted++; }
    const one = core.viewerNormal({ width: 1, height: 1, data: new Uint8Array([128, 200, 0, 255]) }).data;
    check(!!n && blueOk && tilted > n.data.length / 40 && one[1] === 55 && one[2] > 128 && !shoeMaps.dec_lights?.normal,
      `sneakers' bumps: a normal map, ${n ? ((400 * tilted) / n.data.length).toFixed(0) : 0}% of it tilted, blue rebuilt; a game pixel's green 200 sent as ${one[1]}, blue ${one[2]}; dec_lights sends none`);
  }
  // The live shader (REDcode #43): sent beside the bake for a layered material, none for an older viewer or a
  // textured one. Its pixels against the bake are scripts/live-check.mjs's (it needs Chrome).
  {
    const live = shoeMaps.red_yellow_graphic?.live;
    const n = live?.uniforms?.edgematPlace?.length / 4;
    check(!!live && live.version === core.LiveVersion && live.glsl.includes("void edgematSurface(") && n > 5 && live.arrays.edgematMasks?.layers.length === n && isPng(live.arrays.edgematMasks.layers[0]) && !shoeMaps.dec_lights?.live && !basicMaps.dec_lights?.live,
      `sneakers' live shader: ${n} layers, samplers ${Object.keys(live?.arrays ?? {}).map((k) => k.replace("edgemat", "")).join(", ")}${live?.textures ? ", Global" : ""}; dec_lights sends none`);
  }
  // A neon sign on device_diode.mt names its glow color EmissiveColor1 (EDGEweb's run of 2026-12-03 found it
  // white): the default look's tubes glow cyan, the orange look's orange.
  {
    const sign = "base\\environment\\decoration\\advertising\\signage\\neon_japanese_text\\neon_24_open_arrow_a.mesh";
    const cyan = px((await core.renderMaterials(bridge, lib, cache, { mesh: sign, appearance: "default", materials: ["main_emissive1"] })).main_emissive1?.emissive);
    const orange = px((await core.renderMaterials(bridge, lib, cache, { mesh: sign, appearance: "orange", materials: ["main_emissive1_orange"] })).main_emissive1_orange?.emissive);
    check(cyan?.[0] === 0 && cyan?.[1] === 249 && cyan?.[2] === 255 && orange?.[0] === 255 && orange?.[1] === 114,
      `neon sign (device_diode.mt): glows ${cyan ? [...cyan.subarray(0, 3)].join(",") : "nothing"} by default, ${orange ? [...orange.subarray(0, 3)].join(",") : "nothing"} in its orange look`);
  }
  // Masks the .mlmask keeps small come out of WolvenKit's export in blocks; EDGEmat enlarges them smoothly,
  // as the game filters them (the white sneakers' dark patches had stairs, EDGEweb's run of 2026-11-30).
  {
    const set = await core.loadMaskSet(bridge, cache, { gamePath: "base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\textures\\ml_s1_055_pma_shoe__converse_masksset.mlmask" });
    const greyOf = (f) => { const p = PNG.sync.read(fs.readFileSync(f)); const g = new Uint8Array(p.width * p.height); for (let i = 0; i < g.length; i++) g[i] = p.data[i * 4]; return { g, side: p.width }; };
    const m1 = greyOf(set.files[1]);
    const blocky = new Uint8Array(16 * 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) blocky[y * 16 + x] = ((x >> 2) + (y >> 2)) % 2 ? 200 : 0;
    const tmpMask = path.join(os.tmpdir(), "edgemat-smoke-blocks.png");
    const img = new PNG({ width: 16, height: 16 });
    for (let i = 0; i < 256; i++) img.data.set([blocky[i], blocky[i], blocky[i], 255], i * 4);
    fs.writeFileSync(tmpMask, PNG.sync.write(img));
    core.smoothBlocks(tmpMask);
    const after = greyOf(tmpMask);
    check(core.blockSide(blocky, 16) === 4 && core.blockSide(m1.g, m1.side) === 1 && after.g[1 * 16 + 3] > 0 && after.g[1 * 16 + 3] < 200,
      `masks: a 4 px blocked mask is found and enlarged smoothly (${after.g[1 * 16 + 3]} between 0 and 200 at a block's edge); the sneakers' mask 1 (stored at 128 px) has no blocks left`);
  }
  t2 = Date.now();
  const jacketMaps = await core.renderMaterials(bridge, lib, cache, { mesh: jacketPath, appearance: "default" });
  check(Object.keys(jacketMaps).length === 5 && isPng(jacketMaps.bags?.baseColor) && isPng(jacketMaps.decals?.baseColor),
    `jacket in ${Date.now() - t2} ms: ${Object.keys(jacketMaps).length} materials, the two layered ones and three textured decals`);
  // EDGEmat #17: edgemat-core on its own (REDcode's sector view) has no library and an empty cache; a world
  // mesh's layered material must still come out as the library draws it, not a flat grey.
  {
    t2 = Date.now();
    const sidewalk = "base\\environment\\street\\common\\street_a_sidewalk_blank_a_w600_l900.mesh";
    const bare = fs.mkdtempSync(path.join(cache, "tmp-nolib-"));
    try {
      const withLib = Object.values(await core.renderMaterials(bridge, lib, cache, { mesh: sidewalk }))[0]?.baseColor;
      const without = Object.values(await core.renderMaterials(bridge, undefined, bare, { mesh: sidewalk }))[0]?.baseColor;
      const colours = (u) => {
        const p = PNG.sync.read(Buffer.from(u));
        const seen = new Set();
        for (let i = 0; i < p.data.length; i += 4 * 97) seen.add(`${p.data[i]},${p.data[i + 1]},${p.data[i + 2]}`);
        return seen.size;
      };
      check(isPng(withLib) && isPng(without) && Buffer.from(withLib).equals(Buffer.from(without)) && colours(without) > 100,
        `a world sidewalk without the library, on an empty cache, in ${Date.now() - t2} ms: the same color map as with it (${without ? colours(without) : 0} colours sampled)`);
    } finally {
      fs.rmSync(bare, { recursive: true, force: true });
    }
  }

  // M3: editing a setup and saving it into a project (design, "Phases"; behavior spec, sections 6, 9 and 10).
  console.log("\nedit and save");
  const jacketSetup = "base\\characters\\garment\\corp_arasaka\\torso\\t2_078_jacket__samurai\\textures\\ml_t2_078_ma_jacket__samurai.mlsetup";
  const js = await core.openSetup(bridge, lib, cache, { gamePath: jacketSetup });
  const tmp = path.join(cache, "smoke");
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const origFile = path.join(tmp, "orig.mlsetup"), sameFile = path.join(tmp, "same.mlsetup"), freshFile = path.join(tmp, "fresh.mlsetup");
  await bridge.extract(jacketSetup, origFile);
  await bridge.fromJson(sameFile, { json: JSON.stringify(core.setupToJson(js.setup)) });
  await bridge.fromJson(freshFile, { json: JSON.stringify(core.setupToJson({ ...js.setup, json: undefined })) });
  const fresh = core.parseSetup(JSON.parse((await bridge.fileToJson(freshFile)).json));
  check(fs.readFileSync(origFile).equals(fs.readFileSync(sameFile)) && core.sameSetup(fresh, js.setup),
    "an unedited setup writes back byte for byte; one written fresh (from an older JSON shape) reads back the same");
  const biggest = js.info.layers.filter((l) => l.shown).sort((a, b) => (b.share ?? 0) - (a.share ?? 0));
  const [bodyLayer, otherLayer] = [biggest[0].index, biggest[1].index];
  const toRed = core.patchFromWords(js.setup, bodyLayer, { color: "dark red" }, lib);
  let ed = core.applyLayerEdit(js.setup, bodyLayer, toRed.patch, lib);
  const leatherWords = core.patchFromWords(ed.setup, otherLayer, { surface: "leather standard clean", roughness: "glossy" }, lib);
  ed = core.applyLayerEdit(ed.setup, otherLayer, leatherWords.patch, lib);
  const shownAfter = core.withSetup(js, ed.setup, lib, cache).info.layers;
  check(shownAfter[bodyLayer].color?.plain.includes("red") && shownAfter[otherLayer].surface.title.startsWith("leather standard clean") && shownAfter[otherLayer].warnings.length === 0,
    `words to presets: layer ${bodyLayer} ${shownAfter[bodyLayer].color?.plain}; layer ${otherLayer} ${shownAfter[otherLayer].surface.title}, ${shownAfter[otherLayer].roughness?.plain}`);
  const refused = (patch) => { try { core.applyLayerEdit(ed.setup, bodyLayer, patch, lib); return false; } catch { return true; } };
  check(refused({ colorScale: "None" }) && refused({ colorScale: "abcdef_nope" }) && refused({ opacity: 9 }) && !refused({ opacity: 0.5 }),
    "refused: None as a preset, a color the surface lacks, opacity outside the game's range");
  const projDir = path.join(tmp, "smoke_project");
  fs.mkdirSync(path.join(projDir, "source", "archive"), { recursive: true });
  fs.writeFileSync(path.join(projDir, "smoke_project.cpmodproj"), "<WolvenKitProject />");
  const project = core.projectAt(projDir);
  let t3 = Date.now();
  const uses = await core.meshesUsing(bridge, jacketSetup, project.archive);
  check(uses.length === 3 && uses.every((u) => u.materials.includes("ml_t2_078_ma_jacket__samurai_masksset")),
    `meshes that use the jacket's setup, found in ${Date.now() - t3} ms: ${uses.map((u) => `${u.mesh.split("\\").pop()} (${u.materials.join(", ")})`).join("; ")}`);
  const target = core.newPathFor(jacketSetup, core.suffixFor(project.name));
  t3 = Date.now();
  const saved = await core.saveToProject(bridge, { setup: ed.setup, archive: project.archive, target, from: jacketSetup, meshes: uses.map((u) => u.mesh), suffix: core.suffixFor(project.name) });
  const back = core.parseSetup(JSON.parse((await bridge.fileToJson(path.join(project.archive, target))).json));
  let repointed = 0;
  for (const u of saved.meshes) {
    const looks = await core.meshMaterials(bridge, path.join(project.archive, u.mesh));
    const named = new Set(looks.flatMap((l) => l.materials.map((m) => m.setup?.toLowerCase())).filter(Boolean));
    if (named.has(target.toLowerCase()) && !named.has(jacketSetup.toLowerCase())) repointed++;
  }
  check(core.sameSetup(back, ed.setup) && saved.written.length === 4 && repointed === 3,
    `saved in ${Date.now() - t3} ms as ${target.split("\\").pop()}: the setup reads back with the edits; ${repointed} of 3 meshes name it and no longer the game's`);
  const again = await core.meshesUsing(bridge, target, project.archive);
  check(again.length === 3, "saving again finds the project's own copies of the meshes");
  const notFound = await core.meshesUsing(bridge, jacketSetup, project.archive);
  const second = await core.meshesUsing(bridge, jacketSetup, project.archive, 60, true, undefined, [target]);
  const resaved = await core.saveToProject(bridge, { setup: ed.setup, archive: project.archive, target, from: jacketSetup, meshes: second.map((u) => u.mesh), suffix: core.suffixFor(project.name) });
  check(notFound.length === 0 && second.length === 3 && resaved.written.length === 1 && resaved.meshes.length === 3,
    "the game's setup saved a second time: the project's meshes, already pointed at the saved copy, count; only the setup is written again");
  const fromProject = await core.openSetup(bridge, lib, cache, { file: path.join(project.archive, target) });
  const rogue = await core.openSetup(bridge, lib, cache, { gamePath: jf.meshes[0].materials.find((x) => x.multilayered).setup });
  check(fromProject.maskFrom === "material" && !!fromProject.composite && rogue.masks?.name === "ml_l1_066_wa_pants__rogue_masksset" && !!rogue.composite,
    `mask sets named by meshes: the saved setup opened from the project uses ${fromProject.masks?.name}; the rogue pants' setup, whose masks sit in another folder, uses ${rogue.masks?.name}`);

  // The Desk (design, "The Desk"): a game mesh on it, its setup edited there, shown in 3D, then put into a project.
  console.log("\nthe Desk");
  const deskMesh = "base\\characters\\garment\\player_equipment\\legs\\l1_012_pants__jeans_tight\\l1_012_pwa_pants__jeans_tight.mesh";
  const deskCache = path.join(tmp, "desk_cache");
  const desk = new core.Desk(deskCache);
  const deskFirst = desk.open("mesh", deskMesh).entry;
  const deskAgain = desk.open("mesh", deskMesh);
  const deskMaterial = (await core.meshMaterials(bridge, deskMesh, "default"))[0].materials.find((m) => m.multilayered && m.setup);
  const deskSetup = deskMaterial.setup;
  const deskFile = await desk.meshFile(bridge, deskFirst);
  const viaCopy = desk.open("mesh", deskFile);
  const drawn = async (mesh) => Buffer.from(Object.values(await core.renderMaterials(bridge, lib, deskCache, { mesh, appearance: "default" }))[0].baseColor);
  const beforeDesk = await drawn(deskFile);
  const deskOrig = await core.readSetup(bridge, { gamePath: deskSetup });
  const deskEdit = core.applyLayerEdit(deskOrig, 0, core.patchFromWords(deskOrig, 0, { color: "red" }, lib).patch, lib).setup;
  await desk.saveSetup(bridge, deskFirst, deskSetup, deskEdit);
  check(!deskAgain.created && deskAgain.entry.id === deskFirst.id && viaCopy.entry.id === deskFirst.id && desk.entries().length === 1 && desk.edited(deskFirst).length === 1
    && !beforeDesk.equals(await drawn(deskFile)) && beforeDesk.equals(await drawn(deskMesh)),
    "a mesh opened on the Desk again with no edits, or through its Desk copy, is the same entry; its setup saved there is its one edit; the entry's copy of the mesh shows it in 3D, the game's mesh keeps the game's colors");
  // Opened again once edited: a fresh variation, with the game's look and no edits of its own.
  const deskSecond = desk.open("mesh", deskMesh);
  const secondFile = await desk.meshFile(bridge, deskSecond.entry);
  const deskBlue = core.applyLayerEdit(deskOrig, 0, core.patchFromWords(deskOrig, 0, { color: "blue" }, lib).patch, lib).setup;
  const freshLook = beforeDesk.equals(await drawn(secondFile));
  await desk.saveSetup(bridge, deskSecond.entry, deskSetup, deskBlue);
  const twoLooks = !(await drawn(secondFile)).equals(await drawn(deskFile));
  check(deskSecond.created && deskSecond.entry.variation === 2 && core.deskLabel(deskSecond.entry).endsWith("variation 2") && freshLook && twoLooks && desk.duplicates().length === 1,
    "the mesh opened again once edited: a new entry, variation 2, with the game's look; edited blue, it shows blue while the first stays red");
  const deskProj = core.projectAt((fs.mkdirSync(path.join(tmp, "desk_project", "source", "archive"), { recursive: true }), path.join(tmp, "desk_project")));
  const deskTarget = core.newPathFor(deskSetup, "desk_project");
  const deskBoth = await desk.toProject(bridge, deskProj, "desk_project").then(() => "", (e) => e.message);
  t3 = Date.now();
  const added = await desk.toProject(bridge, deskProj, "desk_project", { ids: [deskFirst.id] });
  const deskBack = await core.readSetup(bridge, { file: path.join(deskProj.archive, deskTarget) });
  const deskPointed = await core.meshUses(bridge, deskProj.archive, deskMesh, [deskTarget]);
  check(deskBoth.includes("variation 2") && core.sameSetup(deskBack, deskEdit) && deskPointed.inProject && deskPointed.materials.length === 1 && added.written.length === 2 && !added.notes.length && added.added[0] === deskFirst.id,
    `both variations at once are refused; the first added to a project in ${Date.now() - t3} ms: its setup as ${deskTarget.split("\\").pop()}, and the mesh copied in and pointed at it`);
  const addedAgain = await desk.toProject(bridge, deskProj, "desk_project", { ids: [deskFirst.id] });
  check(addedAgain.written.length === 1 && addedAgain.setups[0]?.meshes.length === 1,
    "added again: only the setup is written, the mesh still pointed");
  // The project's copy pointed at another material (as a New Material does): a conflict.
  await core.applyMaterial(bridge, deskProj.archive, deskMesh, deskMaterial.name, "edgemat\\smoke\\other.mi");
  const conflicts = await desk.conflicts(bridge, deskProj, "desk_project", [deskFirst.id]);
  const keep = await desk.toProject(bridge, deskProj, "desk_project", { replace: false, ids: [deskFirst.id] });
  desk.remove(keep.added.filter((x) => !keep.kept.includes(x)));
  const keptOnDesk = !!desk.get(deskFirst.id) && desk.edited(deskFirst).length === 1;
  const replaced = await desk.toProject(bridge, deskProj, "desk_project", { replace: true, ids: [deskSecond.entry.id] });
  const deskRepointed = await core.meshUses(bridge, deskProj.archive, deskMesh, [deskTarget]);
  const nowBlue = core.sameSetup(await core.readSetup(bridge, { file: path.join(deskProj.archive, deskTarget) }), deskBlue);
  check(conflicts.length === 1 && conflicts[0].setups.length === 1 && !keep.written.length && keep.kept[0] === deskFirst.id && keptOnDesk
    && replaced.written.includes(deskMesh) && deskRepointed.materials.length === 1 && nowBlue,
    "the project's copy pointed elsewhere is a conflict: kept, nothing is written and Add and Clear leaves the entry and its edit on the Desk; variation 2 with replace: its mesh goes in, pointed at its blue setup");
  desk.remove([deskSecond.entry.id]);
  const deskGone = !fs.existsSync(secondFile) && desk.entries().length === 1;
  desk.clear();
  // A Desk from before entries had folders: one shared edit, copied into each entry.
  fs.mkdirSync(path.join(deskCache, "desk", "source", "archive", path.dirname(deskSetup)), { recursive: true });
  fs.copyFileSync(path.join(deskProj.archive, deskTarget), path.join(deskCache, "desk", "source", "archive", deskSetup));
  fs.writeFileSync(path.join(deskCache, "desk", "desk.json"), JSON.stringify({ entries: [{ kind: "mesh", path: deskMesh, added: "2026-10-25T00:00:00Z" }] }));
  const deskOld = new core.Desk(deskCache).entries();
  check(deskGone && deskOld.length === 1 && deskOld[0].id && deskOld[0].variation === 1 && desk.edited(deskOld[0]).length === 1 && !fs.existsSync(path.join(deskCache, "desk", "source")),
    "taking an entry off deletes its folder; a Desk from before entries had folders gets ids, and its shared edit is copied into the entry");
  const cleared = desk.clear();
  // A folder Windows held when its entry came off (an open setup or 3D view) is deleted when EDGEmat next starts.
  const kept = desk.open("mesh", deskMesh).entry;
  await desk.saveSetup(bridge, kept, deskSetup, deskEdit);
  const orphan = path.join(deskCache, "desk", "items", "0rphan00", "source", "archive");
  fs.mkdirSync(orphan, { recursive: true });
  fs.writeFileSync(path.join(orphan, "left.mlsetup"), "");
  desk.sweep();
  check(cleared && !fs.existsSync(path.dirname(path.dirname(orphan))) && desk.edited(kept).length === 1,
    "clearing answers that every folder went; a leftover folder of an entry no longer on the Desk is swept, a listed entry's edit stays");
  desk.clear();

  // The items that wear a mesh look, for REDnode's Console's addItem once a project changes the mesh.
  console.log("\nitems wearing a mesh");
  t3 = Date.now();
  const wornLeather = await core.itemsWearing(bridge, path.join(tmp, "worn_cache"), deskMesh, "leather");
  const wornMs = Date.now() - t3;
  const wornAll = await core.itemsWearing(bridge, path.join(tmp, "worn_cache"), deskMesh);
  check(wornLeather[0]?.items[0]?.id === "Items.Pants_01_basic_01" && wornLeather[0].items[0].body === "feminine" && wornAll.length > 5 && !wornAll.some((l) => l.appearance === "default")
    && core.addToInventory("Items.Pants_01_basic_01") === 'addItem("Items.Pants_01_basic_01")',
    `the slim-fits' leather look is worn by Items.Pants_01_basic_01 (feminine); ${wornAll.length} of its looks are worn by items; index built in ${wornMs} ms`);

  // Microblends cut the masks (owner's in-game check, 2026-10-26): the denim layer (mask near 0.55, lint_01)
  // hardly shows in the game, the piping (near 0.65, default) shows solid, the leather base covers the rest.
  console.log("\nmicroblends in the color map");
  const leatherDir = "base\\characters\\garment\\citizen_casual\\legs\\l1_012_pants__jeans_tight\\textures\\";
  const cutCache = path.join(tmp, "cut_cache");
  t3 = Date.now();
  const leatherCut = await core.openSetup(bridge, lib, cutCache, { gamePath: leatherDir + "leather.mlsetup" }, leatherDir + "ml_l1_012_wa_pants__jeans_tight.mlmask");
  const cutMs = Date.now() - t3;
  const share = (i) => leatherCut.info.layers[i].share ?? 0;
  check(share(0) > 0.75 && share(5) < 0.02 && share(6) > 0.03 && !!core.readMicroblend(cutCache, "base\\surfaces\\microblends\\lint_01.xbm"),
    `the slim-fits' leather: base ${(share(0) * 100).toFixed(1)}%, denim with lint ${(share(5) * 100).toFixed(1)}%, piping ${(share(6) * 100).toFixed(1)}%; opened with its microblends in ${cutMs} ms`);

  // The bake's color (bake.ts): presets read as linear, each surface's texture under its color. As light as
  // the flat color map, whose swatches show presets as the game draws them since 2026-12-22 (testing, "Color
  // check"; before, the swatches were screen values and the map far darker), and with the surface's grain in it.
  t3 = Date.now();
  const bakedFile = core.bakeColor(leatherCut, lib, cutCache);
  const bakeMs = Date.now() - t3;
  const lum = (file) => {
    const png = PNG.sync.read(fs.readFileSync(file));
    const v = [];
    for (let i = 0; i < png.width * png.height; i += 7) v.push((png.data[i * 4] + png.data[i * 4 + 1] + png.data[i * 4 + 2]) / 3);
    v.sort((a, b) => a - b);
    return { width: png.width, median: v[v.length >> 1], spread: v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)] };
  };
  const bakedLum = bakedFile ? lum(bakedFile) : undefined, flat = lum(leatherCut.composite.file);
  check(!!bakedLum && bakedLum.width === core.BakeSize && Math.abs(bakedLum.median - flat.median) <= 10 && bakedLum.spread > flat.spread,
    `the bake's color of the slim-fits' leather in ${bakeMs} ms: ${bakedLum?.width} px, median ${bakedLum?.median.toFixed(0)} against the flat map's ${flat.median.toFixed(0)}, with the surfaces' grain (spread ${bakedLum?.spread.toFixed(0)} against ${flat.spread.toFixed(0)})`);

  // Generate's first slice: a texture from a PNG, a textured .mi on metal_base, and one material of a mesh pointed at it.
  const genTex = "edgemat\\smoke\\uv_test_pattern_d01.xbm", mi = "edgemat\\smoke\\uv_test.mi";
  const slim = "base\\characters\\garment\\player_equipment\\legs\\l1_012_pants__jeans_tight\\l1_012_pma_pants__jeans_tight.mesh";
  t3 = Date.now();
  await core.writeTexture(bridge, project.archive, genTex, core.uvTestPattern(256, 4), "color");
  await core.writeTexturedMaterial(bridge, project.archive, mi, { baseColor: genTex, layerTile: 4 });
  await core.applyMaterial(bridge, project.archive, slim, "leather", mi);
  const xbm = JSON.parse((await bridge.fileToJson(path.join(project.archive, genTex))).json).Data.RootChunk;
  const slimLeather = (await core.meshMaterials(bridge, slim, "leather", project.archive))[0]?.materials[0];
  const unknown = await core.applyMaterial(bridge, project.archive, slim, "no_such_material", mi).then(() => "", (e) => e.message);
  check(xbm.setup.compression === "TCM_QualityColor" && Number(xbm.setup.isGamma) === 1 && xbm.width === 256 && slimLeather?.base === core.MetalBase && slimLeather.baseColor === genTex && unknown.includes("leather"),
    `a textured material in ${Date.now() - t3} ms: the texture imported as ${xbm.setup.compression}, ${xbm.width} px; the slim-fits' leather now reads ${slimLeather?.base} with ${slimLeather?.baseColor?.split("\\").pop()}; an unknown material name is refused with the mesh's names`);

  // Generate a material: an image made seamless, its maps, and the material on a garment (the repeat baked in) and plain.
  const ramp = { width: 301, height: 301, data: new Uint8Array(301 * 301 * 4) };
  for (let y = 0; y < 301; y++) for (let x = 0; x < 301; x++) ramp.data.set([Math.round((x * 255) / 300), Math.round((y * 255) / 300), 128, 255], (y * 301 + x) * 4);
  const before = core.seamScore(ramp), after = core.seamScore(core.makeSeamless(ramp));
  check(before > 50 && after < 2, `seamless: a colour ramp's wrap seam goes from ${before.toFixed(0)} to ${after.toFixed(2)} times the step inside (odd size, 301 px)`);
  // Dots on a 128 px lattice: 512 px wide tiles across; 560 px tall cuts dots at the bottom edge.
  const dots = { width: 512, height: 560, data: new Uint8Array(512 * 560 * 4) };
  for (let y = 0; y < 560; y++) for (let x = 0; x < 512; x++) {
    const dx = (x % 128) - 64, dy = (y % 128) - 64;
    dots.data.set(dx * dx + dy * dy < 38 * 38 ? [20, 20, 20, 255] : [250, 220, 30, 255], (y * 512 + x) * 4);
  }
  // Materials from a model: glow and the metal map in a .mi's values (EDGEmat #4, #6).
  const glowMi = core.texturedMaterialJson({ baseColor: core.WhiteTexture, baseColorScale: [0.5, 0.25, 1], metalnessMap: "x\\m01.xbm", metalnessScale: 1, emissive: { map: core.WhiteTexture, color: [255, 188, 0], ev: core.glowEV(3) } }).Data.RootChunk.values;
  const val = (k) => glowMi.find((e) => k in e)?.[k];
  check(core.glowEV(1) === 1 && core.glowEV(2) === 2 && val("EmissiveEV") === 2.585 && val("EmissiveColor")?.Green === 188 && val("Emissive")?.DepotPath.$value === core.WhiteTexture && val("BaseColorScale")?.Z === 1 && val("Metalness")?.DepotPath.$value === "x\\m01.xbm",
    `materials from a model: glow at EV ${core.glowEV(3)} for strength 3 (1 + log2), its color as 0 to 255, white for a whole part; a color factor and a metal map`);
  check(core.glowEV(1 / 4) === 1 && core.glowDim(1 / 4) === 1 / 4 && core.glowEV(1 / 256) === 1 && core.glowDim(1 / 256) === 1 / 256 && core.glowDim(1) === 1 && core.glowDim(4) === 1,
    "materials from a model: EV stops at 1, since the game shows no glow at 0 or below; under it the color dims instead");
  const dotsTile = core.tiling(dots), rampTile = core.tiling(ramp), seamTile = core.tiling(core.makeSeamless(ramp));
  check(dotsTile.across && !dotsTile.down && !rampTile.across && !rampTile.down && seamTile.across && seamTile.down,
    `tiling: dots tile across, not down (cut at the bottom); a ramp neither way; the ramp made seamless both ways`);
  // Normal maps' green points down the image, as the game reads it (test "Normal check", #11): on a dome,
  // the side nearer the image's top has low green.
  const dome = { width: 64, height: 64, data: new Uint8Array(64 * 64 * 4) };
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const d = Math.hypot(x - 32, y - 32) / 20, v = d < 1 ? Math.round(255 * Math.sqrt(1 - d * d)) : 0;
    dome.data.set([v, v, v, 255], (y * 64 + x) * 4);
  }
  const green = (img, y) => img.data[(y * 64 + 32) * 4 + 1];
  const nDown = core.normalMap(dome, 8), nUp = core.normalMap(dome, 8, true);
  check(green(nDown, 20) + 10 < green(nDown, 44) && green(nUp, 20) > green(nUp, 44) + 10,
    `normal maps: green down by default (a dome's upper side ${green(nDown, 20)}, lower side ${green(nDown, 44)}), as the game reads it; green up on request`);
  t3 = Date.now();
  const newMat = await core.makeMaterial(bridge, project.archive, { name: "Smoke Test Ramp", image: core.writePng(ramp), repeat: 3, shine: "glossy", made: { words: "a ramp" } }, [{ mesh: slim, material: "flames_blue_pink" }]);
  const readRoot = async (p) => JSON.parse((await bridge.fileToJson(path.join(project.archive, p))).json).Data.RootChunk;
  const flames = (await core.meshMaterials(bridge, slim, "flames_blue_pink", project.archive))[0]?.materials[0];
  const plainTile = (await readRoot(newMat.mi)).values.find((v) => v.LayerTile !== undefined)?.LayerTile;
  const bakedTile = (await readRoot(newMat.applied[0].mi)).values.find((v) => v.LayerTile !== undefined)?.LayerTile;
  const baked = await readRoot(`${newMat.folder}\\smoke_test_ramp_x3_d01.xbm`), nrm = await readRoot(`${newMat.folder}\\smoke_test_ramp_n01.xbm`), rgh = await readRoot(`${newMat.folder}\\smoke_test_ramp_r01.xbm`);
  // On a garment the bumps lie over its folds: one normal map of EDGEmat's, named after the folds' map.
  const folded = flames?.normal?.startsWith(`${newMat.folder}\\smoke_test_ramp_x3_`) ? await readRoot(flames.normal) : undefined;
  check(newMat.applied[0]?.how === "repeat in the texture" && /_n01\.xbm$/.test(flames?.normal ?? "") && folded?.setup.group === "TEXG_Generic_Normal" && folded.width === 2048 && flames.baseColor.endsWith("_x3_d01.xbm")
    && plainTile === 3 && bakedTile === 1 && baked.width === 2048 && nrm.setup.group === "TEXG_Generic_Normal" && rgh.setup.group === "TEXG_Generic_Grayscale" && newMat.raw.every((f) => fs.existsSync(f)),
    `a material from an image in ${Date.now() - t3} ms: on the slim-fits (a garment) the repeat is baked into a ${baked.width} px texture at LayerTile ${bakedTile}, its bumps laid over the garment's folds in ${flames?.normal?.split("\\").pop()}; the plain material repeats at LayerTile ${plainTile} with its own normal and roughness maps; the image and its record are in source\\raw`);
  // Bumps Flat over it: the garment's own folds alone, found in the game's mesh though the project's wears EDGEmat's map.
  t3 = Date.now();
  await core.makeMaterial(bridge, project.archive, { name: "Smoke Test Flat", image: core.writePng(ramp), repeat: 3, bumps: 0 }, [{ mesh: slim, material: "flames_blue_pink" }]);
  const flatOn = (await core.meshMaterials(bridge, slim, "flames_blue_pink", project.archive))[0]?.materials[0];
  check(/_n01\.xbm$/.test(flatOn?.normal ?? "") && !flatOn.normal.startsWith("edgemat") && flatOn.baseColor.startsWith("edgemat\\materials\\smoke_test_flat\\"),
    `a material with Bumps Flat in ${Date.now() - t3} ms, over one with bumps: the garment keeps ${flatOn?.normal?.split("\\").pop()}, its own folds, from the game's mesh`);

  // A part's game surface and game material (EDGEmat #12): a one-layer setup, nothing embedded; what suits any shape.
  t3 = Date.now();
  const part = await core.useSurface(bridge, lib, project.archive, slim, "flames_blue_pink", { surface: "car paint metallic", color: "dark red", tile: 2 });
  const partMi = JSON.parse((await bridge.fileToJson(path.join(project.archive, part.mi))).json).Data;
  const partSetup = core.parseSetup(JSON.parse((await bridge.fileToJson(path.join(project.archive, part.setup))).json));
  const worn = (await core.partsOf(bridge, lib, project.archive, slim)).parts.find((p) => p.name === "flames_blue_pink");
  const glowFit = await core.materialFit(bridge, "base\\environment\\architecture\\common\\shop\\textures\\z_emissive_blue.mi");
  const decalFit = await core.materialFit(bridge, "base\\surfaces\\textures\\decals\\blood\\blood_b.mi");
  check(partMi.EmbeddedFiles.length === 0 && partSetup.layers.length === 1 && partSetup.layers[0].matTile === 2 && /car_paint_metallic/.test(partSetup.layers[0].material)
    && worn?.wears.kind === "surface" && glowFit.fits && glowFit.glow && !decalFit.fits,
    `a part's game surface in ${Date.now() - t3} ms: ${worn?.wears.plain}, one layer at tiling 2, its .mi naming its own setup with nothing embedded; z_emissive_blue suits any shape (glows), a blood decal does not (${decalFit.why})`);

  // The image services, against a stand-in server: no network, no key.
  const http = await import("node:http");
  const onePng = core.writePng({ width: 4, height: 4, data: new Uint8Array(64).fill(200) }).toString("base64");
  const seen = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push({ url: req.url, body, key: req.headers["x-goog-api-key"] ?? req.headers.authorization });
      const send = (status, j) => { res.statusCode = status; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(j)); };
      if (req.url.startsWith("/slow")) return setTimeout(() => send(200, {}), 3000);
      if ((req.headers.authorization ?? "") === "Bearer bad") return send(401, { error: { message: "Incorrect API key provided" } });
      if (req.url.startsWith("/v1beta/models?")) return send(200, { models: [
        { name: "models/gemini-2.5-flash-image", displayName: "Nano Banana", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/imagen-4.0-generate-001", supportedGenerationMethods: ["predict"] },
        { name: "models/gemini-3.1-flash-lite-image", displayName: "Nano Banana 2 Lite", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-3-pro-image", displayName: "Nano Banana Pro", supportedGenerationMethods: ["generateContent"] },
      ] });
      if (req.url.includes(":generateContent")) {
        const j = JSON.parse(body);
        const text = j.contents[0].parts.find((p) => p.text)?.text ?? "";
        if (text.includes("blocked")) return send(200, { promptFeedback: { blockReason: "SAFETY" } });
        if (j.generationConfig.imageConfig.imageSize) return send(400, { error: { message: "imageSize is not supported for this model" } });
        if (text.includes("recite") && (text.includes("always") || !text.includes("original design"))) return send(200, { candidates: [{ finishReason: "IMAGE_RECITATION" }] });
        return send(200, { candidates: [{ content: { parts: [{ text: "here" }, { inlineData: { mimeType: "image/png", data: onePng } }] } }], usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 1290, totalTokenCount: 1302 } });
      }
      if (req.url === "/v1/models") return send(200, { data: [{ id: "gpt-image-1-mini" }, { id: "gpt-4o" }, { id: "gpt-image-2.5-flare" }] });
      if (req.url === "/v1/images/generations") {
        // A model that takes 1024 only refuses a bigger size by name (#9).
        const j = JSON.parse(body);
        if (j.model === "gpt-image-1-mini" && j.size !== "1024x1024") return send(400, { error: { message: `Invalid value: '${j.size}'. Supported values are: '1024x1024'. (param: size)` } });
        return send(200, { data: [{ b64_json: onePng }], usage: { input_tokens: 9, output_tokens: 4160, total_tokens: 4169 } });
      }
      if (req.url === "/v1/images/edits") {
        // A form with the pictures as files.
        if (!/^multipart\/form-data; boundary=/.test(req.headers["content-type"] ?? "") || !body.includes('name="image[]"; filename="picture1.png"')) return send(400, { error: { message: "no image" } });
        return send(200, { data: [{ b64_json: onePng }] });
      }
      send(404, { error: { message: "no such route" } });
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const gm = await core.listModels("gemini", { key: "k1", base });
    const gi = await core.generateImage("gemini", "gemini-2.5-flash-image", core.texturePrompt("brown leather", "fine"), { key: "k1", base });
    const blocked = await core.generateImage("gemini", "gemini-3-pro-image", "blocked words", { key: "k1", base }).then(() => "", (e) => e.message);
    const om = await core.listModels("openai", { key: "k2", base });
    const oi = await core.generateImage("openai", "gpt-image-2.5-flare", "brick", { key: "k2", base, quality: "low" });
    const refused = await core.listModels("openai", { key: "bad", base }).then(() => "", (e) => e.message);
    const slow = await core.listModels("openai", { key: "k2", base: `${base}/slow`, timeoutMs: 300 }).then(() => "", (e) => e.message);
    const gen = seen.filter((s) => s.url.includes(":generateContent"));
    check(gm.map((m) => m.id).join() === "gemini-3-pro-image,gemini-2.5-flash-image,gemini-3.1-flash-lite-image" &&core.readPng(gi.bytes).width === 4 && gen.length === 3 && gen[0].key === "k1"
      && blocked.includes("blocked (SAFETY)") && om.map((m) => m.id).join() === "gpt-image-2.5-flare,gpt-image-1-mini" && core.readPng(oi.bytes).width === 4
      && JSON.parse(seen.find((s) => s.url === "/v1/images/generations").body).quality === "low" && refused.includes("refused the key") && refused.includes("Incorrect API key") && slow.includes("No answer"),
      `image services (stand-in): Gemini lists ${gm.length} image models and retries without a size; a blocked prompt says why; OpenAI lists ${om.length}; a bad key: "${refused}"; a slow answer: "${slow}"`);
    const recited = await core.generateImage("gemini", "gemini-2.5-flash-image", "recite dots", { key: "k1", base });
    const always = await core.generateImage("gemini", "gemini-2.5-flash-image", "recite dots always", { key: "k1", base }).then(() => "", (e) => e.message);
    check(core.readPng(recited.bytes).width === 4 && recited.prompt.includes("original design") && always.includes("IMAGE_RECITATION"),
      `image services (stand-in): Gemini's IMAGE_RECITATION is asked once more, reworded; twice says why: "${always}"`);
    // A size (#9): 2048 sent as such; refused by name, once more at 1024; Gemini's 1K and 2K; usage carried.
    const big = await core.generateImage("openai", "gpt-image-2.5-flare", "a sheet of four views", { key: "k2", base, size: 2048 });
    const bigSent = JSON.parse(seen.findLast((s) => s.url === "/v1/images/generations").body).size;
    const small = await core.generateImage("openai", "gpt-image-1-mini", "a sheet of four views", { key: "k2", base, size: 2048 });
    const smallSent = seen.filter((s) => s.url === "/v1/images/generations").slice(-2).map((s) => JSON.parse(s.body).size).join(" then ");
    // The stand-in answers 400 to any Gemini imageSize, so the size sent is read from what it saw.
    await core.generateImage("gemini", "gemini-3-pro-image", "a sheet", { key: "k1", base, size: 1024 });
    const oneK = JSON.parse(seen.filter((s) => s.url.includes(":generateContent")).at(-2).body).generationConfig.imageConfig.imageSize;
    const gUse = await core.generateImage("gemini", "gemini-3-pro-image", "a sheet", { key: "k1", base });
    const twoK = JSON.parse(seen.filter((s) => s.url.includes(":generateContent")).at(-2).body).generationConfig.imageConfig.imageSize;
    check(big.size === 2048 && bigSent === "2048x2048" && big.usage?.outputTokens === 4160 && small.size === 1024 && smallSent === "2048x2048 then 1024x1024" && small.notes?.[0]?.includes("refused 2048x2048")
      && oneK === "1K" && twoK === "2K" && gUse.usage?.totalTokens === 1302,
      `image services (stand-in): a size: OpenAI sent ${bigSent} (usage ${big.usage?.outputTokens} output tokens); a model that refuses it: ${smallSent} ("${small.notes?.[0]}"); Gemini ${oneK} for 1024, ${twoK} by default (usage ${gUse.usage?.totalTokens} tokens)`);
    const picture = { bytes: core.writePng({ width: 4, height: 4, data: new Uint8Array(64).fill(90) }), mime: "image/png" };
    const ge = await core.editImage("gemini", "gemini-3-pro-image", "make it red", [picture], { key: "k1", base });
    const sentGemini = JSON.parse(seen.filter((s) => s.url.includes(":generateContent")).at(-1).body);
    const oe = await core.editImage("openai", "gpt-image-2.5-sunburst", "make it red", [picture], { key: "k2", base, size: 1536 });
    const sentOpenai = seen.findLast((s) => s.url === "/v1/images/edits").body;
    check(core.readPng(ge.bytes).width === 4 && sentGemini.contents[0].parts[0].inlineData?.mimeType === "image/png" && sentGemini.contents[0].parts[1].text === "make it red"
      && core.readPng(oe.bytes).width === 4 && sentOpenai.includes("gpt-image-2.5-sunburst") && sentOpenai.includes("1536x1536"),
      "image services (stand-in): pictures changed by words, Gemini with the picture inline, OpenAI as a form with the picture as a file; the Lite model listed last");
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
} finally {
  bridge.stop();
}
const failed = checks.filter((c) => !c).length;
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
