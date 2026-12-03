// The shine check: what View in 3D gets for roughness, metal, bumps, glow and glass (core render.ts, bake.ts bakeShine
// and bakeNormal), on game meshes and a project's prop, written out as PNGs to look at, with each map's
// average (for bumps, how far the normals tilt).
//
//   node scripts/shine-check.mjs [--out <dir>] [mesh[@look] ...]
//
// Needs `npm run build` first, the game and REDbridge (found as the smoke test finds them) and the library
// in EDGEmat's cache (`npm run smoke` builds it). With no meshes given: the sneakers, the Arasaka jacket and
// the vending machine prop in Projects\EDGEmat_PropParts, when that project is there.

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const { PNG } = require("pngjs");

const args = process.argv.slice(2);
const o = args.indexOf("--out");
const out = o >= 0 ? args.splice(o, 2)[1] : path.join(os.tmpdir(), "edgemat-shine-check");
const prop = "E:\\Modding\\Cyberpunk 2077\\Projects\\EDGEmat_PropParts\\source\\archive\\edgefab_partmaterials\\props\\vending_parts\\vending_parts.mesh";
const meshes = args.length ? args : [
  "base\\characters\\garment\\player_equipment\\feet\\s1_055_shoe__converse\\s1_055_pwa_shoe__converse.mesh@red_yellow_graphic",
  "base\\characters\\garment\\corp_arasaka\\torso\\t2_078_jacket__samurai\\t2_078_ma_jacket__samurai.mesh@default",
  ...(fs.existsSync(prop) ? [prop] : []),
];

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
fs.mkdirSync(out, { recursive: true });

/** A grey map's average and range, 0 to 1. */
const stats = (bytes) => {
  const p = PNG.sync.read(Buffer.from(bytes));
  let sum = 0, lo = 255, hi = 0;
  for (let i = 0; i < p.data.length; i += 4) { sum += p.data[i]; lo = Math.min(lo, p.data[i]); hi = Math.max(hi, p.data[i]); }
  const f = (n) => (n / 255).toFixed(2);
  return `avg ${f(sum / (p.data.length / 4))} (${f(lo)} to ${f(hi)})`;
};

/** A normal map (as sent: green up, blue rebuilt): how far it tilts on average, and how much of it tilts more than 10 degrees. */
const bumps = (bytes) => {
  const p = PNG.sync.read(Buffer.from(bytes));
  let tilt = 0, steep = 0, blueOk = 0;
  const n = p.data.length / 4;
  for (let i = 0; i < p.data.length; i += 4) {
    const z = p.data[i + 2] / 127.5 - 1;
    const a = Math.acos(Math.max(-1, Math.min(1, z))) * 180 / Math.PI;
    tilt += a;
    if (a > 10) steep++;
    if (p.data[i + 2] >= 128) blueOk++;
  }
  return `tilt avg ${(tilt / n).toFixed(1)} deg, ${((100 * steep) / n).toFixed(0)}% over 10 deg, blue rebuilt ${blueOk === n ? "yes" : "NO"}`;
};

try {
  for (const m of meshes) {
    const [mesh, appearance] = m.split("@");
    const t = Date.now();
    const maps = await core.renderMaterials(bridge, lib, cache, { mesh, appearance }, (line) => console.log(`  log: ${line}`));
    console.log(`\n${path.basename(mesh)}${appearance ? ` @ ${appearance}` : ""}: ${Object.keys(maps).length} materials in ${Date.now() - t} ms`);
    for (const [name, r] of Object.entries(maps)) {
      const base = path.join(out, `${path.basename(mesh, ".mesh")}.${name}`);
      for (const k of ["baseColor", "normal", "roughness", "metalness", "emissive"]) if (r[k]) fs.writeFileSync(`${base}.${k}.png`, Buffer.from(r[k]));
      const glow = r.emissive ? `; glow ${stats(r.emissive)} x ${r.emissiveIntensity}` : "";
      const glass = r.opacity !== undefined ? `; see-through, opacity ${r.opacity}` : "";
      console.log(`  ${name}: roughness ${r.roughness ? stats(r.roughness) : "none"}; metal ${r.metalness ? stats(r.metalness) : "none"}; bumps ${r.normal ? bumps(r.normal) : "none"}${glow}${glass}`);
    }
  }
  console.log(`\nmaps in ${out}`);
} finally {
  bridge.stop?.();
}
process.exit(0);
