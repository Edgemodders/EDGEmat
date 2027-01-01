// EDGEmat's own REDbridge ends when it is not used, and answers REDcode's Stop REDbridge (EDGEmat #38). With the real
// REDbridge and the game's files, in a temporary %LOCALAPPDATA%, so no other tool's REDbridge is asked. 1. Idle: it
// ends, and the next call starts it again with the game loaded. 2. Stop REDbridge: freed, busy, documents, and an old
// or odd request left alone. 3. The key store's own process ends after its last read. 4. The MCP server: two calls at
// once start one REDbridge, a request frees it, and the next call works. Run `npm run build` first. Steps:
// docs/testing.md, "An unused REDbridge ends".
//
//   npm run bridge-rest-check

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as os from "node:os";
import * as path from "node:path";
import * as readline from "node:readline";

const core = createRequire(import.meta.url)("../dist/core.js");
const settings = core.vscodeUserSettings();
const game = await core.resolveGame(settings, {}, true);
const choice = core.resolveBridge(settings);
if (!game || !choice) {
  console.error(`FAIL: ${!game ? "no game folder found" : "REDbridge.exe not found"}`);
  process.exit(1);
}
const cache = core.defaultCacheDir();
const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgemat-rest-"));
process.env.LOCALAPPDATA = work;
const state = path.join(work, "REDcode");
fs.mkdirSync(state);

let failed = false;
const check = (ok, line) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failed = true;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const gone = async (pid, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (!alive(pid)) return true;
  return !alive(pid);
};
/** Asks as REDcode does; the answers by process id. */
let asked = 0;
const ask = async (change = {}) => {
  const id = change.id ?? `${process.pid}-${++asked}`, dir = path.join(state, "free", /^[\w-]+$/.test(id) ? id : "odd");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(state, "free-request.part"), JSON.stringify({ id, at: new Date().toISOString(), pid: process.pid, ...change }));
  fs.renameSync(path.join(state, "free-request.part"), path.join(state, "free-request.json"));
  await sleep(1500);
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
};
const mesh = "base\\environment\\decoration\\garbage\\bins\\medium_dumpster\\medium_dumpster_a.mesh";

const bridge = new core.BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot, idleMs: 3000 });
let server, answering;
try {
  bridge.start();
  const first = await bridge.info(), pid1 = bridge.pid;
  check(!!pid1 && alive(pid1), `1. REDbridge ${first.version} runs (${pid1})`);
  const ended = await gone(pid1, 8000);
  check(ended && bridge.running && bridge.pid === undefined, "idle for 3 seconds: its process is gone, and EDGEmat still counts it as ready");
  let t = Date.now();
  const json = await bridge.toJson(mesh), pid2 = bridge.pid;
  check(!!json.json && !!pid2 && pid2 !== pid1, `the next call starts it again and reads a game file (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  const both = await Promise.all([bridge.info(), bridge.toJson(mesh)]);
  check(both[0].gameLoaded && bridge.pid === pid2, "two calls after it use the same process");

  // 2. Long enough idle times that only the request ends it.
  bridge.options.idleMs = 600_000;
  answering = core.answerFree(() => bridge, () => "Check");
  await bridge.info();
  const busy = await ask();
  check(busy.length === 1 && busy[0].result === "busy" && busy[0].pid === pid2 && alive(pid2), "2. asked right after a call: busy, and it stays");
  const { doc } = await bridge.openDocument({ path: mesh });
  await sleep(5500);
  const held = await ask();
  check(held[0]?.result === "documents" && alive(pid2), "asked with a document open: documents, and it stays");
  await bridge.closeDocument(doc);
  await sleep(5500);
  const old = await ask({ at: new Date(Date.now() - 60_000).toISOString() }), odd = await ask({ id: "..\\odd" });
  check(!old.length && !odd.length && alive(pid2), "a request a minute old, and one with an odd id, are left alone");
  const freed = await ask();
  check(freed.length === 1 && freed[0].result === "freed" && freed[0].tool === "EDGEmat" && freed[0].where === "Check" && (await gone(pid2)), `asked when unused: ${JSON.stringify(freed[0])}, and its process is gone`);
  check(!(await ask()).length, "asked again with none running: no answer");
  check((await bridge.info()).gameLoaded, "and the next call works");
  bridge.stop();
  answering.dispose();

  // A REDbridge that an update moved away: the client is no longer running, so a new one is looked for.
  const lost = new core.BridgeClient({ exe: choice.exe, idleMs: 600_000 });
  lost.on("error", () => undefined);
  lost.start();
  await lost.info();
  lost.free();
  lost.options.exe = path.join(work, "gone", "REDbridge.exe");
  const why = await lost.info().then(() => "", (e) => e.message);
  check(!!why && !lost.running, "a REDbridge that is gone when it should start again: the call fails, and it counts as not running");
  lost.stop();

  // 3. The key store's process; which services have a key is asked, no key is read.
  const keys = new core.KeysBridge({ exe: choice.exe, idleMs: 1500 });
  await keys.info("gemini");
  const keysPid = keys.child?.pid;
  check(!!keysPid && alive(keysPid) && (await gone(keysPid, 6000)), "3. the key store's process ends after its last read");
  keys.close();

  // 4. The MCP server.
  server = spawn(process.execPath, [path.resolve(import.meta.dirname, "../dist/mcp/edgemat-mcp.cjs"), "--game", game.path, "--bridge", choice.exe, "--cache", cache], { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, REDNODE_BRIDGE_URL: "", REDNODE_BRIDGE_TOKEN: "" } });
  let log = "";
  server.stderr.on("data", (d) => (log += d));
  const waiting = new Map();
  readline.createInterface({ input: server.stdout }).on("line", (l) => {
    const m = JSON.parse(l);
    waiting.get(m.id)?.(m);
  });
  let n = 0;
  const send = (method, params) => new Promise((r) => {
    waiting.set(++n, r);
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: n, method, params })}\n`);
  });
  await send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "1" } });
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  const call = () => send("tools/call", { name: "mat_find", arguments: { mesh } });
  const two = await Promise.all([call(), call()]);
  const starts = () => (log.match(/starting .*REDbridge/g) ?? []).length;
  check(two.every((r) => r.result && !r.result.isError) && starts() === 1, `4. the MCP server: two calls at once, ${starts()} REDbridge started${two[0].result?.isError ? `: ${two[0].result.content[0].text}` : ""}`);
  await sleep(5500);
  const assistant = await ask();
  check(assistant.length === 1 && assistant[0].result === "freed" && assistant[0].where === "assistant" && (await gone(assistant[0].pid)), `asked when unused: ${JSON.stringify(assistant[0])}, and its process is gone`);
  const after = await call();
  check(after.result && !after.result.isError && /Starting REDbridge again/.test(log), "its next call works");
} catch (e) {
  console.error(`FAIL: ${e.stack ?? e}`);
  failed = true;
} finally {
  answering?.dispose();
  bridge.stop();
  if (server) {
    server.stdin.end();
    await sleep(500);
    server.kill();
  }
  await sleep(500);
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
