// The match check (design, "Match a picture", T1 Suggest): pictures made from game surfaces, matched back.
// Each picture is a surface drawn as the bake draws it (its texture × 2 × a color preset, linear light), so
// the right answer is known. 1. One surface, three kinds (denim, brushed metal, leather): one region, its
// color found within 0.03, the surface itself (or its group) among the five kept. 2. Two surfaces side by
// side in two colors: two regions near half each, each color found. 3. The same denim with a light-to-dark
// slope painted over it (as Tripo bakes shading in): still one region. 4. Shine: roughness 0.1 and metal 1
// asked, with the word metal: the first surface's metal at least 0.8. 5. Pictures: the region map and a strip
// per region, as wide as its tiles. Run `npm run build` first. Steps: docs/testing.md, "Match check".
//
//   node scripts/match-check.mjs                 the checks
//   node scripts/match-check.mjs --picture <png> [--words <w>] [--roughness <v>] [--metal <v>]
//     matches that picture and prints the answer (no pass or fail), with the pictures' files

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { PNG } from "pngjs";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const argOf = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);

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
let last = "";
const progress = (m, d, t) => {
  const line = t ? `${m} ${d}/${t}` : m;
  if (t && d % 50 !== 0 && d !== t) return;
  if (line !== last) console.log(`     ${line}`);
  last = line;
};

const show = (res) => {
  for (const r of res.regions) {
    console.log(`     region ${r.index + 1}: ${Math.round(r.share * 100)}%, ${r.color.plain} ${r.color.hex}, look ${JSON.stringify(r.look)}${r.bumps ? `, bumps ${JSON.stringify(r.bumps)}` : ""}`);
    for (const c of r.candidates) console.log(`       ${c.score.toFixed(2)}  ${c.title} (${c.category}/${c.group}) ${c.color.name} ${c.color.hex} d ${c.color.distance}${c.newColor ? " NEW" : ""}, look ${c.lookDistance}: ${c.why}`);
  }
  for (const n of res.notes) console.log(`     note: ${n}`);
};

try {
  const picture = argOf("--picture");
  if (picture) {
    const res = await core.matchPicture(bridge, lib, dir, {
      file: path.resolve(picture), words: argOf("--words"), normal: argOf("--normal"), used: argOf("--used"), pictures: true,
      roughness: argOf("--roughness") !== undefined ? Number(argOf("--roughness")) : undefined,
      metal: argOf("--metal") !== undefined ? Number(argOf("--metal")) : undefined,
    }, progress);
    show(res);
    console.log(`     region map: ${res.regionMap}`);
    for (const r of res.regions) console.log(`     strip ${r.index + 1}: ${r.strip}`);
    process.exit(0);
  }

  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-match-"));
  const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const toScreen = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  const byName = (name) => {
    const t = lib.templates.find((x) => x.name === name);
    if (!t) throw new Error(`no surface ${name} in the library`);
    return t;
  };
  /** A surface's color texture as linear RGB, read through the bridge (cached). */
  const texture = async (t) => {
    const file = await core.wholeTexture(bridge, dir, { gamePath: t.textures.color }, 512);
    const png = PNG.sync.read(fs.readFileSync(file));
    return png;
  };
  /** Draws `t` in preset `name` into img over the columns [x0, x1), tiled twice across 512, × slope(x). */
  const draw = async (img, t, name, x0, x1, slope = () => 1) => {
    const tex = await texture(t);
    const preset = t.colors.find((c) => c.name === name).rgb;
    // Each picture pixel covers a block of texels (two tiles across): their mean in linear light, as a GPU's mip would.
    const bx = Math.max(1, Math.round((tex.width * 2) / img.width)), by = Math.max(1, Math.round((tex.height * 2) / img.height));
    for (let y = 0; y < img.height; y++) for (let x = x0; x < x1; x++) {
      const sx0 = Math.floor(((x * 2) % img.width) * tex.width / img.width), sy0 = Math.floor(((y * 2) % img.height) * tex.height / img.height);
      const o = (y * img.width + x) * 4;
      for (let k = 0; k < 3; k++) {
        let s = 0;
        for (let dy = 0; dy < by; dy++) for (let dx = 0; dx < bx; dx++) s += toLinear(tex.data[(((sy0 + dy) % tex.height) * tex.width + ((sx0 + dx) % tex.width)) * 4 + k] / 255);
        img.data[o + k] = Math.round(Math.max(0, Math.min(1, toScreen(Math.min(1, preset[k] * 2 * (s / (bx * by))) * slope(x)))) * 255);
      }
      img.data[o + 3] = 255;
    }
  };
  const save = (img, name) => {
    const file = path.join(scratch, name);
    fs.writeFileSync(file, PNG.sync.write(img));
    return file;
  };
  /** A middling, colorful preset of a surface, so the color says something. */
  const pickColor = (t, hue) => {
    const scored = t.colors.map((c) => ({ c, lch: core.toLch(c.rgb.map((v) => Math.min(1, toScreen(Math.min(1, v))))) }));
    const fit = scored.filter((s) => s.lch.L > 0.35 && s.lch.L < 0.8 && s.lch.C > 0.06 && Math.abs(((s.lch.h - hue + 540) % 360) - 180) < 40);
    return (fit[0] ?? scored.find((s) => s.lch.L > 0.35 && s.lch.L < 0.8) ?? scored[0]).c.name;
  };
  const same = (t, c) => c.surface === t.path || `${c.category}/${c.group}` === `${t.category}/${t.group}`;

  // 1. One surface, three kinds.
  const kinds = [
    { kind: "denim", find: (x) => x.category === "fabric" && /denim/.test(x.name), hue: 250 },
    { kind: "galvanized steel", find: (x) => /galvanized/.test(x.name) && x.category === "metal", hue: 30 },
    { kind: "leather", find: (x) => x.category === "fabric" && /leather/.test(x.group) && !/croc|snake/.test(x.name), hue: 20 },
  ];
  const first = {};
  for (const k of kinds) {
    const t = lib.templates.find((x) => k.find(x) && x.colors.length && x.textures.color);
    if (!t) { check(false, `1. ${k.kind}: no such surface in the library`); continue; }
    const img = new PNG({ width: 512, height: 512 });
    const color = pickColor(t, k.hue);
    await draw(img, t, color, 0, 512);
    const file = save(img, `${k.kind.replace(/ /g, "-")}.png`);
    const res = await core.matchPicture(bridge, lib, dir, { file }, progress);
    console.log(`     ${k.kind}: ${t.title} in ${color}`);
    show(res);
    const r = res.regions[0];
    check(res.regions.length === 1, `1. ${k.kind}: one region (${res.regions.length})`);
    check(r && r.candidates[0].color.distance < 0.03, `1. ${k.kind}: the color found within 0.03 (${r?.candidates[0].color.distance})`);
    const rank = r ? r.candidates.findIndex((c) => same(t, c)) : -1;
    check(rank >= 0, `1. ${k.kind}: ${t.title} or its group among the five kept (${rank >= 0 ? `number ${rank + 1}` : "not there"})`);
    first[k.kind] = { t, color };
  }

  // 2. Two surfaces side by side.
  {
    const a = first.denim?.t, b = first["galvanized steel"]?.t;
    if (a && b) {
      const img = new PNG({ width: 512, height: 512 });
      const ca = pickColor(a, 0), cb = pickColor(b, 240);
      await draw(img, a, ca, 0, 256);
      await draw(img, b, cb, 256, 512);
      const res = await core.matchPicture(bridge, lib, dir, { file: save(img, "two.png") }, progress);
      show(res);
      check(res.regions.length === 2, `2. two regions (${res.regions.length})`);
      check(res.regions.every((r) => Math.abs(r.share - 0.5) < 0.1), `2. each near half (${res.regions.map((r) => r.share).join(", ")})`);
      check(res.regions.every((r) => r.candidates[0].color.distance < 0.03), `2. each color found within 0.03 (${res.regions.map((r) => r.candidates[0].color.distance).join(", ")})`);
    } else check(false, "2. needs the denim and the galvanized steel from step 1");
  }

  // 3. Shading painted in.
  if (first.denim) {
    const img = new PNG({ width: 512, height: 512 });
    await draw(img, first.denim.t, first.denim.color, 0, 512, (x) => 0.65 + 0.35 * (x / 511));
    const res = await core.matchPicture(bridge, lib, dir, { file: save(img, "denim-shaded.png") }, progress);
    show(res);
    check(res.regions.length === 1, `3. a light-to-dark slope over the denim: one region (${res.regions.length})`);
  }

  // 4. Shine, on a picture with no detail of its own (brushed aluminium's color map is flat; its brushing is in its bumps).
  {
    const t = lib.templates.find((x) => x.name === "aluminium_brushed_01_300");
    if (t) {
      const img = new PNG({ width: 512, height: 512 });
      await draw(img, t, t.defaults.colorScale ?? t.colors[0].name, 0, 512);
      const res = await core.matchPicture(bridge, lib, dir, { file: save(img, "aluminium-brushed.png"), words: "metal", roughness: 0.1, metal: 1 }, progress);
      show(res);
      const c = res.regions[0]?.candidates[0];
      check(c?.category === "metal", `4. the word metal: the first surface is a metal (${c?.title}, ${c?.category})`);
      check(c?.metal && c.metal.value >= 0.8, `4. roughness 0.1 and metal 1 asked: the first surface's metal ${c?.metal?.value}, roughness ${c?.roughness?.value}`);
    } else check(false, "4. no aluminium_brushed_01_300 in the library");
  }

  // 5. Pictures.
  {
    const file = path.join(scratch, "two.png");
    if (fs.existsSync(file)) {
      const res = await core.matchPicture(bridge, lib, dir, { file, candidates: 3, pictures: true }, progress);
      const strips = res.regions.map((r) => r.strip && fs.existsSync(r.strip) ? PNG.sync.read(fs.readFileSync(r.strip)).width : 0);
      check(!!res.regionMap && fs.existsSync(res.regionMap), `5. the region map written (${res.regionMap})`);
      check(strips.every((w) => w === 4 * 96 + 3 * 4), `5. a strip per region, 4 tiles wide (${strips.join(", ")} px)`);
      check(res.regions.every((r) => r.candidates.every((c) => c.picture && fs.existsSync(c.picture))), "5. a picture per surface kept");
      console.log(`     strips: ${res.regions.map((r) => r.strip).join(", ")}`);
    }
  }
  // 6. The part's own normal map (EDGEmat #31): a flat part gets a flat surface in its exact color, a bumpy one some bumps.
  {
    const S = 512, picture = new PNG({ width: S, height: S });
    for (let i = 0; i < S * S; i++) picture.data.set([0x31, 0x36, 0x3b, 255], i * 4);
    const normalMap = (slope) => {
      const img = new PNG({ width: S, height: S });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        // One step of noise, and `slope` of 8-pixel waves.
        const n = (x * 7 + y * 13) % 3 - 1, w = Math.sin((x * Math.PI) / 4) * slope * 127.5;
        img.data.set([Math.round(127.5 + n + w), Math.round(127.5 - n), 255, 255], (y * S + x) * 4);
      }
      return img;
    };
    const file = save(picture, "cool-grey.png");
    const flat = await core.matchPicture(bridge, lib, dir, { file, normal: save(normalMap(0), "flat-normal.png"), words: "metal paint plastic" }, progress);
    show(flat);
    const r = flat.regions[0];
    check(r.bumps?.add === 0 && r.candidates.every((c) => (c.bumps?.value ?? 1) < 0.35 || !c.bumps), `6. a flat part: nothing to add (${JSON.stringify(r.bumps)}), its surfaces' bumps turned down (${r.candidates.map((c) => c.bumps?.value ?? "none").join(", ")})`);
    check(r.candidates.every((c) => !/bumpier/.test(c.why)), "6. a flat part: no surface kept is bumpier than it");
    check(r.candidates.every((c) => c.newColor || c.color.distance <= core.SameColor), `6. #31363b: the same color, or a new one (${r.candidates.map((c) => c.newColor ? "new" : c.color.distance).join(", ")})`);
    const bumpy = await core.matchPicture(bridge, lib, dir, { file, normal: save(normalMap(0.25), "bumpy-normal.png"), words: "metal paint plastic" }, progress);
    check(bumpy.regions[0].bumps.add > 2, `6. a bumpy part: its surface may be bumpy (${JSON.stringify(bumpy.regions[0].bumps)})`);
  }
  // 7. Thin black lettering on yellow, its edges blended, given as regions (EDGEmat #32): each comes out in its own color.
  {
    const S = 1024, sign = new PNG({ width: S, height: S }), black = new PNG({ width: S, height: S }), yellow = new PNG({ width: S, height: S });
    const Y = [0xe0, 0xb0, 0x20], K = [0x13, 0x1b, 0x24];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // Strokes about 6 pixels wide every 32, fading over 2 pixels either side.
      const d = Math.abs((x % 32) - 16), k = Math.max(0, Math.min(1, (5 - d) / 4)), i = (y * S + x) * 4, on = k >= 0.5 ? 255 : 0;
      sign.data.set([...Y.map((v, c) => Math.round(v + (K[c] - v) * k)), 255], i);
      black.data.set([on, on, on, 255], i);
      yellow.data.set([255 - on, 255 - on, 255 - on, 255], i);
    }
    const r = await core.matchPicture(bridge, lib, dir, { file: save(sign, "sign.png"), words: "metal paint plastic", given: [{ mask: save(yellow, "sign-yellow.png") }, { mask: save(black, "sign-black.png") }] }, progress);
    const off = (hex, rgb) => { const a = core.toLab([1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255)), b = core.toLab(rgb.map((v) => v / 255)); return Math.hypot(...a.map((v, k) => v - b[k])); };
    const [a, b] = [off(r.regions[0].color.hex, Y), off(r.regions[1].color.hex, K)];
    check(a < 0.01 && b < 0.03, `7. thin black letters on yellow: ${r.regions.map((x) => x.color.hex).join(", ")} for #e0b020, #131b24 (${a.toFixed(3)}, ${b.toFixed(3)} off)`);
  }
  // 8. An even wall (EDGEmat #36): a blotchy concrete with a third of its contrast gone. The first surface is no busier than the picture, at the tiling given or not.
  {
    const t = byName("concrete_new_dirty_01_300"), img = new PNG({ width: 512, height: 512 }), n = 512 * 512;
    await draw(img, t, pickColor(t, 90), 0, 512);
    for (let k = 0; k < 3; k++) {
      let mean = 0;
      for (let i = 0; i < n; i++) mean += img.data[i * 4 + k] / n;
      for (let i = 0; i < n; i++) img.data[i * 4 + k] = Math.round(mean + (img.data[i * 4 + k] - mean) * 0.65);
    }
    const file = save(img, "wall.png");
    for (const tile of [undefined, 2, 9]) {
      const r = (await core.matchPicture(bridge, lib, dir, { file, words: "concrete", tile }, progress)).regions[0], c = r.candidates[0];
      check(c.look.strength <= r.look.strength * 1.1, `8. an even wall${tile ? `, tiling ${tile}` : ""}: ${c.title}, its detail ${c.look.strength} for the picture's ${r.look.strength}`);
    }
  }
  // 9. Lettering in the picture's own split: a yellow sign with thin dark strokes (4 pixels of 512, blended edges) and a dark
  // band with cream letters, in a grey frame. Each is a region of its own color, and a stroke is no grey from its edges.
  // The same picture given as one mask names the colors that mask also covers. Planks with dark, sharp gaps stay one region.
  {
    const S = 512, img = new PNG({ width: S, height: S }), all = new PNG({ width: S, height: S }), planks = new PNG({ width: S, height: S });
    const Y = [0xc8, 0x98, 0x20], N = [0x18, 0x22, 0x2c], C = [0xc8, 0xb8, 0xa4], G = [0x6a, 0x68, 0x64], W = [0x6c, 0x47, 0x25];
    const truth = new Uint8Array(S * S), over = (a, b, k) => a.map((v, c) => Math.round(v + (b[c] - v) * k));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4, frame = y < 60 || y >= S - 60, band = y >= 200 && y < 290;
      const thin = Math.max(0, Math.min(1, (3.5 - Math.abs((x % 24) - 12)) / 3)), wide = Math.max(0, Math.min(1, (6 - Math.abs((x % 36) - 18)) / 3));
      const k = band ? (y > 215 && y < 275 ? wide : 0) : (y % 40 > 6 ? thin : 0);
      img.data.set([...(frame ? G : band ? over(N, C, k) : over(Y, N, k)), 255], i);
      truth[y * S + x] = frame ? 0 : band ? (k > 0.5 ? 3 : 2) : k > 0.5 ? 2 : 1;
      all.data.set([255, 255, 255, 255], i);
      const gap = y % 90 < 4, grain = 1 + 0.05 * Math.sin(y * 1.7);
      planks.data.set([...W.map((v) => Math.round(v * grain * (gap ? 0.5 : 1))), 255], i);
    }
    const off = (hex, rgb) => { const a = core.toLab([1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255)), b = core.toLab(rgb.map((v) => v / 255)); return Math.hypot(...a.map((v, k) => v - b[k])); };
    const file = save(img, "lettering.png"), r = await core.matchPicture(bridge, lib, dir, { file, words: "metal", candidates: 1, labels: true }, progress);
    const best = [G, Y, N, C].map((c) => r.regions.map((x) => ({ i: x.index, d: off(x.color.hex, c) })).sort((a, b) => a.d - b.d)[0]);
    check(r.regions.length === 4 && best.every((b) => b.d < 0.03), `9. a sign: ${r.regions.map((x) => x.color.hex).join(", ")} for grey, yellow, navy and cream (${best.map((b) => b.d.toFixed(3)).join(", ")} off)`);
    let right = 0, strokes = 0;
    for (let i = 0; i < S * S; i++) if (truth[i] >= 2) { strokes++; if (r.labelMap.labels[i] === best[truth[i]].i) right++; }
    check(right > strokes * 0.93, `9. the strokes in the region map: ${(100 * right / strokes).toFixed(1)}% of their pixels in their own region`);
    const one = await core.matchPicture(bridge, lib, dir, { file, words: "metal", candidates: 1, given: [{ mask: save(all, "lettering-all.png") }] }, progress);
    check(one.regions[0].alsoCovers?.length > 0 && one.notes.some((n) => /also covers/.test(n)), `9. one mask over it all also covers ${JSON.stringify(one.regions[0].alsoCovers)}`);
    const p = await core.matchPicture(bridge, lib, dir, { file: save(planks, "planks.png"), words: "wood", candidates: 1 }, progress);
    check(p.regions.length === 1, `9. planks with dark gaps: one region (${p.regions.map((x) => x.color.hex).join(", ")})`);
  }
  console.log(`     pictures made for the checks: ${scratch}`);
} catch (e) {
  check(false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
