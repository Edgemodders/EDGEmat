import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { freshOwnFolder, OwnMark } from "./ownFolder.mjs";

test("a script clears only a folder it made", (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-own-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  // Somebody's folder: refused, and nothing in it changes.
  const theirs = path.join(tmp, "theirs");
  fs.mkdirSync(path.join(theirs, "inner"), { recursive: true });
  fs.writeFileSync(path.join(theirs, "inner", "keep.txt"), "x");
  assert.throws(() => freshOwnFolder(theirs), /left alone/);
  assert.throws(() => freshOwnFolder(theirs, path.join(theirs, "inner")), /left alone/);
  assert.throws(() => freshOwnFolder(path.join(theirs, "inner"), theirs), /not inside/);
  assert.deepEqual(fs.readdirSync(theirs), ["inner"]);
  assert.equal(fs.readFileSync(path.join(theirs, "inner", "keep.txt"), "utf8"), "x");
  // A new one: made and marked, then cleared by the next run.
  const own = path.join(tmp, "own");
  freshOwnFolder(own);
  fs.writeFileSync(path.join(own, "old.txt"), "x");
  freshOwnFolder(own);
  assert.deepEqual(fs.readdirSync(own), [OwnMark]);
  // A part of it cleared, the rest kept.
  fs.mkdirSync(path.join(own, "part"));
  fs.writeFileSync(path.join(own, "part", "old.txt"), "x");
  fs.writeFileSync(path.join(own, "stays.txt"), "x");
  freshOwnFolder(own, path.join(own, "part"));
  assert.deepEqual(fs.readdirSync(own).sort(), [OwnMark, "part", "stays.txt"]);
  assert.deepEqual(fs.readdirSync(path.join(own, "part")), []);
});
