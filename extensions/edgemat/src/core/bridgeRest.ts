// Answers REDcode's Stop REDbridge (REDcode's API page, "Stop REDbridge"; EDGEmat #38): it asks every program with a
// REDbridge of its own to end it while it is not using it, since each holds about 1 GB. From REDcode's (MIT)
// extensions/redcode/src/bridgeRest.ts at 6e90b2d, the answering side only. No VS Code imports: the MCP server
// bundles it too.
//
// How they talk: the one that asks makes the folder free\<id> in %LOCALAPPDATA%\REDcode and writes free-request.json
// beside it; each that has a REDbridge ends it or keeps it, and puts its answer in that folder.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";

/** How long without a call until EDGEmat's own REDbridge ends: in an editor window, and in the MCP server. */
export const IdleMs = { window: 30 * 60_000, assistant: 15 * 60_000 };
/** One used this short a time ago is kept: it is likely in the middle of a longer job. */
const QuietMs = 5000;
const OldMs = 10_000;

const redcodeState = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "REDcode");

/**
 * Watches for the request and answers it for `client`'s REDbridge, when it has one running. `where` is the window's
 * workspace, or "assistant". The request is left alone when it is old, answered already, or its id is no plain name.
 */
export function answerFree(client: () => BridgeClient | undefined, where: () => string | undefined): { dispose(): void } {
  const dir = redcodeState();
  let seen = "";
  const check = (): void => {
    let request: { id?: unknown; at?: unknown };
    try {
      request = JSON.parse(fs.readFileSync(path.join(dir, "free-request.json"), "utf8"));
    } catch {
      return;
    }
    const { id, at } = request;
    if (typeof id !== "string" || id === seen || !/^[\w-]+$/.test(id)) return;
    seen = id;
    if (!(Math.abs(Date.now() - Date.parse(String(at))) <= OldMs)) return;
    const one = client(), pid = one?.pid;
    if (!one || pid === undefined) return;
    const result = one.free(QuietMs);
    if (result === "off") return;
    try {
      const file = path.join(dir, "free", id, `${pid}.json`), part = `${file}.${process.pid}.part`;
      fs.writeFileSync(part, JSON.stringify({ pid, tool: "EDGEmat", where: where(), result }));
      fs.renameSync(part, file);
    } catch {
      // The one that asked has gone.
    }
  };
  let watcher: fs.FSWatcher | undefined;
  try {
    watcher = fs.watch(dir, (_event, file) => {
      if (!file || file.toLowerCase() === "free-request.json") setTimeout(check, 50);
    });
    watcher.on("error", () => undefined);
    watcher.unref();
  } catch {
    // No such folder (REDcode never ran here): this one's REDbridge ends after its idle time only.
  }
  return { dispose: () => watcher?.close() };
}
