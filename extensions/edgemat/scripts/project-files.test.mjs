// Unit tests for the Project view's list (core projectFiles.ts): which files of a project it shows, grouped how.
// Run `npm run build` first, then `npm run test:unit`. No game and no REDbridge needed.

import { strict as assert } from "node:assert";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");

/** A project folder with `files` (paths under source\archive) written empty. */
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-project-"));
  const archive = path.join(dir, "source", "archive");
  for (const f of files) {
    fs.mkdirSync(path.join(archive, path.dirname(f)), { recursive: true });
    fs.writeFileSync(path.join(archive, f), "");
  }
  fs.mkdirSync(archive, { recursive: true });
  return { dir, archive };
}

test("lists meshes, setups, materials and mask sets, and nothing else", () => {
  const { dir, archive } = project([
    "mod\\items\\jacket.mesh",
    "mod\\items\\jacket.mlsetup",
    "mod\\items\\jacket.mlmask",
    "mod\\items\\materials\\jacket_red.mi",
    "mod\\items\\textures\\jacket_d01.xbm",
    "mod\\items\\jacket.app",
    "mod\\items\\jacket.ent",
  ]);
  const files = core.projectMaterialFiles(archive);
  assert.deepEqual(
    files.map((f) => [f.kind, f.rel]),
    [
      // Game paths, with backslashes on every system (#27).
      ["mesh", "mod\\items\\jacket.mesh"],
      ["mask", "mod\\items\\jacket.mlmask"],
      ["setup", "mod\\items\\jacket.mlsetup"],
      ["material", "mod\\items\\materials\\jacket_red.mi"],
    ],
  );
  assert.ok(files.every((f) => f.file === path.join(archive, ...f.rel.split("\\"))));
  fs.rmSync(dir, { recursive: true, force: true });
});

test("endings in any case; folders starting with a dot skipped", () => {
  const { dir, archive } = project(["a\\Prop.MESH", "a\\Look.MlSetup", ".cache\\x.mesh", "b\\.hidden\\y.mi"]);
  // Sorted by game path: a\Look before a\Prop.
  assert.deepEqual(core.projectMaterialFiles(archive).map((f) => f.kind), ["setup", "mesh"]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("an empty project and a missing folder list nothing", () => {
  const { dir, archive } = project([]);
  assert.deepEqual(core.projectMaterialFiles(archive), []);
  assert.deepEqual(core.projectMaterialFiles(path.join(dir, "no such folder")), []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("at most `most` files", () => {
  const { dir, archive } = project(Array.from({ length: 12 }, (_, i) => `m\\p${i}.mesh`));
  assert.equal(core.projectMaterialFiles(archive, 5).length, 5);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the groups in order: Meshes, Setups, Materials, Mask sets", () => {
  assert.deepEqual(core.ProjectFileKinds.map((k) => k.group), ["Meshes", "Setups", "Materials", "Mask sets"]);
});
