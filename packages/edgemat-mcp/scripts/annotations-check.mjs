// The annotations check (#24): starts the built server, reads tools/list, and says for each tool whether
// Codex runs it without asking (readOnlyHint true, or destructiveHint and openWorldHint both false) or asks.
// Fails when a tool has no annotations, or a read asks. Run `npm run build` first.
//
//   node scripts/annotations-check.mjs

import { spawn } from "node:child_process";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const server = spawn(process.execPath, [path.join(here, "..", "dist", "server.cjs")], { stdio: ["pipe", "pipe", "inherit"] });
let buffer = "";
const waiting = new Map();
server.stdout.on("data", (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && waiting.has(msg.id)) waiting.get(msg.id)(msg);
  }
});
let next = 1;
const call = (method, params) =>
  new Promise((resolve) => {
    const id = next++;
    waiting.set(id, resolve);
    server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });

// The tools that only read: they must run without asking.
const Reads = ["mat_templates", "mat_microblends", "mat_colors", "mat_describe", "mat_find", "mat_parts", "mat_materials"];
let failed = false;
try {
  await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "annotations-check", version: "1" } });
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const list = await call("tools/list", {});
  const tools = list.result?.tools ?? [];
  console.log(`${tools.length} tools`);
  for (const t of tools) {
    const a = t.annotations;
    // Codex's rule (EDGEchat's reading, #24): a missing hint counts as true.
    const runs = !!a && (a.readOnlyHint === true || (a.destructiveHint === false && a.openWorldHint === false));
    const bad = !a || (Reads.includes(t.name) && a.readOnlyHint !== true);
    if (bad) failed = true;
    console.log(`${bad ? "FAIL" : "ok  "} ${t.name}: ${a ? JSON.stringify(a) : "no annotations"} -> Codex ${runs ? "runs it" : "asks first"}`);
  }
  if (!tools.length) failed = true;
} finally {
  server.kill();
}
console.log(failed ? "FAIL" : "PASS");
process.exit(failed ? 1 : 0);
