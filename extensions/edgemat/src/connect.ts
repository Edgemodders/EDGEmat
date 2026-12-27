// Which assistants this PC has, and whether each already reaches EDGEmat's MCP server: for "Connect an Assistant
// (MCP)...", one "Connect ..." row for each assistant found (the owner's yes, 2026-12-26, for every EDGE tool). Copied
// from EDGEfx's src/connect.ts (MIT, Edgemodders; its main 8b0103a, then e7bebd5), the pattern, with EDGEmat's own: a
// command found in its installer's folder when it is not on the PATH, and keys in the server's environment, never shown.
// Claude Code and Codex go through their own commands; Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode by an
// entry written into their own settings file, after a backup, every other entry kept (the owner's yes, 2026-12-27). When an installed,
// enabled Claude Code plugin already carries the server, a registration of our own beside it runs every tool twice, so
// we say so and add none. No VS Code imports: the home folder and the way a command runs are given, so the tests use a
// scratch home and stand-in commands, never the owner's real settings.
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Runs a command line in a shell (claude is often a .cmd on Windows), in `cwd` when given. */
export type Run = (line: string, cwd?: string) => Promise<{ ok: boolean; out: string }>;

export const SERVER = 'edgemat';

type CommandId = 'claude' | 'codex';
type FileId = 'desktop' | 'gemini' | 'cursor' | 'windsurf' | 'opencode';
type Runner = { command: string; env: Record<string, string> };

export type Assistant = {
  id: CommandId | FileId;
  name: string;
  /** Its command answered, on the PATH or where its installer puts it. Without it the row can only copy the command. An app by its file: true. */
  cli: boolean;
  /** The command's file, when it was found in its installer's folder and not on the PATH. */
  at?: string;
  /** How EDGEmat reaches it now. */
  connected: { user: boolean; here: boolean; plugin?: string };
  /** For an app connected by its settings file: that file. */
  config?: string;
};

const ASK = "ask it about a garment's materials.";

/** The apps connected through their own settings file: where it is, and how the app takes a new entry. */
const FILE_APPS: { id: FileId; name: string; folder: (home: string, appData: string) => string; file: string; next: string }[] = [
  { id: 'desktop', name: 'Claude Desktop', folder: (_, appData) => path.join(appData, 'Claude'), file: 'claude_desktop_config.json', next: `Quit Claude Desktop from its icon by the clock and start it again, then ${ASK}` },
  { id: 'gemini', name: 'Gemini CLI', folder: (h) => path.join(h, '.gemini'), file: 'settings.json', next: `Start a new Gemini CLI session and ${ASK}` },
  { id: 'cursor', name: 'Cursor', folder: (h) => path.join(h, '.cursor'), file: 'mcp.json', next: `Cursor takes it at its next start, or in its settings' MCP list. Then ${ASK}` },
  { id: 'windsurf', name: 'Windsurf', folder: (h) => path.join(h, '.codeium', 'windsurf'), file: 'mcp_config.json', next: `Refresh the list in Windsurf's MCP settings, or start it again. Then ${ASK}` },
  { id: 'opencode', name: 'OpenCode', folder: (h) => path.join(h, '.config', 'opencode'), file: 'opencode.json', next: `Start a new OpenCode session and ${ASK}` },
];
const fileApp = (id: Assistant['id']) => FILE_APPS.find((f) => f.id === id);

/** Where the servers are in an app's settings file. */
const keyOf = (id: Assistant['id']) => (id === 'opencode' ? 'mcp' : 'mcpServers');

const readJson = (file: string): any => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return undefined; } };
const samePath = (a: string, b: string) => a.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase() === b.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** An installed and enabled Claude Code plugin that carries a server of this name, as `plugin:<plugin>:<server>`. */
export function pluginWith(home: string, server: string): string | undefined {
  const installed = readJson(path.join(home, '.claude', 'plugins', 'installed_plugins.json'))?.plugins ?? {};
  const enabled = readJson(path.join(home, '.claude', 'settings.json'))?.enabledPlugins ?? {};
  for (const [key, installs] of Object.entries<any[]>(installed)) {
    if (enabled[key] !== true) continue; // an entry there only turns on a plugin that is installed; both are needed
    for (const install of Array.isArray(installs) ? installs : []) {
      const dir = install?.installPath;
      if (typeof dir !== 'string') continue;
      const manifest = readJson(path.join(dir, '.claude-plugin', 'plugin.json'));
      let servers = manifest?.mcpServers;
      if (typeof servers === 'string') servers = readJson(path.resolve(dir, servers))?.mcpServers ?? readJson(path.resolve(dir, servers));
      servers ??= readJson(path.join(dir, '.mcp.json'))?.mcpServers ?? readJson(path.join(dir, '.mcp.json'));
      if (servers && typeof servers === 'object' && server in servers) return `plugin:${manifest?.name ?? key.split('@')[0]}:${server}`;
    }
  }
  return undefined;
}

/** Where an assistant's installers put its command, when that folder may not be on the PATH the editor got. */
export function spotsFor(id: CommandId, home: string, appData = path.join(home, 'AppData', 'Roaming'), windows = process.platform === 'win32'): string[] {
  if (windows) return [...(id === 'claude' ? [path.join(home, '.local', 'bin', 'claude.exe')] : []), path.join(appData, 'npm', `${id}.cmd`)];
  return id === 'claude' ? [path.join(home, '.local', 'bin', 'claude'), path.join(home, '.claude', 'local', 'claude')] : [];
}

/** The assistants found on this PC: by their command, or by their settings folder when the command is not on the PATH. */
export async function findAssistants(home: string, run: Run, folder?: string, appData?: string): Promise<Assistant[]> {
  const found: Assistant[] = [];
  const [claudeCli, codexCli] = await Promise.all([run('claude --version'), run('codex --version')]);
  const spot = (id: CommandId, ok: boolean) => (ok ? undefined : spotsFor(id, home, appData).find((f) => fs.existsSync(f)));
  const claudeAt = spot('claude', claudeCli.ok), codexAt = spot('codex', codexCli.ok);
  if (claudeCli.ok || claudeAt || fs.existsSync(path.join(home, '.claude.json')) || fs.existsSync(path.join(home, '.claude'))) {
    const config = readJson(path.join(home, '.claude.json')) ?? {};
    const project = folder ? Object.entries<any>(config.projects ?? {}).find(([p]) => samePath(p, folder))?.[1] : undefined;
    found.push({
      id: 'claude', name: 'Claude Code', cli: claudeCli.ok || !!claudeAt, ...(claudeAt ? { at: claudeAt } : {}),
      connected: { user: !!config.mcpServers?.[SERVER], here: !!project?.mcpServers?.[SERVER], plugin: pluginWith(home, SERVER) },
    });
  }
  if (codexCli.ok || codexAt || fs.existsSync(path.join(home, '.codex'))) {
    let toml = '';
    try { toml = fs.readFileSync(path.join(home, '.codex', 'config.toml'), 'utf8'); } catch { /* none yet */ }
    found.push({ id: 'codex', name: 'Codex', cli: codexCli.ok || !!codexAt, ...(codexAt ? { at: codexAt } : {}), connected: { user: new RegExp(`^\\s*\\[mcp_servers\\.("?)${SERVER}\\1\\]`, 'm').test(toml), here: false } });
  }
  // The apps, by their settings folder alone: their commands open windows, so none is run.
  for (const app of FILE_APPS) {
    const dir = app.folder(home, appData ?? path.join(home, 'AppData', 'Roaming'));
    if (!fs.existsSync(dir)) continue;
    const plain = path.join(dir, app.file), jsonc = plain.replace(/\.json$/, '.jsonc');
    const config = app.id === 'opencode' && !fs.existsSync(plain) && fs.existsSync(jsonc) ? jsonc : plain;
    found.push({ id: app.id, name: app.name, cli: true, config, connected: { user: !!readJson(config)?.[keyOf(app.id)]?.[SERVER], here: false } });
  }
  return found;
}

/** What a row says of how EDGEmat reaches the assistant now. */
export function stateOf(a: Assistant): string {
  if (a.connected.plugin && (a.connected.user || a.connected.here)) return `connected twice: by the EDGE plugin (${a.connected.plugin}) and by an entry of its own${a.connected.user ? '' : ' in this folder'}`;
  if (a.connected.plugin) return `connected by the EDGE plugin (${a.connected.plugin})`;
  if (a.connected.user) return 'connected';
  if (a.connected.here) return 'connected in this folder only';
  return a.cli ? '' : `its ${a.id} command is not on the PATH`;
}

const quote = (s: string) => `"${s}"`;

const isKey = (name: string) => /key|token|secret|password/i.test(name);

/** An environment with each key's value as `<key>`: for a line that is copied, shown or logged. */
export const masked = (env: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(env).map(([k, v]) => [k, isKey(k) ? '<key>' : v]));

/** EDGEmat's entry in an app's settings file: OpenCode's has the command as a list, the others the shape Claude Desktop set. */
export function entryFor(id: Assistant['id'], runner: Runner, file: string): Record<string, unknown> {
  const env = Object.keys(runner.env).length ? runner.env : undefined;
  if (id === 'opencode') return { type: 'local', command: [runner.command, file], enabled: true, ...(env ? { environment: env } : {}) };
  return { command: runner.command, args: [file], ...(env ? { env } : {}) };
}

/** The one line that registers the server with an assistant, for every session of it; for an app, its entry as text to paste into its settings file. */
export function addLine(id: Assistant['id'], runner: Runner, file: string): string {
  if (fileApp(id)) return JSON.stringify({ [keyOf(id)]: { [SERVER]: entryFor(id, runner, file) } }, null, 2);
  const env = Object.entries(runner.env);
  if (id === 'claude') return ['claude mcp add --scope user', SERVER, ...env.map(([k, v]) => `-e ${k}=${v}`), '--', quote(runner.command), quote(file)].join(' ');
  return ['codex mcp add', SERVER, ...env.map(([k, v]) => `--env ${k}=${v}`), '--', quote(runner.command), quote(file)].join(' ');
}

/** `copy`: a line for the modder to copy and run, when the right step is theirs to take. */
export type Outcome = { ok: boolean; said: string; line: string; removed: string[]; copy?: string };

/**
 * What stays of an earlier entry's environment when an app is connected again: what the modder put there, such as a key
 * (EDGEfab's keptEnv, ea2165b). Not the runner's own setting, and not a key they just said not to include.
 */
function keptEnv(had: any, declined: string[]): Record<string, string> {
  const old = had?.env ?? had?.environment;
  if (!old || typeof old !== 'object' || Array.isArray(old)) return {};
  return Object.fromEntries(Object.entries<string>(old).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE' && !declined.includes(k)));
}

/**
 * Writes EDGEmat's entry into an app's settings file: read whole, a copy kept beside it first, every other entry kept,
 * written through a temporary file. A file that is not plain JSON (comments, trailing commas) or cannot be read or
 * written is left as it is, with the entry to copy, its keys masked. `stamp` names the backup.
 */
function writeEntry(a: Assistant, runner: Runner, file: string, stamp: string, declined: string[]): Outcome {
  const config = a.config!, key = keyOf(a.id);
  let copy = addLine(a.id, { ...runner, env: masked(runner.env) }, file);
  const left = (why: string): Outcome => ({ ok: false, line: copy, removed: [], copy, said: `${why} Copy EDGEmat's entry and add it there yourself.` });
  let temp: string | undefined, backup: string | undefined;
  try {
    const exists = fs.existsSync(config);
    let json: Record<string, any> = {};
    if (exists) {
      const text = fs.readFileSync(config, 'utf8');
      let read: unknown;
      try { read = text.trim() ? JSON.parse(text) : {}; } catch { /* not plain JSON */ }
      if (!read || typeof read !== 'object' || Array.isArray(read)) return left(`${config} is not plain JSON (it may have comments in it), so EDGEmat left it as it is.`);
      json = read;
    }
    const servers = json[key];
    if (servers !== undefined && (!servers || typeof servers !== 'object' || Array.isArray(servers))) return left(`${config} has "${key}" in a shape EDGEmat does not know, so it was left as it is.`);
    const had = servers?.[SERVER];
    const hadKey = Object.entries(had?.env ?? had?.environment ?? {}).some(([k, v]) => isKey(k) && !!v);
    const kept = Object.keys(keptEnv(had, declined)).filter((k) => !(k in runner.env));
    const env = { ...keptEnv(had, declined), ...runner.env };
    copy = addLine(a.id, { ...runner, env: masked(env) }, file);
    if (exists) {
      const to = `${config}.${stamp}.${SERVER}-backup`;
      fs.copyFileSync(config, to, fs.constants.COPYFILE_EXCL);
      backup = to;
    }
    json[key] = { ...servers, [SERVER]: entryFor(a.id, { ...runner, env }, file) };
    // A settings file kept elsewhere through a link stays a link: the file it leads to is the one replaced.
    const real = exists ? fs.realpathSync(config) : config;
    temp = `${real}.${SERVER}-${process.pid}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(json, null, 2)}\n`);
    fs.renameSync(temp, real);
    return {
      ok: true, line: copy, removed: had ? ['its earlier entry, replaced'] : [],
      said: `EDGEmat is connected to ${a.name}: its entry is in ${config}${backup ? `, and the file as it was is kept beside it (${path.basename(backup)}${hadKey ? ', with the key the earlier entry had' : ''})` : ''}. ${kept.length ? `The settings you gave the entry are still in it (${kept.join(', ')}). ` : ''}${fileApp(a.id)!.next}`,
    };
  } catch (e) {
    // Read-only, held by the app or a virus scanner (EPERM, EBUSY), or a folder in its place: the file stays as it was.
    for (const f of [temp, backup]) if (f) try { fs.rmSync(f, { force: true }); } catch { /* said below: the file was not changed */ }
    const why = (e instanceof Error ? e.message : String(e)).replace(/^[A-Z]+: /, '');
    return { ok: false, line: copy, removed: [], copy, said: `${config} was not changed: ${why}. If ${a.name} is open, close it and try again, or copy EDGEmat's entry and add it there yourself.` };
  }
}

/**
 * The lines that take away an assistant's own entries for the server, beside a plugin that carries it: never run by
 * EDGEmat, since some keep their own on purpose (a newer server than the plugin's, while developing it).
 */
export function removeLines(a: Assistant): string[] {
  if (a.id !== 'claude') return a.connected.user ? [`codex mcp remove ${SERVER}`] : [];
  return [...(a.connected.user ? [`claude mcp remove --scope user ${SERVER}`] : []), ...(a.connected.here ? [`claude mcp remove --scope local ${SERVER}`] : [])];
}

/**
 * Connects one assistant: takes away EDGEmat's earlier registrations (Claude Code's in this folder too), then adds it
 * for every session. Adds nothing when a plugin already carries the server, and refuses a server path with an
 * unexpanded %VARIABLE%, which the assistant could not run. The runner's environment may hold keys: the line answered
 * and what is said have them masked. `declined`: the keys the modder said not to include, taken out of an app's earlier
 * entry too; the rest of its environment stays.
 */
export async function connect(a: Assistant, shell: Run, runner: Runner, file: string, folder?: string, stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14), declined: string[] = []): Promise<Outcome> {
  const line = addLine(a.id, { ...runner, env: masked(runner.env) }, file);
  if (a.config) {
    if (/%[^%\s]+%/.test(file) || /%[^%\s]+%/.test(runner.command)) return { ok: false, line, removed: [], copy: line, said: `The server's path has an unexpanded variable in it (${file}), which ${a.name} could not run. Copy the entry and put the real path in.` };
    return writeEntry(a, runner, file, stamp, declined);
  }
  // The assistant's command by its full path when it is not on the PATH.
  const run: Run = (l, cwd) => shell(a.at ? l.replace(a.id, () => quote(a.at!)) : l, cwd);
  if (a.connected.plugin) {
    const extra = removeLines(a);
    if (!extra.length) return { ok: false, line, removed: [], said: `The EDGE plugin already connects EDGEmat to ${a.name} (${a.connected.plugin}). A registration of EDGEmat's own beside it would run every tool twice, so none was added.` };
    return {
      // One line each, joined by a line break: Windows PowerShell 5.1 refuses && (EDGEweb's run).
      ok: false, line, removed: [], copy: extra.join('\n'),
      said: `EDGEmat is connected to ${a.name} twice: by the EDGE plugin (${a.connected.plugin}) and by an entry of its own${a.connected.user ? '' : ' in this folder'}, so every tool runs twice. Nothing was changed. To keep only the plugin's, run ${extra.length > 1 ? 'these two lines' : 'this'}: ${extra.join(', then ')}${a.connected.here ? ' (the local one in this folder)' : ''}. Keep your own only if you mean to, such as a newer server than the plugin's.`,
    };
  }
  if (/%[^%\s]+%/.test(file) || /%[^%\s]+%/.test(runner.command)) return { ok: false, line, removed: [], said: `The server's path has an unexpanded variable in it (${file}), which ${a.name} could not run. Copy the command and put the real path in.` };
  if (!a.cli) return { ok: false, line, removed: [], said: `${a.name}'s ${a.id} command isn't on the PATH${a.id === 'claude' ? " (Claude Code's VS Code extension keeps its own)" : ''}. Copy the command and run it where ${a.name} works.` };
  const removed: string[] = [];
  if (a.id === 'claude') {
    if (a.connected.user && (await run(`claude mcp remove --scope user ${SERVER}`)).ok) removed.push('for every session');
    if (a.connected.here && folder && (await run(`claude mcp remove --scope local ${SERVER}`, folder)).ok) removed.push('in this folder');
  } else if (a.connected.user && (await run(`codex mcp remove ${SERVER}`)).ok) removed.push('for every session');
  const added = await run(addLine(a.id, runner, file));
  if (added.ok) return { ok: true, line, removed, said: `EDGEmat is connected to ${a.name}. Start a new ${a.name} session and ask it about a garment's materials.` };
  const out = Object.entries(runner.env).filter(([k, v]) => isKey(k) && v).reduce((t, [, v]) => t.replaceAll(v, '<key>'), added.out);
  const first = (out.split(/\r?\n/).find(Boolean) ?? 'no answer').replace(/[.!?]?$/, '.');
  return {
    ok: false, line, removed,
    said: `${a.name} didn't take the server: ${first}${removed.length ? ` EDGEmat's earlier registration (${removed.join(', ')}) was removed before, so ${a.name} has none now: copy the command and run it where ${a.name} works.` : ''}`,
  };
}
