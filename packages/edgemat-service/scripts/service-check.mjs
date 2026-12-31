// The service check (design, "Match a picture", T4), outside the game: the built service with a stand-in for
// REDnode's "rednode" package, over a REDbridge of its own. 1. match names surfaces for a picture and its
// answer is plain JSON. 2. build puts a layered material on a mesh in a scratch project. 3. A caller's mistakes
// are named. 4. A caller that gives up stops the work. 5. service.json describes both functions. The stand-in
// is not REDnode: how the service runs in the game is a test of its own (docs/testing.md, "Match service").
//
//   npm run check     (from packages/edgemat-service; reads the game's files, writes only a temporary folder)
//   node scripts/service-check.mjs --project <new folder>     only makes the project the test in the game builds into

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { freshOwnFolder } from "../../../extensions/edgemat/scripts/ownFolder.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "..");
const core = createRequire(import.meta.url)("../../../extensions/edgemat/dist/core.js");
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true), choice = core.resolveBridge(settings);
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
/** A picture: green paint with a rust-brown patch. */
function picture() {
  const img = { width: 256, height: 256, data: new Uint8Array(256 * 256 * 4) };
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = ((x * 7919 + y * 104729) % 13) - 6;
    const c = x > 160 && y > 90 ? [112, 62, 34] : [58, 96, 66];
    img.data.set([...c.map((v) => v + n), 255], (y * 256 + x) * 4);
  }
  return core.writePng(img);
}
const mesh = "edgemat\\tests\\service\\dumpster.mesh";
async function dumpster(archive) {
  const at = core.onDisk(archive, mesh);
  fs.mkdirSync(path.dirname(at), { recursive: true });
  await bridge.extract("base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh", at);
}

const projectAt = process.argv.indexOf("--project");
if (projectAt >= 0) {
  const dir = path.resolve(process.argv[projectAt + 1] ?? "");
  let code = 0;
  try {
    freshOwnFolder(dir);
    for (const d of ["archive", "raw", "resources"]) fs.mkdirSync(path.join(dir, "source", d), { recursive: true });
    const name = path.basename(dir);
    fs.writeFileSync(path.join(dir, `${name}.cpmodproj`), `<?xml version="1.0" encoding="utf-8"?>\r\n<CP77Mod xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">\r\n  <Name>${name}</Name>\r\n</CP77Mod>\r\n`);
    fs.writeFileSync(path.join(dir, "picture.png"), picture());
    await dumpster(path.join(dir, "source", "archive"));
    const { parts } = await core.partsOf(bridge, undefined, path.join(dir, "source", "archive"), mesh);
    console.log(`Made ${dir}: ${mesh}, its parts ${parts.map((p) => p.name).join(", ")}`);
  } catch (e) {
    console.error(`FAIL: ${e.message}`);
    code = 1;
  }
  bridge.stop();
  process.exit(code);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-service-"));
try {
  // The service beside a stand-in "rednode" package.
  const state = (globalThis.__rednode = { signal: null, bridge: (method, params) => bridge.connection.sendRequest(method, params) });
  const stand = path.join(work, "node_modules", "rednode");
  fs.mkdirSync(stand, { recursive: true });
  fs.writeFileSync(path.join(stand, "package.json"), JSON.stringify({ name: "rednode", type: "module", main: "index.js" }));
  fs.writeFileSync(path.join(stand, "index.js"), "const s = globalThis.__rednode;\nexport const kernel = { bridge: async () => ({ version: null, call: s.bridge }) };\nexport const service = { signal: () => s.signal, caller: () => ({ id: 'check', name: 'Check' }) };\n");
  fs.copyFileSync(path.join(root, "dist", "service.mjs"), path.join(work, "service.mjs"));
  const service = await import(pathToFileURL(path.join(work, "service.mjs")).href);
  check(Object.keys(service).sort().join() === "build,match", `it offers ${Object.keys(service).sort().join(" and ")}`);

  const file = path.join(work, "picture.png");
  fs.writeFileSync(file, picture());

  let t = Date.now();
  const m = await service.match({ file, words: "metal painted", candidates: 3 });
  console.log(`1. ${m.regions.length} colors in ${((Date.now() - t) / 1000).toFixed(1)} s: ${m.regions.map((r) => `${r.color.plain} ${Math.round(r.share * 100)}% -> ${r.surfaces[0]?.title}`).join("; ")}`);
  check(m.regions.length === 2 && m.regions[0].region === 1 && m.regions.every((r) => r.surfaces.length === 3 && /\.mltemplate$/.test(r.surfaces[0].surface)), "two colors, three surfaces each, numbered from 1");
  check(JSON.stringify(JSON.parse(JSON.stringify(m))) === JSON.stringify(m), "the answer is plain JSON");

  const project = path.join(work, "Project"), archive = path.join(project, "source", "archive");
  await dumpster(archive);
  const { parts } = await core.partsOf(bridge, undefined, archive, mesh);
  const part = parts.find((p) => /^ml_/i.test(p.name)) ?? parts[0];
  t = Date.now();
  const b = await service.build({ project, mesh, part: part.name, file, words: "metal painted", onPart: true, tries: 1 });
  console.log(`2. on ${part.name} in ${((Date.now() - t) / 1000).toFixed(1)} s: ${b.layers.map((l) => path.win32.basename(l.surface)).join(" + ")}, ${b.difference?.overall} from the picture`);
  check(b.layers.length === 2 && b.written.every((f) => fs.existsSync(core.onDisk(archive, f))) && b.written.includes(b.setup), `two layers; the ${b.written.length} files it names are there`);
  const now = (await core.partsOf(bridge, undefined, archive, mesh)).parts.find((p) => p.name === b.entry);
  check(now?.wears.mi?.toLowerCase() === b.material.toLowerCase(), "the part wears it");

  const why = (p) => p.then(() => "", (e) => e.message);
  const wrong = [
    await why(service.match({})), await why(service.match({ file: "picture.png" })), await why(service.match({ file: path.join(work, "none.png") })),
    await why(service.build({ project: work + "-none", mesh, part: part.name, file })), await why(service.build({ project, mesh, file })),
  ];
  console.log(`3. ${wrong.join(" | ")}`);
  check(wrong.every((w) => w), "each mistake is answered with why");

  const stop = new AbortController();
  state.signal = stop.signal;
  const stopped = why(service.match({ file, candidates: 3 }));
  stop.abort();
  check((await stopped) === "The caller gave up.", "4. a caller that gives up stops the work");
  state.signal = null;
  check((await service.match({ file, regions: 1, candidates: 1 })).regions.length === 1, "and the next call runs");

  const d = JSON.parse(fs.readFileSync(path.join(root, "service.json"), "utf8"));
  check(["match", "build"].every((f) => d.functions[f]?.description) && !Object.values(d.functions).some((f) => f.tool), "5. service.json describes both; neither is an assistant's tool");
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  bridge.stop();
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
