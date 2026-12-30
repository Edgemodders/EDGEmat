// Unit tests for the plain names of colors (core colors.ts). Run `npm run build` first, then `npm run test:unit`.

import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { test } from "node:test";

const core = createRequire(import.meta.url)("../dist/core.js");
const name = (hex) => core.plainColorName([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));

test("brick, maroon and other dark reds are red, not brown", () => {
  assert.equal(name("#983b31"), "red");
  assert.equal(name("#6a1a20"), "dark red");
  assert.equal(name("#5a1414"), "dark red");
  assert.match(name("#4a1512"), /red$/);
});

test("reddish browns, rust and leather stay brown", () => {
  for (const hex of ["#5b2a22", "#6b3a30", "#7b5548", "#65332f", "#8b4326", "#853212", "#87321c", "#7a4a28", "#5b3a29"]) assert.match(name(hex), /brown$/, hex);
});

test("a wine red leaning to purple is not brown", () => {
  assert.equal(name("#68143e"), "dark red");
  assert.match(name("#491b32"), /red$/);
});

test("a light red is pink, a strong one red", () => {
  assert.equal(name("#f0a0a8"), "pink");
  assert.match(name("#d42020"), /red$/);
});
