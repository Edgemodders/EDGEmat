// Unit tests for the words beside a setup another tool opened (core setupWords; EDGEmat #30).
// Run `npm run build` first, then `npm run test:unit`. No game and no REDbridge needed.

import { strict as assert } from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const core = createRequire(import.meta.url)("../dist/core.js");
const pkg = createRequire(import.meta.url)("../package.json");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-words-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const setup = path.join(dir, "body.mlsetup");

test("a setup with no words beside it reads as none", () => {
  assert.deepEqual(core.readSetupWords(setup), {});
});

test("words written are read back", () => {
  const words = { title: "Neon Vending Box2: body", saveLabel: "Ctrl+S puts it on the prop", owned: true };
  core.writeSetupWords(setup, words);
  assert.equal(path.basename(core.setupWordsFile(setup)), "body.mlsetup.edgemat.json");
  assert.deepEqual(core.readSetupWords(setup), words);
});

test("wrong kinds, broken files and long or many-line words do no harm", () => {
  const put = (s) => fs.writeFileSync(core.setupWordsFile(setup), s);
  put('{"title": 5, "saveLabel": "  ", "owned": "yes"}');
  assert.deepEqual(core.readSetupWords(setup), {});
  for (const s of ["{", "null", "7"]) {
    put(s);
    assert.deepEqual(core.readSetupWords(setup), {});
  }
  put(JSON.stringify({ title: `a\nb${"c".repeat(500)}`, saveLabel: "Ctrl+S keeps it." }));
  const r = core.readSetupWords(setup);
  assert.ok(r.title.startsWith("a b") && r.title.length === 160);
  assert.equal(r.saveLabel, "Ctrl+S keeps it");
});

test("Save to Project is not on the tab bar of a setup another tool keeps", () => {
  const entry = pkg.contributes.menus["editor/title"].find((m) => m.command === "edgemat.saveToProject");
  assert.match(entry.when, /resource not in edgemat\.ownedSetups/);
});
