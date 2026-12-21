// Unit tests for the side bar views' Filter (core filter.ts; the EDGE tools' rule of 2026-12-20): what was typed,
// every word, in any order, in a line's name or path. Run `npm run build` first, then `npm run test:unit`.

import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { test } from "node:test";

const core = createRequire(import.meta.url)("../dist/core.js");
const m = (typed, ...texts) => core.filterMatches(core.filterWords(typed), ...texts);
const mesh = "base\\characters\\garment\\player_equipment\\legs\\l1_012_pants__jeans_tight\\l1_012_pwa_pants__jeans_tight.mesh";

test("every typed word, in any order, case aside", () => {
  assert.equal(m("jeans L1_012", mesh), true);
  assert.equal(m("tight pwa", mesh), true);
  assert.equal(m("jeans skirt", mesh), false);
});

test("exactly what was typed, underscores and all, in the name or the path", () => {
  assert.equal(m("l1_012_pwa", mesh), true);
  assert.equal(m("jeans_tight", mesh), true);
  assert.equal(m("blue", "Blue jeans", mesh), true);
  assert.equal(m("jeanstight", mesh), false);
});

test("a slash typed either way", () => {
  assert.equal(m("legs/l1_012", mesh), true);
  assert.equal(m("legs\\l1_012", mesh), true);
});

test("no words: every line", () => {
  assert.equal(m("   ", mesh), true);
  assert.equal(m("", undefined), true);
});

test("Game Materials' filter takes a path as typed", () => {
  const lib = {
    templates: [{ title: "car paint metallic 01", path: "base\\surfaces\\materials\\paint\\car_paint\\car_paint_metallic_01_300.mltemplate" }],
    microblends: [{ name: "scratches_random_01", path: "base\\surfaces\\microblends\\scratches_random_01.xbm" }],
  };
  assert.equal(core.searchTemplates(lib, "car_paint_metallic").length, 1);
  assert.equal(core.searchTemplates(lib, "metallic car").length, 1);
  assert.equal(core.searchMicroblends(lib, "scratches random").length, 1);
  assert.equal(core.searchMicroblends(lib, "scratches_random").length, 1);
  assert.equal(core.searchMicroblends(lib, "chrome").length, 0);
  // The folder every microblend shares is not matched: "surfaces" or "micro" would match them all.
  assert.equal(core.searchMicroblends(lib, "surfaces").length, 0);
  assert.equal(core.searchMicroblends(lib, "xbm").length, 1);
});
