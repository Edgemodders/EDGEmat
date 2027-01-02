// Unit tests for the relief picture of a normal map (core thumbnail.ts): bumps that tilt only up and down, such as
// horizontal boards, are drawn too. Run with `npm run test:unit`.
import { strict as assert } from "node:assert";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PNG } from "pngjs";

const ext = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-thumbnail-"));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const built = path.join(ext, "dist", "thumbnail-test.mjs");
createRequire(path.join(ext, "package.json"))("esbuild").buildSync({ entryPoints: [path.join(ext, "src/core/thumbnail.ts")], bundle: true, format: "esm", platform: "node", external: ["pngjs"], outfile: built, logLevel: "error" });
const { writeThumbnail } = await import(pathToFileURL(built).href);
fs.rmSync(built);

/** A 64 pixel normal map: red and green from `tilt(x, y)`. Returns the relief's pixels, or undefined when it is called flat. */
function relief(name, tilt, contrast = "full") {
  const img = new PNG({ width: 64, height: 64 });
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) img.data.set([...tilt(x, y), 255, 255], (y * 64 + x) * 4);
  const from = path.join(tmp, `${name}.png`), to = path.join(tmp, `${name}-out.png`);
  fs.writeFileSync(from, PNG.sync.write(img));
  return writeThumbnail(from, to, 64, "relief", contrast) ? PNG.sync.read(fs.readFileSync(to)) : undefined;
}
const at = (p, x, y) => p.data[(y * 64 + x) * 4];
/** A raised band every 16 pixels: its near edge tilts one way, its far edge the other. Green points down, as the game's. */
const edge = (i) => (i % 16 === 2 || i % 16 === 3 ? 40 : i % 16 === 12 || i % 16 === 13 ? 216 : 128);

test("horizontal boards are drawn, their top edges light", () => {
  const p = relief("boards", (x, y) => [126 + (x % 3), edge(y)]);
  assert.ok(p, "not flat");
  assert.ok(at(p, 30, 18) > 200 && at(p, 30, 28) < 60);
});

test("bumps to the sides are drawn from red, as before", () => {
  const p = relief("slats", (x) => [edge(x), 128]);
  assert.ok(p);
  assert.ok(at(p, 18, 30) < 60 && at(p, 28, 30) > 200);
});

test("a flat normal map is flat", () => assert.equal(relief("flat", () => [128, 128]), undefined));

test("a mask is read from red whatever green holds", () => {
  const p = relief("mask", (x, y) => [128, edge(y)], "none");
  assert.equal(at(p, 30, 18), 128);
});
