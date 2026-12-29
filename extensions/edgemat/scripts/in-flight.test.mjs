// Unit tests for making a cached image once (core inFlight.ts): two renders that want the same texture or
// microblend at the same moment, with a stand-in for REDbridge. Run `npm run build` first, then `npm run test:unit`.

import { strict as assert } from "node:assert";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import { after, test } from "node:test";

const require = createRequire(import.meta.url);
const core = require("../dist/core.js");
const { PNG } = require("pngjs");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-in-flight-"));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** A bridge whose toPng takes a moment, each call a little longer, and counts what it was asked. */
function slowBridge({ fail = 0 } = {}) {
  const b = {
    calls: 0,
    async toPng(gamePath, out) {
      const n = ++b.calls;
      await new Promise((r) => setTimeout(r, 20 * n));
      if (n <= fail) throw new Error("The bridge is busy.");
      const png = new PNG({ width: 8, height: 8 });
      for (let i = 0; i < png.data.length; i++) png.data[i] = (i * 7) % 256;
      fs.writeFileSync(out, PNG.sync.write(png));
    },
  };
  return b;
}
const images = () => fs.readdirSync(path.join(dir, "images"));

test("one texture asked for by two renders at once: both get it, made once", async () => {
  const bridge = slowBridge();
  const texture = { gamePath: "base\\a.xbm" };
  const [a, b] = await Promise.all([core.wholeTexture(bridge, dir, texture), core.wholeTexture(bridge, dir, texture)]);
  assert.equal(a, b);
  assert.equal(PNG.sync.read(fs.readFileSync(a)).width, 8);
  assert.equal(bridge.calls, 1);
});

test("a failure is not kept: the next call tries again", async () => {
  const bridge = slowBridge({ fail: 1 });
  const texture = { gamePath: "base\\b.xbm" };
  const both = await Promise.allSettled([core.wholeTexture(bridge, dir, texture), core.wholeTexture(bridge, dir, texture)]);
  assert.deepEqual(both.map((r) => r.status), ["rejected", "rejected"]);
  assert.ok(fs.existsSync(await core.wholeTexture(bridge, dir, texture)));
  assert.equal(bridge.calls, 2);
});

test("a surface page's image and a microblend, the same way", async () => {
  const bridge = slowBridge();
  const image = () => core.textureImage(bridge, dir, "base\\c.xbm", 4, "color");
  const [a, b] = await Promise.all([image(), image()]);
  assert.ok(a);
  assert.equal(a, b);
  assert.equal(bridge.calls, 1);
  const mb = "base\\d.xbm";
  await Promise.all([core.loadMicroblends(bridge, dir, [mb]), core.loadMicroblends(bridge, dir, [mb])]);
  assert.equal(bridge.calls, 2);
  assert.ok(core.readMicroblend(dir, mb));
});

test("no temp file stays behind", () => {
  assert.deepEqual(fs.readdirSync(dir, { recursive: true }).filter((f) => String(f).includes("tmp-")), []);
  assert.equal(images().length, 3);
});
