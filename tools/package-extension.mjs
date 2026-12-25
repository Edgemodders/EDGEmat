// Packages EDGEmat for EDGEkit, with vsce: the extension with the book in EDGEkit's side bar header put in.
//   node tools/package-extension.mjs [more arguments for vsce package]
// That header's menu, viewContainer/title, is a proposed one that only EDGEkit offers. In the source, VS Code shows an
// error for it at every F5, and an installed copy has it on its Runtime Status page, so the entry is not in
// package.json: it is written there for the packaging alone, and the file is put back byte for byte. (The way is
// REDcode's, ca5ec7a; the owner's word for every EDGE tool, 2026-12-24.)
// This copy is for EDGEkit's local builds (npm run edgemat:package, named in its extensions.json) and Open VSX, where it
// gets its extensions. EDGEkit's build takes the newest dist/edgemat-<version>.vsix, so it stays under that name and the
// plain one is kept out of that folder. The Marketplace, GitHub and Nexus get the plain one: npm run edgemat:package:vscode (dist/vscode), and
// the release workflow. If this is stopped partway, git status shows package.json changed: restore it before a commit.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
const folder = path.join(repo, "extensions", "edgemat");
const manifest = path.join(folder, "package.json");
const source = fs.readFileSync(manifest);
/** EDGEmat's wiki's front page. */
const command = "edgemat.wiki";

const args = process.argv.slice(2);
if (!args.includes("--out")) {
  fs.mkdirSync(path.join(repo, "dist"), { recursive: true });
  args.push("--out", path.join(repo, "dist") + path.sep);
}

let status = 1;
try {
  const pkg = JSON.parse(source.toString("utf8"));
  const c = pkg.contributes;
  if (!c.commands.some((x) => x.command === command)) throw new Error(`EDGEmat has no command ${command}`);
  const container = c.viewsContainers.activitybar[0].id;
  c.menus = { "viewContainer/title": [{ command, when: `viewContainer == workbench.view.extension.${container}`, group: "navigation" }], ...c.menus };
  fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
  const vsce = path.join(repo, "node_modules", "@vscode", "vsce", "vsce");
  status = spawnSync(process.execPath, [vsce, "package", "--no-dependencies", ...args], { cwd: folder, stdio: "inherit" }).status ?? 1;
} finally {
  fs.writeFileSync(manifest, source);
}
process.exit(status);
