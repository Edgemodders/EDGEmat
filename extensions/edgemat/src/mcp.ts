// EDGEmat's MCP server for assistants ships inside the extension (dist/mcp/edgemat-mcp.cjs, built by
// esbuild.mjs from packages/edgemat-mcp). On start the extension copies it to a fixed path in EDGEmat's own
// folder, so a Claude Code registration survives updates and each update refreshes the file. It also
// registers the server with VS Code's own MCP support where the editor has it (1.101 and later); without
// that API, or where it fails (EDGEkit without Copilot), nothing is registered and the rest works as before.
// "Connect an Assistant (MCP)..." registers it with Claude Code or Codex, or copies the command or a JSON entry
// for other clients (connect.ts). The server reads its keys from its environment, else from REDcode's Keys through a REDbridge
// of its own (EDGEmat #18), so no key goes in its environment; with a REDcode that has no Keys, the keys in
// EDGEmat's secret storage go in there as before (keys.ts, serverEnv).

import * as vscode from "vscode";
import { execFile, exec } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { revealInFileExplorer } from "./reveal";
import { defaultCacheDir, KeyEnv, Services, type KeyService } from "./core";
import type { Keys } from "./keys";
import { addLine, type Assistant, connect, findAssistants, masked, type Run, SERVER, stateOf } from "./connect";

type Log = (line: string) => void;

/** Where the server lives for assistants: the same path for every version of EDGEmat. */
export const serverFile = () => path.join(defaultCacheDir(), "mcp", "edgemat-mcp.cjs");

/** Copies the bundled server to its fixed path when it is missing or differs. */
export function installServer(extensionPath: string, log: Log): void {
  const from = path.join(extensionPath, "dist", "mcp", "edgemat-mcp.cjs");
  const to = serverFile();
  try {
    if (!fs.existsSync(from)) return log(`MCP: no server in the extension at ${from}`);
    const bundled = fs.readFileSync(from);
    if (fs.existsSync(to) && fs.readFileSync(to).equals(bundled)) return;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const temp = `${to}.${process.pid}.tmp`;
    fs.writeFileSync(temp, bundled);
    fs.renameSync(temp, to);
    log(`MCP: server updated at ${to}`);
  } catch (e) {
    log(`MCP: could not copy the server to ${to}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

interface McpApi {
  registerMcpServerDefinitionProvider?: (id: string, provider: unknown) => vscode.Disposable;
}
type McpDefinition = new (label: string, command: string, args: string[], env: Record<string, string>, version?: string) => unknown;

const editorMcp = () => {
  const lm = (vscode as unknown as { lm?: McpApi }).lm;
  const Def = (vscode as unknown as { McpStdioServerDefinition?: McpDefinition }).McpStdioServerDefinition;
  return lm?.registerMcpServerDefinitionProvider && Def ? { lm, Def } : undefined;
};

/** Registers the server with the editor's own MCP support, when it has one. VS Code's binary runs it as Node. */
export function registerWithEditor(context: vscode.ExtensionContext, keys: Keys, version: string, log: Log): vscode.Disposable[] {
  const api = editorMcp();
  if (!api) return [];
  const changed = new vscode.EventEmitter<void>();
  try {
    return [
      changed,
      api.lm.registerMcpServerDefinitionProvider!("edgemat.mcp", {
        onDidChangeMcpServerDefinitions: changed.event,
        provideMcpServerDefinitions: async () => [new api.Def("EDGEmat", process.execPath, [serverFile()], { ELECTRON_RUN_AS_NODE: "1", ...(await keys.serverEnv()) }, version)],
      }),
      context.secrets.onDidChange((e) => {
        if (e.key.startsWith("edgemat.")) changed.fire();
      }),
    ];
  } catch (e) {
    changed.dispose();
    log(`MCP: the editor's MCP support is here but refused the server, so agents in this editor won't see it: ${e instanceof Error ? e.message : String(e)}`);
    return [];
  }
}

/** Node 20 or later on the PATH, for Claude Code to run the server with; else VS Code's own binary as Node. */
function runner(): Promise<{ command: string; env: Record<string, string> }> {
  return new Promise((resolve) => {
    execFile("node", ["--version"], { windowsHide: true, timeout: 10000 }, (err, out) => {
      const major = Number(/^v(\d+)/.exec(String(out).trim())?.[1] ?? 0);
      resolve(!err && major >= 20 ? { command: "node", env: {} } : { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } });
    });
  });
}

/**
 * "Connect an Assistant (MCP)...": a "Connect ..." row for each assistant found on the PC (Claude Code and Codex, each
 * through its own command), a "Copy the ... command" row for each, then the rows for any MCP client, last (EDGEfx's
 * pattern for every EDGE tool). A plugin that already carries the server is said, and nothing is added beside it. The
 * detection and the commands are in connect.ts. EDGEMAT_CONNECT_HOME points it at a scratch home folder, for tests.
 */
export async function connectAssistant(context: vscode.ExtensionContext, keys: Keys, log: Log): Promise<void> {
  installServer(context.extensionPath, log);
  const file = serverFile();
  if (!fs.existsSync(file)) {
    void vscode.window.showErrorMessage("EDGEmat: the MCP server file is missing. Reinstall EDGEmat, then try again. The log says why.");
    return;
  }
  const scratch = process.env.EDGEMAT_CONNECT_HOME;
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const shell: Run = (line, cwd) =>
    new Promise((resolve) => exec(line, { windowsHide: true, timeout: 60000, ...(cwd ? { cwd } : {}) }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout}${stderr}`.trim() })));
  const [run, found] = await Promise.all([runner(), findAssistants(scratch || os.homedir(), shell, folder, scratch ? undefined : process.env.APPDATA)]);
  // Only VS Code's own chat reads the editor's MCP registration, and EDGEkit turns that chat off (chat.disableAIFeatures);
  // Claude Code never reads it. So the line names VS Code's chat, and only when it is on.
  const chatOn = !!editorMcp() && vscode.workspace.getConfiguration("chat").get<boolean>("disableAIFeatures") !== true;
  const inEditor = chatOn ? "VS Code's own chat already sees EDGEmat's tools. For any other assistant, pick one below." : "Pick how to connect an assistant to EDGEmat's tools.";
  type Row = vscode.QuickPickItem & { act: "connect" | "copy" | "json" | "reveal"; who?: Assistant };
  const rows: Row[] = [
    ...found.map((a): Row => ({
      label: `$(plug) Connect ${a.name}`,
      description: stateOf(a),
      detail: a.connected.plugin && (a.connected.user || a.connected.here)
        ? "Every tool runs twice. Pick it for the line that removes EDGEmat's own entry, leaving the plugin's."
        : a.connected.plugin
          ? `Nothing to do: the plugin brings EDGEmat's tools to ${a.name}. A second registration would run every tool twice.`
          : `Registers EDGEmat for every ${a.name} session, replacing an older registration. Then start a new ${a.name} session.`,
      act: "connect", who: a,
    })),
    ...found.filter((a) => !a.connected.plugin).map((a): Row => ({ label: `$(terminal) Copy the ${a.name} command`, description: "to run it yourself", detail: "The same registration, as one line to paste in a terminal.", act: "copy", who: a })),
    { label: "$(json) Copy a JSON entry", description: "for other MCP clients", detail: "The server entry for a client's MCP settings file.", act: "json" },
    { label: "$(file) Reveal the server file", description: file, detail: "Any MCP client can run it with Node 20 or later.", act: "reveal" },
  ];
  const picked = await vscode.window.showQuickPick(rows, { title: "EDGEmat: Connect an Assistant (MCP)", placeHolder: inEditor });
  if (!picked) return;
  if (picked.act === "reveal") {
    await revealInFileExplorer(file);
    return;
  }
  const a = picked.who;
  const node = run.command === process.execPath ? " It runs with VS Code's own Node, since Node 20 or later isn't on the PATH: connect again if VS Code moves." : "";

  // With REDcode's Keys the server reads the keys itself and none go in the client's settings. Else the ones
  // EDGEmat holds, only when asked: the client keeps them in its own settings file, in plain text. Nothing is
  // asked where nothing would be registered (a plugin has the server, or the assistant's command was not found).
  let env = { ...run.env };
  const held = await keys.serverEnv();
  const names = (Object.keys(KeyEnv) as KeyService[]).filter((id) => held[KeyEnv[id]]).map((id) => (id === "tripo" ? "Tripo" : Services[id].name));
  const registers = picked.act === "json" || (picked.act === "connect" && !!a && a.cli && !a.connected.plugin);
  // A copied command names each key EDGEmat holds as <key>, never the key itself; the user puts theirs in or
  // leaves that part out.
  if (!registers) env = { ...env, ...held };
  else if (names.length) {
    const give = await vscode.window.showQuickPick(
      [
        { label: `Yes, include my ${names.join(" and ")} key`, detail: "So the assistant can make materials from words (mat_generate). The client stores the key in its own settings file, in plain text.", give: true },
        { label: "No", detail: "Every other tool works without a key. You can connect again later.", give: false },
      ],
      { title: "Give the assistant your image service key too?" },
    );
    if (!give) return;
    if (give.give) env = { ...env, ...held };
  }

  if (picked.act === "json" || !a) {
    await vscode.env.clipboard.writeText(JSON.stringify({ [SERVER]: { command: run.command, args: [file], ...(Object.keys(env).length ? { env } : {}) } }, null, 2));
    void vscode.window.showInformationMessage(`EDGEmat: Copied the JSON entry for EDGEmat's server.${node}`);
    return;
  }
  if (picked.act === "copy") {
    const line = addLine(a.id, { ...run, env: masked(env) }, file);
    await vscode.env.clipboard.writeText(line);
    void vscode.window.showInformationMessage(`EDGEmat: Copied. ${names.length ? "Put your key in place of <key>, or leave out that part, then paste it in a terminal." : `Paste it in a terminal, then start a new ${a.name} session.`}${node}`);
    log(`MCP: ${line}`);
    return;
  }

  if (a.at) log(`MCP: ${a.id} is not on the PATH; using ${a.at}`);
  const result = await connect(a, shell, { ...run, env }, file, folder);
  log(`MCP: ${result.line}`);
  if (result.removed.length) log(`MCP: removed EDGEmat's earlier registration with ${a.name} (${result.removed.join(", ")})`);
  log(`MCP: ${result.said}`);
  const said = result.said.startsWith("EDGEmat") ? result.said : `EDGEmat: ${result.said}`;
  if (result.ok) {
    void vscode.window.showInformationMessage(`${said}${(await keys.shared()) ? " It reads your image service and Tripo keys from REDcode's Keys." : ""}${node}`);
    return;
  }
  if (a.connected.plugin) {
    if (!result.copy) {
      void vscode.window.showInformationMessage(said);
      return;
    }
    // Connected twice: the modder's own entry is theirs to remove, so the line is only copied.
    if ((await vscode.window.showWarningMessage(said, "Copy the Remove Command")) === "Copy the Remove Command") await vscode.env.clipboard.writeText(result.copy);
    return;
  }
  const choice = await vscode.window.showWarningMessage(said, "Copy the Command", "Show Log");
  if (choice === "Copy the Command") await vscode.env.clipboard.writeText(result.line);
  if (choice === "Show Log") void vscode.commands.executeCommand("edgemat.showLog");
}
