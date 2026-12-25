// Unit tests for the Desk's lines keeping their folds (folding.ts; EDGEweb's SF9 of 2026-12-24): a line put on
// the Desk in this session opens, and once folded stays folded when a filter hid it. The Desk view runs on a
// stand-in for VS Code. Run `npm run test:unit`. No game and no REDbridge needed.

import { strict as assert } from "node:assert";
import * as esbuild from "esbuild";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src");
const Vscode = `
  export const TreeItemCollapsibleState = { None: 0, Collapsed: 1, Expanded: 2 };
  export class TreeItem { constructor(label, state) { this.label = label; this.collapsibleState = state; } }
  export class ThemeIcon { constructor(id) { this.id = id; } }
  export class ThemeColor {}
  export class MarkdownString { constructor(v) { this.value = v; } }
  export class EventEmitter { event = () => ({ dispose() {} }); fire() {} }
  export const Uri = { from: (x) => x, file: (f) => ({ fsPath: f }) };
  export const commands = { executeCommand: async () => undefined };
`;
const built = await esbuild.build({
  stdin: { contents: 'export { DeskView } from "./deskView"; export { LibraryView } from "./libraryView";', resolveDir: src, loader: "ts" },
  bundle: true, platform: "node", format: "cjs", write: false, logLevel: "error", loader: { ".css": "text" },
  plugins: [{ name: "vscode", setup(b) {
    b.onResolve({ filter: /^vscode$/ }, () => ({ path: "vscode", namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: Vscode, loader: "js" }));
  } }],
});
const mod = { exports: {} };
new Function("module", "exports", "require", built.outputFiles[0].text)(mod, mod.exports, createRequire(import.meta.url));
const { DeskView, LibraryView } = mod.exports;

const Folded = 1, Open = 2;
function desk() {
  const entries = [];
  const view = new DeskView({
    entries: () => entries,
    open(kind, p) {
      const there = entries.find((e) => e.path === p);
      if (there) return { entry: there, created: false };
      const entry = { id: `Id${entries.length}`, kind, path: p, variation: 1, added: "" };
      entries.push(entry);
      return { entry, created: true };
    },
    get: (id) => entries.find((e) => e.id === id),
    edited: () => [],
  }, async () => undefined, () => ".", () => undefined);
  // The tree's own events, told as VS Code tells them.
  let expand, collapse;
  view.folding.watch({ onDidExpandElement: (f) => (expand = f), onDidCollapseElement: (f) => (collapse = f) });
  const state = (n) => view.getTreeItem(n).collapsibleState;
  return { view, state, expand: (element) => expand({ element }), collapse: (element) => collapse({ element }) };
}
const look = (entry, appearance, open) => ({ kind: "mesh", mesh: { mesh: entry.path, appearance, materials: [] }, via: "", label: "appearance", open, desk: entry.id });

test("a mesh just put on the Desk opens, and keeps being folded", () => {
  const d = desk();
  const { node, entry } = d.view.put("mesh", "base\\c.mesh");
  assert.equal(d.state(node), Open);
  d.collapse(node);
  d.view.load(); // the tree drawn anew, as after a filter
  assert.equal(d.state(d.view.nodeOf(entry.id)), Folded);
});

test("the look it opened on keeps being folded, and another keeps being open", () => {
  const d = desk();
  const { entry } = d.view.put("mesh", "base\\a.mesh");
  assert.equal(d.state(look(entry, "default", 1)), Open);
  d.collapse(look(entry, "default", 1));
  d.expand(look(entry, "appearance_4"));
  assert.equal(d.state(look(entry, "default", 1)), Folded);
  assert.equal(d.state(look(entry, "appearance_4")), Open);
});

test("put on the Desk again, a folded line opens; other lines keep theirs", () => {
  const d = desk();
  const a = d.view.put("mesh", "base\\a.mesh"), c = d.view.put("mesh", "base\\c.mesh");
  d.collapse(a.node);
  d.collapse(c.node);
  assert.equal(d.state(d.view.put("mesh", "base\\a.mesh").node), Open);
  assert.equal(d.state(d.view.nodeOf(c.entry.id)), Folded);
});

test("Game Materials: a filter opens its groups, and one folded under it stays folded through other filters and after", () => {
  const view = new LibraryView(".");
  let expand, collapse;
  view.folding.watch({ onDidExpandElement: (f) => (expand = f), onDidCollapseElement: (f) => (collapse = f) });
  const metal = { kind: "category", name: "metal", templates: [] }, fabric = { kind: "category", name: "fabric", templates: [] };
  const state = (n) => view.getTreeItem(n).collapsibleState;
  expand({ element: metal });
  collapse({ element: fabric }); // folded before any filter: a filter still opens it on what it found
  view.setFilter("a");
  assert.deepEqual([state(metal), state(fabric)], [Open, Open]);
  collapse({ element: metal });
  view.setFilter("b");
  assert.deepEqual([state(metal), state(fabric)], [Folded, Open]);
  view.setFilter("");
  assert.deepEqual([state(metal), state(fabric)], [Folded, Folded]);
  expand({ element: metal });
  view.setFilter("a");
  assert.equal(state(metal), Open);
});
