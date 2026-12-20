// Unit tests for which of several tabs on one setup a 3D view shows (core newestEdit; EDGEweb's NC4, 2026-12-20).
// Run `npm run build` first, then `npm run test:unit`. No game and no REDbridge needed.

import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { test } from "node:test";

const core = createRequire(import.meta.url)("../dist/core.js");
const doc = (name, dirty, touched) => ({ name, dirty, touched });

test("the edited tab shows, not the one opened first", () => {
  assert.equal(core.newestEdit([doc("default", false, 1), doc("appearance_4", true, 2)]).name, "appearance_4");
});

test("unsaved edits show over a tab opened after them", () => {
  assert.equal(core.newestEdit([doc("edited", true, 2), doc("opened later", false, 3)]).name, "edited");
});

test("with two edited, or none, the last one touched shows", () => {
  assert.equal(core.newestEdit([doc("a", true, 5), doc("b", true, 4)]).name, "a");
  assert.equal(core.newestEdit([doc("a", false, 1), doc("b", false, 2)]).name, "b");
});

test("no tab, nothing", () => {
  assert.equal(core.newestEdit([]), undefined);
});
