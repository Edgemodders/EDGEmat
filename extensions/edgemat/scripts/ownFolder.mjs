// A script never clears a folder it did not make (the owner's word, 2026-12-26; CLAUDE.md, Conventions).
// A check that writes into a folder it is given marks it with a file, and clears it only with that mark.
import * as fs from "node:fs";
import * as path from "node:path";

export const OwnMark = ".edgemat-made";

/**
 * Makes `dir` ready for a script: made and marked when it is new or empty; `clear` (a folder inside it, or
 * `dir` itself) deleted when the mark is there. Refuses, touching nothing, when `clear` holds files and
 * `dir` has no mark.
 */
export function freshOwnFolder(dir, clear = dir) {
  const root = path.resolve(dir), target = path.resolve(clear), inside = path.relative(root, target);
  if (inside.startsWith("..") || path.isAbsolute(inside)) throw new Error(`${target} is not inside ${root}: left alone.`);
  const mark = path.join(root, OwnMark);
  if (fs.existsSync(target) && fs.readdirSync(target).length) {
    if (!fs.existsSync(mark)) throw new Error(`${target} is already there and EDGEmat's scripts did not make it (no ${OwnMark} in ${root}), so it is left alone. Name a new folder.`);
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(mark, "Made by EDGEmat's check scripts: they may clear it.\n");
}
