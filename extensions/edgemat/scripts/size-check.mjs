// The size check (EDGEmat #34): renderMaterials' `size` on a layered game mesh, into a cache of its own.
// 1. Without a size every map is 1024, as before. 2. 2048 and 4096 give maps of that size, color, bumps and
// shine alike. 3. The same picture: each larger one, made small again, is the 1024 one. 4. More detail: neighbors
// differ more, per metre, than in the 1024 one enlarged. 5. The live shader comes with larger textures for a
// surface that repeats few times. It prints how long each size took. Pictures go to --out to look at.
//
//   node scripts/size-check.mjs [--out <dir>] [mesh[@look] [material]]
//
// Needs `npm run build` first, the game, REDbridge and the library in EDGEmat's cache (`npm run smoke`).

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const { PNG } = require("pngjs");

const args = process.argv.slice(2);
const o = args.indexOf("--out");
const out = o >= 0 ? args.splice(o, 2)[1] : undefined;
const [mesh, appearance] = (args[0] ?? "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh@default").split("@");
const only = args[1];

const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
const lib = core.loadLibrary(core.defaultCacheDir());
if (!game || !choice || !lib) { console.error("FAIL: needs the game folder, REDbridge.exe and the library (npm run smoke)"); process.exit(1); }
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
const cache = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-size-"));
let failed = false;
const check = (ok, line) => { console.log(`${ok ? "ok  " : "FAIL"} ${line}`); if (!ok) failed = true; };
const read = (b) => PNG.sync.read(Buffer.from(b));

/** Halved until `side`, each pixel the mean of four. */
function small(p, side) {
  let { width: w, data } = p;
  while (w > side) {
    const h = w / 2, d = new Float32Array(h * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < 4; k++) {
      const at = (dx, dy) => data[((y * 2 + dy) * w + x * 2 + dx) * 4 + k];
      d[(y * h + x) * 4 + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
    }
    w = h; data = d;
  }
  return { width: w, data };
}
/** The mean difference of two pictures of one size, 0 to 255. */
function apart(a, b) {
  let sum = 0;
  for (let i = 0; i < a.data.length; i += 4) for (let k = 0; k < 3; k++) sum += Math.abs(a.data[i + k] - b.data[i + k]);
  return sum / ((a.data.length / 4) * 3);
}
/** Detail finer than a 1024 picture can hold: how far each pixel is from the mean of its block. */
function fine(p) {
  const n = p.width / 1024, s = small(p, 1024);
  let sum = 0;
  for (let y = 0; y < p.width; y++) for (let x = 0; x < p.width; x++) sum += Math.abs(p.data[(y * p.width + x) * 4 + 1] - s.data[(Math.floor(y / n) * 1024 + Math.floor(x / n)) * 4 + 1]);
  return sum / (p.width * p.width);
}

try {
  const names = only ? [only] : undefined;
  const at = {};
  for (const size of [undefined, 2048, 4096]) {
    const t = Date.now();
    const maps = await core.renderMaterials(bridge, lib, cache, { mesh, appearance, materials: names, size }, (l) => console.log(`  log: ${l}`));
    const [name, m] = Object.entries(maps).find(([, r]) => r.live) ?? [];
    if (!m) throw new Error(`no layered material on ${mesh}`);
    at[size ?? 1024] = { m, name, ms: Date.now() - t, pics: Object.fromEntries(["baseColor", "normal", "roughness", "metalness"].filter((k) => m[k]).map((k) => [k, read(m[k])])) };
    if (out) { fs.mkdirSync(out, { recursive: true }); for (const k of Object.keys(at[size ?? 1024].pics)) fs.writeFileSync(path.join(out, `${name}.${size ?? 1024}.${k}.png`), Buffer.from(m[k])); }
  }
  const sides = (r) => Object.entries(r.pics).map(([k, p]) => `${k} ${p.width}`).join(", ");
  check(Object.values(at[1024].pics).every((p) => p.width === 1024), `1 no size, ${at[1024].name}: ${sides(at[1024])}; ${at[1024].ms} ms (with reading its textures)`);
  for (const size of [2048, 4096]) {
    const r = at[size];
    const mb = Object.keys(r.pics).reduce((n, k) => n + r.m[k].length, 0) / 1048576;
    check(Object.values(r.pics).every((p) => p.width === size && p.height === size), `2 size ${size}: ${sides(r)}; ${r.ms} ms, ${mb.toFixed(0)} MB`);
    const d = Object.entries(r.pics).map(([k, p]) => [k, apart(small(p, 1024), at[1024].pics[k])]);
    check(d.every(([, v]) => v < 4), `3 made small it is the 1024 one, apart by ${d.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ")} of 255`);
    const f = [fine(r.pics.baseColor), fine(r.pics.normal ?? r.pics.roughness)];
    check(f.some((v) => v > 0.3), `4 detail finer than 1024 holds: color ${f[0].toFixed(2)}, bumps ${f[1].toFixed(2)} of 255`);
  }
  const wide = (r, k) => (r.m.live.arrays[k] ? Math.max(...r.m.live.arrays[k].layers.map((l) => read(l).width)) : 0);
  const k = "edgematNormal" in at[1024].m.live.arrays ? "edgematNormal" : "edgematColor";
  check(wide(at[1024], k) <= 512 && wide(at[4096], k) >= wide(at[1024], k), `5 live textures (${k}): ${wide(at[1024], k)} without a size, ${wide(at[2048], k)} at 2048, ${wide(at[4096], k)} at 4096`);
  check(core.bakeSide(undefined) === 1024 && core.bakeSide(1500) === 2048 && core.bakeSide(9000) === 4096, "6 another number goes to the next size up, 4096 at most");
} catch (e) {
  check(false, `stopped: ${e.stack ?? e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
  fs.rmSync(cache, { recursive: true, force: true });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
