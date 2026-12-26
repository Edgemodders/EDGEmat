// The live check (M5 step 2; REDcode #43): EDGEmat's live shader beside its bake. For each layered material
// of the meshes given, the shader is drawn on a flat UV square at the bake's size in headless Chrome (WebGL2,
// hosted as REDcode hosts it, scripts/live-check.html) and compared pixel by pixel with the baked color,
// roughness, metal and bumps. They should agree but for small differences: the shader cuts microblends per
// pixel where the bake cuts them on the 512 px mask grid, and its mipmaps are the GPU's.
//
//   node scripts/live-check.mjs [--out <dir>] [--chrome <chrome.exe>] [--swiftshader] [mesh[@look] ...]
//
// Needs `npm run build` first, the game and REDbridge (found as the smoke test finds them), the library in
// EDGEmat's cache (`npm run smoke` builds it) and Chrome (or Edge). With no meshes given: the Arasaka jacket
// and the sneakers. Writes each material's shader color, roughness, bumps and a color difference (four times
// brighter) as PNGs to look at. Fails when a shader does not compile or a material's color is far off.

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { freshOwnFolder } from "./ownFolder.mjs";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const out = flag("--out") ?? path.join(os.tmpdir(), "edgemat-live-check");
const chromeArg = flag("--chrome");
const swiftshader = args.includes("--swiftshader") ? (args.splice(args.indexOf("--swiftshader"), 1), true) : false;
const meshes = args.length ? args : [
  "base\\characters\\garment\\corp_arasaka\\torso\\t2_078_jacket__samurai\\t2_078_ma_jacket__samurai.mesh@default",
  "base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\s1_055_pwa_shoe__converse.mesh@red_yellow_graphic",
];
const chrome = chromeArg ?? [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => fs.existsSync(p));
if (!chrome) { console.error("FAIL: no Chrome or Edge found; pass --chrome <path>"); process.exit(1); }

/** How far off a material's color may be on average (0 to 255) before the check fails. */
const MostMeanColorDiff = 4;

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) { console.error("FAIL: no game folder or REDbridge.exe found"); process.exit(1); }
const cache = core.defaultCacheDir();
const lib = core.loadLibrary(cache);
if (!lib) { console.error("FAIL: no library in the cache: run npm run smoke first"); process.exit(1); }
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.on("error", (e) => console.error(`bridge error: ${e.message}`));
bridge.start();
freshOwnFolder(out);
fs.mkdirSync(out, { recursive: true });

// Headless Chrome, driven over its DevTools port with Node's own WebSocket.
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-live-chrome-"));
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--allow-file-access-from-files", ...(swiftshader ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : []), "about:blank"], { stdio: "ignore" });
const portFile = path.join(profile, "DevToolsActivePort");
for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 100));
const port = Number(fs.readFileSync(portFile, "utf8").split("\n")[0]);
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let nextId = 1;
const waiting = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); } };
const send = (method, params = {}) => new Promise((r) => { const id = nextId++; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });

const b64 = (u) => (u ? Buffer.from(u).toString("base64") : undefined);
let failed = 0;

/**
 * Draws `live` (with `uniforms` in place of its own, when given) in Chrome and compares it with the baked
 * maps `r`, into the folder `name` under `out`. Prints the result; false when it failed.
 */
async function drawAndCompare(name, live, r, uniforms) {
  // Every image repeats past the UV square, as the game's do (#29: clamped masks lost every layer but the base
  // where a mesh's UVs run past 1, on half the dumpster). The flat square below cannot show it, so it is checked here.
  const clamped = [...Object.entries(live.arrays), ...Object.entries(live.textures ?? {})].filter(([, a]) => !a.repeat).map(([k]) => k);
  if (clamped.length) { console.log(`  ${name}: FAIL, not repeated past the UV square: ${clamped.join(", ")}`); return false; }
  const sizes = Object.entries(live.arrays).map(([k, a]) => `${k.replace("edgemat", "")} ${a.layers.length}`).join(", ");
  const bytes = Object.values(live.arrays).reduce((s, a) => s + a.layers.reduce((t, l) => t + l.length, 0), 0) + Object.values(live.textures ?? {}).reduce((s, t) => s + t.png.length, 0);
  const page = path.join(out, name);
  fs.mkdirSync(page, { recursive: true });
  const data = {
    size: core.BakeSize ?? 1024,
    live: {
      glsl: live.glsl,
      arrays: Object.fromEntries(Object.entries(live.arrays).map(([k, a]) => [k, { layers: a.layers.map(b64), colour: a.colour, repeat: a.repeat }])),
      textures: Object.fromEntries(Object.entries(live.textures ?? {}).map(([k, t]) => [k, { png: b64(t.png), colour: t.colour, repeat: t.repeat }])),
      uniforms: uniforms ?? live.uniforms,
    },
    baked: { baseColor: b64(r.baseColor), roughness: b64(r.roughness), metalness: b64(r.metalness), normal: b64(r.normal) },
  };
  fs.writeFileSync(path.join(page, "data.js"), `window.DATA = ${JSON.stringify(data)};\n`);
  fs.copyFileSync(new URL("./live-check.html", import.meta.url), path.join(page, "index.html"));
  fs.writeFileSync(path.join(page, "shader.glsl"), live.glsl);
  await send("Page.navigate", { url: pathToFileURL(path.join(page, "index.html")).href });
  let result;
  for (let i = 0; i < 600 && !result; i++) {
    await new Promise((res) => setTimeout(res, 250));
    const e = await send("Runtime.evaluate", { expression: "window.edgematDone ? window.edgematDone.then((r) => JSON.stringify(r)) : null", awaitPromise: true, returnByValue: true });
    if (e.result?.result?.value) result = JSON.parse(e.result.result.value);
  }
  if (!result) { console.log(`  ${name}: FAIL, the page gave no result`); return false; }
  if (result.error) { console.log(`  ${name}: FAIL, ${result.error}`); return false; }
  for (const [k, v] of Object.entries(result.images)) fs.writeFileSync(path.join(page, `shader.${k}.png`), Buffer.from(v, "base64"));
  for (const k of ["baseColor", "roughness", "metalness", "normal"]) if (r[k]) fs.writeFileSync(path.join(page, `baked.${k}.png`), Buffer.from(r[k]));
  const s = result.stats;
  const bad = !s.color || s.color.meanDiff > MostMeanColorDiff || result.glError !== 0 || result.unknownUniforms.length;
  console.log(`  ${name}: ${bad ? "FAIL" : "ok"}; ${Object.keys(live.uniforms).length} uniforms, ${result.units} samplers (${sizes}${live.textures ? ", global normal" : ""}), ${(bytes / 1048576).toFixed(1)} MB of images`);
  console.log(`    color: mean diff ${s.color?.meanDiff} of 255, ${s.color?.within8}% within 8, ${s.color?.within24}% within 24`);
  console.log(`    roughness: mean diff ${s.roughness.meanDiff}, ${s.roughness.within8}% within 8; metal: mean diff ${s.metalness.meanDiff}, ${s.metalness.within8}% within 8`);
  console.log(`    bumps: mean ${s.normal.meanDegrees} degrees apart, ${s.normal.within5}% within 5${s.normal.baked ? "" : " (the bake has none: against flat)"}`);
  if (result.glError || result.unknownUniforms.length) console.log(`    GL error ${result.glError}; uniforms the shader does not declare: ${result.unknownUniforms.join(", ") || "none"}`);
  return !bad;
}

try {
  for (const m of meshes) {
    const [mesh, appearance] = m.split("@");
    const t0 = Date.now();
    const maps = await core.renderMaterials(bridge, lib, cache, { mesh, appearance }, (line) => console.log(`  log: ${line}`));
    console.log(`\n${path.basename(mesh)}${appearance ? ` @ ${appearance}` : ""}: ${Object.keys(maps).length} materials in ${Date.now() - t0} ms`);
    for (const [name, r] of Object.entries(maps)) {
      if (!r.live) { console.log(`  ${name}: no live shader (not layered)`); continue; }
      if (!(await drawAndCompare(`${path.basename(mesh, ".mesh")}.${name}`, r.live, r))) failed++;
    }
  }

  // A drag in the setup editor: numbers changed on the first mesh's first layered material, as the editor
  // makes them (applyLayerEdit, withSetup). The shader keeps its shape, so the view is sent the new numbers
  // alone; the old shader with them must draw what a new bake of the edit shows. A new surface changes the shape.
  const [mesh, appearance] = meshes[0].split("@");
  const use = (await core.meshMaterials(bridge, mesh, appearance))[0]?.materials.find((u) => u.multilayered && u.setup);
  if (use) {
    console.log(`\nAn edit to ${use.name} (${path.basename(use.setup)}):`);
    const opened = await core.openSetup(bridge, lib, cache, { gamePath: use.setup }, use.mask);
    const drawn = async (o) => {
      let sent;
      const maps = await core.renderMaterials(bridge, lib, cache, { mesh, appearance, materials: [use.name] }, () => {}, () => o, { onLive: (s) => (sent = s) });
      return { r: maps[use.name], sent };
    };
    const before = await drawn(opened);
    // The layer that shows most, given a new tile, offset, opacity and the surface's next color.
    const k = opened.info.layers.map((l, i) => ({ i, share: l.shown && i < (opened.masks?.count ?? 0) ? l.share ?? 0 : -1 })).sort((x, y) => y.share - x.share)[0].i;
    const layer = opened.setup.layers[k];
    const t = core.templateOf(lib, layer.material);
    const colors = t ? core.presetNames(t, "colorScale") : [];
    const nextColor = colors[(colors.indexOf(layer.colorScale) + 1) % Math.max(1, colors.length)];
    const numbers = core.applyLayerEdit(opened.setup, k, { matTile: layer.matTile * 1.5, offsetU: layer.offsetU + 0.13, opacity: Math.max(0.3, layer.opacity * 0.7), ...(nextColor ? { colorScale: nextColor } : {}) }, lib).setup;
    const edited = core.withSetup(opened, numbers, lib, cache);
    const after = await drawn(edited);
    const u = core.liveUniforms(edited, lib, cache, before.sent?.global);
    const same = !!u && !!before.sent && u.shape === before.sent.shape;
    console.log(`  layer ${k}: tile, offset, opacity${nextColor ? ` and color (${layer.colorScale} to ${nextColor})` : ""}: ${same ? "ok, the same shape: uniforms alone" : "FAIL, the shape changed"}`);
    if (!same) failed++;
    // The edit must show: the bakes before and after differ.
    const { PNG } = require("pngjs");
    const a = PNG.sync.read(Buffer.from(before.r.baseColor)), b = PNG.sync.read(Buffer.from(after.r.baseColor));
    let moved = 0;
    for (let i = 0; i < a.data.length; i += 4) if (Math.max(...[0, 1, 2].map((c) => Math.abs(a.data[i + c] - b.data[i + c]))) > 8) moved++;
    const share = (100 * moved) / (a.data.length / 4);
    console.log(`  the edit changes ${share.toFixed(1)}% of the baked color by more than 8 of 255${share < 1 ? ": FAIL, too little to tell" : ""}`);
    if (share < 1) failed++;
    if (u && !(await drawAndCompare(`edit.${use.name}`, before.r.live, after.r, u.uniforms))) failed++;
    // A new surface: another template's textures, so a new shape.
    const other = lib.templates.find((x) => x.path.toLowerCase() !== layer.material.toLowerCase() && x.textures?.color && !opened.setup.layers.some((l) => l.material.toLowerCase() === x.path.toLowerCase()));
    if (other) {
      const swapped = core.withSetup(opened, core.applyLayerEdit(opened.setup, k, { material: other.path }, lib).setup, lib, cache);
      await core.loadSurfaceTextures(bridge, lib, cache, [other.path]);
      const v = core.liveUniforms(swapped, lib, cache, before.sent?.global);
      const changed = !!v && v.shape !== before.sent?.shape;
      console.log(`  layer ${k}: a new surface (${path.basename(other.path)}): ${changed ? "ok, a new shape: drawn again" : "FAIL, the shape did not change"}`);
      if (!changed) failed++;
    }
  }
  console.log(`\nrenderer: headless Chrome${swiftshader ? " (SwiftShader)" : ""}; pictures in ${out}`);
} finally {
  ws.close();
  browser.kill();
  bridge.stop?.();
  setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 500);
}
console.log(failed ? `FAIL: ${failed} material(s)` : "PASS");
process.exit(failed ? 1 : 0);
