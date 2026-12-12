// The wiki buttons' pages (src/wikiPages.ts, #26): wikiPageForTab over each kind of editor tab, then every page and
// heading the buttons can open, fetched from the live wiki. Run it when the wiki's EDGEmat pages change, and before
// a release:
//   npm run check:wiki
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

const ext = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const esbuild = createRequire(path.join(ext, "package.json"))("esbuild");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-wiki-"));
const out = path.join(tmp, "wikiPages.mjs");
esbuild.buildSync({ entryPoints: [path.join(ext, "src/wikiPages.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const w = await import(pathToFileURL(out).href);
fs.rmSync(tmp, { recursive: true, force: true });

let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};
const tab = (viewType, want, what) => {
  const got = w.wikiPageForTab(viewType);
  check(got === want, `${what}: ${got}`);
};
tab("edgemat.setup", "edgemat/setup-editor.html", "the setup editor");
tab("mainThreadWebview-edgemat.material", "edgemat/new-material.html", "New Material, with VS Code's prefix");
tab("edgemat.surface", "edgemat/surfaces.html", "a surface page");
tab("edgemat.other", "edgemat/index.html", "a tab with no page of its own");
tab(undefined, "edgemat/index.html", "no tab");

// Every view in package.json has a page and a button, and every page in the map is on the live wiki.
const pkg = JSON.parse(fs.readFileSync(path.join(ext, "package.json"), "utf8"));
for (const v of pkg.contributes.views.edgemat) {
  const key = v.id.replace(/^edgemat\./, "");
  const button = pkg.contributes.menus["view/title"].some((m) => m.command === `edgemat.wiki.${key}` && m.when === `view == ${v.id}`);
  check(!!w.WikiPages[key] && button, `the ${v.name} view: ${w.WikiPages[key] ?? "no page"}, button ${button}`);
}
const src = fs.readFileSync(path.join(ext, "src/wikiPages.ts"), "utf8");
const pages = [...new Set([...src.matchAll(/"((?:edgemat\/)?[a-z0-9-]+\.html(?:#[a-z0-9-]+)?)"/g)].map((m) => m[1]))];
const base = "https://edgemodders.ai/wiki/";
for (const p of pages) {
  const [file, anchor] = p.split("#");
  const r = await fetch(base + file).catch(() => undefined);
  const html = r?.ok ? await r.text() : "";
  check(!!r?.ok && (!anchor || html.includes(`id="${anchor}"`)), `${p} ${r ? (r.ok ? (anchor && !html.includes(`id="${anchor}"`) ? "(no such heading)" : "") : `(${r.status})`) : "(no answer)"}`);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
