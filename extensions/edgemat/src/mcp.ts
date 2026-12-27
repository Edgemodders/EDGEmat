// EDGEmat's MCP server for assistants ships inside the extension (dist/mcp/edgemat-mcp.cjs, built by
// esbuild.mjs from packages/edgemat-mcp). On start the extension copies it to a fixed path in EDGEmat's own
// folder, so a Claude Code registration survives updates and each update refreshes the file. It also
// registers the server with VS Code's own MCP support where the editor has it (1.101 and later); without
// that API, or where it fails (EDGEkit without Copilot), nothing is registered and the rest works as before.
// "Connect an Assistant (MCP)..." registers it with Claude Code or Codex, or copies the command or a JSON entry
// for other clients (connect.ts). The server reads its keys from its environment, else from REDcode's Keys through a REDbridge
// of its own (EDGEmat #18), so no key goes in its environment; with a REDcode that has no Keys, the keys in
// EDGEmat's secret storage go in there as before (keys.ts, serverEnv). A development (F5) build leaves the
// assistants' server file alone until a row is picked, so opening one does not change what an assistant runs.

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

const bundledFile = (extensionPath: string) => path.join(extensionPath, "dist", "mcp", "edgemat-mcp.cjs");

/** Copies the bundled server to its fixed path when it is missing or differs. */
export function installServer(extensionPath: string, log: Log): void {
  const from = bundledFile(extensionPath);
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
  // A development build's window runs its own server, since it does not touch the assistants' copy.
  const file = context.extensionMode === vscode.ExtensionMode.Development ? bundledFile(context.extensionPath) : serverFile();
  try {
    return [
      changed,
      api.lm.registerMcpServerDefinitionProvider!("edgemat.mcp", {
        onDidChangeMcpServerDefinitions: changed.event,
        provideMcpServerDefinitions: async () => [new api.Def("EDGEmat", process.execPath, [file], { ELECTRON_RUN_AS_NODE: "1", ...(await keys.serverEnv()) }, version)],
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
 * through its own command; Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode, each through its settings file), a
 * "Copy the ... command" or "entry" row for each, then the rows for any MCP client, last (EDGEfx's
 * pattern for every EDGE tool). A plugin that already carries the server is said, and nothing is added beside it. The
 * detection and the commands are in connect.ts. EDGEMAT_CONNECT_HOME points it at a scratch home folder, for tests.
 */
export async function connectAssistant(context: vscode.ExtensionContext, keys: Keys, log: Log): Promise<void> {
  if (!fs.existsSync(bundledFile(context.extensionPath))) {
    void vscode.window.showErrorMessage("EDGEmat: the MCP server file is missing. Reinstall EDGEmat, then try again.");
    return;
  }
  const file = serverFile();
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
          : a.config
            ? `Keeps a copy of ${path.basename(a.config)}, then adds EDGEmat to it. Nothing else changes.`
            : `Registers EDGEmat for every ${a.name} session, replacing an older registration. Then start a new ${a.name} session.`,
      act: "connect", who: a,
    })),
    ...found.filter((a) => !a.connected.plugin).map((a): Row => a.config
      ? { label: `$(json) Copy the ${a.name} entry`, description: "to add it yourself", detail: `The same entry, to paste into ${path.basename(a.config)}.`, act: "copy", who: a }
      : { label: `$(terminal) Copy the ${a.name} command`, description: "to run it yourself", detail: "The same registration, as one line to paste in a terminal.", act: "copy", who: a }),
    { label: "$(json) Copy a JSON entry", description: "for other MCP clients", detail: "The server entry for a client's MCP settings file.", act: "json" },
    { label: "$(file) Reveal the server file", description: file, detail: "Any MCP client can run it with Node 20 or later.", act: "reveal" },
  ];
  const picked = await vscode.window.showQuickPick(rows, { title: "EDGEmat: Connect an Assistant (MCP)", placeHolder: inEditor });
  if (!picked) return;
  // Put in place only now, for a pick that uses it: an F5 window opening the list does not change the server the
  // modder's assistants run (EDGEfx's e7bebd5).
  if (!picked.who?.connected.plugin) {
    installServer(context.extensionPath, log);
    if (!fs.existsSync(file)) {
      void vscode.window.showErrorMessage(`EDGEmat: the MCP server could not be put at ${file}. The log says why.`);
      return;
    }
  }
  if (picked.act === "reveal") {
    await revealInFileExplorer(file);
    return;
  }
  const a = picked.who;
  const node = run.command === process.execPath ? " It runs with VS Code's own Node, since Node 20 or later isn't on the PATH: connect again if VS Code moves." : "";

  // With REDcode's Keys the server reads the keys itself and none go in the client's settings. Else the ones
  // EDGEmat holds, only when asked: the client keeps them in its own settings file, in plain text. Nothing is
  // asked where nothing would be registered (a plugin has the server, or the assistant's command was not found).
  let env = { ...run.env }, declined: string[] = [];
  const held = await keys.serverEnv();
  const names = (Object.keys(KeyEnv) as KeyService[]).filter((id) => held[KeyEnv[id]]).map((id) => (id === "tripo" ? "Tripo" : Services[id].name));
  const registers = picked.act === "json" || (picked.act === "connect" && !!a && a.cli && !a.connected.plugin);
  // A copied command names each key EDGEmat holds as <key>, never the key itself; the user puts theirs in or
  // leaves that part out.
  if (!registers) env = { ...env, ...held };
  else if (names.length) {
    const give = await vscode.window.showQuickPick(
      [
        // Short, so the list does not cut it off: where the key ends up is what is being agreed to.
        { label: `Yes, include my ${names.join(" and ")} key`, detail: a?.config ? `It is stored in plain text in ${path.basename(a.config)} and in the copies kept of that file.` : "The assistant stores it in plain text in its own settings file.", give: true },
        { label: "No", detail: "Every other tool works without a key. You can connect again later.", give: false },
      ],
      { title: "Give the assistant your image service key too?", placeHolder: "Only for making materials from words (mat_generate)." },
    );
    if (!give) return;
    if (give.give) env = { ...env, ...held };
    else declined = Object.keys(held);
  }

  if (picked.act === "json" || !a) {
    await vscode.env.clipboard.writeText(JSON.stringify({ [SERVER]: { command: run.command, args: [file], ...(Object.keys(env).length ? { env } : {}) } }, null, 2));
    void vscode.window.showInformationMessage(`EDGEmat: Copied the JSON entry for EDGEmat's server.${node}`);
    return;
  }
  if (picked.act === "copy") {
    const line = addLine(a.id, { ...run, env: masked(env) }, file);
    await vscode.env.clipboard.writeText(line);
    void vscode.window.showInformationMessage(`EDGEmat: Copied. ${a.config ? `Add it to ${a.config}${names.length ? ", with your key in place of <key> or without that part" : ""}, then start ${a.name} again.` : names.length ? "Put your key in place of <key>, or leave out that part, then paste it in a terminal." : `Paste it in a terminal, then start a new ${a.name} session.`}${node}`);
    log(`MCP: ${line}`);
    return;
  }

  if (a.at) log(`MCP: ${a.id} is not on the PATH; using ${a.at}`);
  const result = await connect(a, shell, { ...run, env }, file, folder, undefined, declined);
  log(a.config ? `MCP: EDGEmat's entry for ${a.config}` : `MCP: ${result.line}`);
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
  const copyIt = a.config ? "Copy the Entry" : "Copy the Command";
  const choice = await vscode.window.showWarningMessage(said, copyIt, "Show Log");
  if (choice === copyIt) await vscode.env.clipboard.writeText(result.line);
  if (choice === "Show Log") void vscode.commands.executeCommand("edgemat.showLog");
}
