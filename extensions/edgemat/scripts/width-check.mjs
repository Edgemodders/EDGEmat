// The width check: a surface's page and a setup's tab laid out by headless Chrome at six editor widths, from a
// narrow split to a full window. At each width, and scrolled down: nothing is wider than the page, and the
// preview never covers the colors or the layers. Run `npm run build` first. Needs the game, REDbridge, the
// library (npm run smoke) and Chrome or Edge. Steps: docs/testing.md, "Width check".
//
//   node scripts/width-check.mjs [--out <dir>]    keeps the page and a picture of every width there

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), ext = path.join(here, "..");
const core = createRequire(import.meta.url)("../dist/core.js");
const Widths = [300, 400, 560, 740, 900, 1300];
const chrome = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find((f) => fs.existsSync(f));
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true), choice = core.resolveBridge(settings);
const cache = core.defaultCacheDir(), lib = core.loadLibrary(cache);
if (!chrome || !game || !choice || !lib) {
  console.error("FAIL: needs Chrome or Edge, the game, REDbridge and the library (npm run smoke)");
  process.exit(1);
}
const outAt = process.argv.indexOf("--out");
const out = outAt > 0 ? path.resolve(process.argv[outAt + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-width-"));
fs.mkdirSync(out, { recursive: true });

// The pages' own CSS, taken from their sources as they are.
const css = (file, name) => {
  const m = fs.readFileSync(path.join(ext, "src", file), "utf8").match(new RegExp(`const ${name} = \`([\\s\\S]*?)\`;`));
  if (!m) throw new Error(`No ${name} in ${file}`);
  return m[1].replace(/\\\\/g, "\\") + fs.readFileSync(path.join(ext, "media", "buttons.css"), "utf8");
};
const Theme = ":root{--vscode-font-family:Segoe UI,sans-serif;--vscode-font-size:13px;--vscode-foreground:#dfe8ef;--vscode-editor-background:#0a0e13;--vscode-textLink-foreground:#35d6f5;--vscode-panel-border:#223040;--vscode-descriptionForeground:#8b9aa7;--vscode-button-secondaryBackground:#1b2735;--vscode-button-secondaryForeground:#dfe8ef;--vscode-input-background:#111821;--vscode-input-foreground:#dfe8ef;--vscode-editor-font-family:Consolas}";
const page = (style, script, data) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><style>${Theme}${style}</style></head>
<body><script id="data" type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>window.acquireVsCodeApi = () => ({ postMessage() {}, getState() {}, setState() {} });</script>
<script>${fs.readFileSync(path.join(ext, "dist", "webview", script), "utf8").replace(/<\/script/g, "<\\/script")}</script></body></html>`;
const uri = (f) => (f ? pathToFileURL(f).href : undefined);

let failed = false;
const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot });
bridge.start();
try {
  const t = lib.templates.find((x) => /iron_cast_painted_01_300/.test(x.path));
  const surface = { kind: "surface", info: core.describeSurface(t), image: uri(core.thumbnailFile(cache, t.thumbnail)), textures: {}, texturesDone: true, kept: false };
  const T = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\textures\\";
  const o = await core.openSetup(bridge, lib, cache, { gamePath: `${T}ml_medium_dumpsters.mlsetup` });
  const surfaces = {};
  for (const l of o.info.layers) {
    const s = l.surface.found && core.describeSurface(core.findTemplate(lib, l.surface.path));
    if (s) surfaces[l.surface.path] = { factor: 1, colors: s.colors.map((c) => ({ ...c, rgb: c.screen })), roughLevelsOut: s.roughness, roughLevelsIn: s.roughnessContrast, metalLevelsOut: s.metal, metalLevelsIn: s.metalContrast, normalStrength: s.bumps };
  }
  const setup = {
    kind: "setup", title: "ml_medium_dumpsters", origin: "the game", path: `${T}ml_medium_dumpsters.mlsetup`, info: o.info, surfaces, edit: { dirty: true, saves: "project" },
    mask: o.masks && { name: o.masks.name, from: "beside", path: "", images: o.masks.files.map(uri), choices: 2 }, map: o.composite && { image: uri(o.composite.file), pick: o.composite.pick },
  };
  // The same setup as another tool's own file (EDGEmat #30): its words, Save, no path.
  const owned = { ...setup, title: "Medium Dumpster: body", edit: { dirty: true, saves: "file", owned: true, words: "Ctrl+S puts it on the prop" } };
  const pages = {
    surface: { html: page(css("surfacePage.ts", "Css"), "surface.js", surface), under: ".hero", over: ".main" },
    setup: { html: page(css("setupEditor.ts", "SetupCss"), "setup.js", setup), under: ".map", over: ".layers" },
    owned: { html: page(css("setupEditor.ts", "SetupCss"), "setup.js", owned), under: ".map", over: ".layers" },
  };
  await Promise.all(Object.entries(pages).map(async ([name, p]) => {
    // One frame a width, so each has its own media queries; the page round them measures and prints.
    const file = path.join(out, `${name}.html`);
    fs.writeFileSync(file, `<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;background:#444;display:flex;gap:12px;align-items:start"><script>
const html = ${JSON.stringify(p.html).replace(/</g, "\\u003c")}, out = [];
let left = ${Widths.length};
for (const w of ${JSON.stringify(Widths)}) {
  const f = document.createElement("iframe");
  f.style.cssText = "border:0;flex:none;height:900px;width:" + w + "px";
  f.srcdoc = html;
  f.onload = () => {
    const d = f.contentDocument, win = f.contentWindow, box = (s) => d.querySelector(s)?.getBoundingClientRect();
    const r = { w, wide: d.documentElement.scrollWidth - w, covers: 0, there: true };
    for (const li of d.querySelectorAll(".layer")) { li.click(); break; }
    for (const y of [0, 150, 300, 500, 800]) {
      win.scrollTo(0, y);
      const a = box(${JSON.stringify(p.under)}), b = box(${JSON.stringify(p.over)});
      if (!a || !b) { r.there = false; break; }
      r.covers = Math.max(r.covers, Math.min(Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)));
      r.preview = Math.round(a.width);
    }
    r.wide = Math.max(r.wide, d.documentElement.scrollWidth - d.documentElement.clientWidth);
    win.scrollTo(0, 0);
    out.push(r);
    if (!--left) { const s = document.createElement("script"); s.type = "application/json"; s.id = "result"; s.textContent = JSON.stringify(out.sort((x, y) => x.w - y.w)); document.body.append(s); }
  };
  document.body.append(f);
}
</script></body>`);
    const run = (extra) => spawnSync(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${path.join(out, `chrome-${name}`)}`, "--allow-file-access-from-files", "--virtual-time-budget=4000", `--window-size=${Widths.reduce((a, w) => a + w + 12, 0)},900`, ...extra, uri(file)], { encoding: "utf8", timeout: 40000, maxBuffer: 1 << 28 });
    const m = run(["--dump-dom"]).stdout.match(/id="result">([^<]*)</);
    if (outAt > 0) run([`--screenshot=${path.join(out, `${name}.png`)}`]);
    if (!m) { failed = true; return console.log(`FAIL ${name}: the page did not draw`); }
    for (const r of JSON.parse(m[1])) {
      const ok = r.there && r.wide <= 0 && r.covers <= 0;
      if (!ok) failed = true;
      console.log(`${ok ? "ok  " : "FAIL"} ${name} at ${r.w}: preview ${r.preview ?? "missing"} wide${r.wide > 0 ? `, ${r.wide} px too wide` : ""}${r.covers > 0 ? `, the preview and what is under it overlap by ${Math.round(r.covers)} px` : ""}`);
    }
  }));
} catch (e) {
  failed = true;
  console.log(`FAIL ${e instanceof Error ? e.stack : e}`);
} finally {
  await bridge.stopAndWait?.().catch(() => undefined);
  for (const n of ["surface", "setup", "owned"]) fs.rmSync(path.join(out, `chrome-${n}`), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  if (outAt < 0) fs.rmSync(out, { recursive: true, force: true });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
