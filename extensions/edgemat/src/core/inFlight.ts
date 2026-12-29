// Making a cached file once: two renders often want the same image at the same time (a look changed while
// the first is still drawn), and the MCP server may want it from another process.

import * as crypto from "node:crypto";
import * as fs from "node:fs";

const running = new Map<string, Promise<unknown>>();

/**
 * Runs `work` for the file `key`, or waits for the run already making it, and gives both callers its
 * result. A failure is not kept: the next call tries again.
 */
export function once<T>(key: string, work: () => Promise<T>): Promise<T> {
  const now = running.get(key) as Promise<T> | undefined;
  if (now) return now;
  const run = work().finally(() => running.delete(key));
  running.set(key, run);
  return run;
}

/** A name beside `file` for a file on its way there, never the same twice, in any process. */
export function tempBeside(file: string, extension = ""): string {
  return `${file}.tmp-${process.pid}-${crypto.randomBytes(4).toString("hex")}${extension}`;
}

/**
 * Puts a finished temp file in its place, so nobody reads `file` half written. When another process has
 * put its own there and has it open, that one stays: it was made from the same texture.
 */
export function putInPlace(temp: string, file: string): void {
  try {
    fs.renameSync(temp, file);
  } catch (e) {
    fs.rmSync(temp, { force: true });
    if (!fs.existsSync(file)) throw e;
  }
}
