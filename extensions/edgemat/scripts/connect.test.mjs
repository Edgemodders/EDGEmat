// Connect an Assistant (src/connect.ts): which assistants are found, how each reaches EDGEmat now, and what connecting
// runs. A scratch home folder and stand-in commands: never the owner's real settings or the real claude and codex.
// After EDGEfx's test/connect.test.ts. Run `npm run test:unit`. No game and no REDbridge needed.
import assert from 'node:assert/strict';
import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const built = esbuild.buildSync({ entryPoints: [path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'connect.ts')], bundle: true, platform: 'node', format: 'cjs', write: false });
const m = { exports: {} };
new Function('require', 'module', 'exports', built.outputFiles[0].text)(createRequire(import.meta.url), m, m.exports);
const { addLine, connect, findAssistants, masked, pluginWith, stateOf } = m.exports;

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'edgemat-connect-'));
const write = (file, body) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body)); };
/** Stand-in commands: the ones named answer, every line is noted. */
const commands = (answer, fail = []) => {
  const ran = [];
  const run = async (line, cwd) => {
    ran.push({ line, cwd });
    return { ok: answer.some((c) => line.startsWith(`${c} `)) && !fail.some((f) => f.test(line)), out: fail.some((f) => f.test(line)) ? 'refused\nmore' : 'ok' };
  };
  return { run, ran };
};
const NODE = { command: 'node', env: {} };
const FILE = 'C:\\Users\\x\\AppData\\Local\\EDGEmat\\server\\edgemat-mcp.cjs';

test('nothing found on a clean PC; each assistant by its command or by its settings folder', async () => {
  const home = scratch();
  try {
    assert.deepEqual(await findAssistants(home, commands([]).run), []);
    fs.mkdirSync(path.join(home, '.codex'));
    const one = await findAssistants(home, commands([]).run);
    assert.deepEqual(one.map((a) => [a.id, a.cli]), [['codex', false]]);
    assert.match(stateOf(one[0]), /codex command is not on the PATH/);
    const both = await findAssistants(home, commands(['claude', 'codex']).run);
    assert.deepEqual(both.map((a) => [a.id, a.cli]), [['claude', true], ['codex', true]]);
    // Not on the PATH but where its installer puts it (EDGEweb's run of 2026-11-24): found, and run by its path.
    const exe = path.join(home, '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
    write(exe, '');
    const [claude] = await findAssistants(home, commands([]).run);
    assert.deepEqual([claude.id, claude.cli, claude.at], ['claude', true, exe]);
    assert.equal(stateOf(claude), '');
    const c = commands(['claude', `"${exe}"`]);
    assert.ok((await connect(claude, c.run, NODE, FILE)).ok);
    assert.deepEqual(c.ran.map((r) => r.line), [`"${exe}" mcp add --scope user edgemat -- "node" "${FILE}"`]);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('how each reaches EDGEmat: for every session, in this folder only, or through a plugin', async () => {
  const home = scratch();
  try {
    write(path.join(home, '.claude.json'), { mcpServers: { edgemat: {} }, projects: { 'E:/Mods/Proj': { mcpServers: { edgemat: {} } } } });
    write(path.join(home, '.codex', 'config.toml'), '[mcp_servers.pencil]\ncommand = "x"\n\n[mcp_servers.edgemat]\ncommand = "node"\n');
    const [claude, codex] = await findAssistants(home, commands(['claude', 'codex']).run, 'e:\\mods\\proj\\');
    assert.deepEqual(claude.connected, { user: true, here: true, plugin: undefined });
    assert.equal(stateOf(claude), 'connected');
    assert.deepEqual(codex.connected, { user: true, here: false });

    // A plugin counts only when it is installed, enabled, and carries a server of this name.
    const dir = path.join(home, '.claude', 'plugins', 'cache', 'edgemodders', 'edge', '0.3.0');
    write(path.join(home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'edge@edgemodders': [{ scope: 'user', installPath: dir }] } });
    write(path.join(dir, '.claude-plugin', 'plugin.json'), { name: 'edge', mcpServers: { rednode: {}, redcode: {} } });
    write(path.join(home, '.claude', 'settings.json'), { enabledPlugins: { 'edge@edgemodders': true } });
    assert.equal(pluginWith(home, 'edgemat'), undefined, 'installed and enabled, but without edgemat');
    write(path.join(dir, '.claude-plugin', 'plugin.json'), { name: 'edge', mcpServers: { rednode: {}, edgemat: {} } });
    assert.equal(pluginWith(home, 'edgemat'), 'plugin:edge:edgemat');
    write(path.join(home, '.claude', 'settings.json'), { enabledPlugins: { 'edge@edgemodders': false } });
    assert.equal(pluginWith(home, 'edgemat'), undefined, 'not enabled');
    write(path.join(home, '.claude', 'settings.json'), { enabledPlugins: { 'edge@edgemodders': true } });
    write(path.join(dir, '.claude-plugin', 'plugin.json'), { name: 'edge', mcpServers: './.mcp.json' });
    write(path.join(dir, '.mcp.json'), { mcpServers: { edgemat: {} } });
    assert.equal(pluginWith(home, 'edgemat'), 'plugin:edge:edgemat', 'servers in a file the manifest names');
    const [withPlugin] = await findAssistants(home, commands(['claude']).run);
    assert.match(stateOf(withPlugin), /connected twice: by the EDGE plugin \(plugin:edge:edgemat\) and by an entry of its own/, 'its own entry is in .claude.json too');
    write(path.join(home, '.claude.json'), {});
    const [pluginOnly] = await findAssistants(home, commands(['claude']).run);
    assert.equal(stateOf(pluginOnly), 'connected by the EDGE plugin (plugin:edge:edgemat)');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test("connecting runs each assistant's own command, after taking the earlier registrations away", async () => {
  assert.equal(addLine('claude', { command: 'C:\\Code\\Code.exe', env: { ELECTRON_RUN_AS_NODE: '1' } }, FILE), `claude mcp add --scope user edgemat -e ELECTRON_RUN_AS_NODE=1 -- "C:\\Code\\Code.exe" "${FILE}"`);
  assert.equal(addLine('codex', NODE, FILE), `codex mcp add edgemat -- "node" "${FILE}"`);

  const claude = { id: 'claude', name: 'Claude Code', cli: true, connected: { user: true, here: true } };
  const c = commands(['claude']);
  const done = await connect(claude, c.run, NODE, FILE, 'E:\\Mods\\Proj');
  assert.ok(done.ok);
  assert.deepEqual(c.ran, [
    { line: 'claude mcp remove --scope user edgemat', cwd: undefined },
    { line: 'claude mcp remove --scope local edgemat', cwd: 'E:\\Mods\\Proj' },
    { line: `claude mcp add --scope user edgemat -- "node" "${FILE}"`, cwd: undefined },
  ]);
  assert.deepEqual(done.removed, ['for every session', 'in this folder']);

  const codex = { id: 'codex', name: 'Codex', cli: true, connected: { user: false, here: false } };
  const x = commands(['codex']);
  assert.ok((await connect(codex, x.run, NODE, FILE)).ok);
  assert.deepEqual(x.ran.map((r) => r.line), [`codex mcp add edgemat -- "node" "${FILE}"`], 'nothing to remove first');
});

test('connecting refuses, and says why: a plugin has it, a %VARIABLE% path, no command, or the add failed after a remove', async () => {
  const c = commands(['claude']);
  const plugin = await connect({ id: 'claude', name: 'Claude Code', cli: true, connected: { user: false, here: false, plugin: 'plugin:edge:edgemat' } }, c.run, NODE, FILE);
  assert.ok(!plugin.ok && /already connects EDGEmat to Claude Code \(plugin:edge:edgemat\)/.test(plugin.said) && /run every tool twice/.test(plugin.said));
  // Connected twice, by the plugin and by an entry of its own: said, and the remove line only offered to copy.
  const twice = { id: 'claude', name: 'Claude Code', cli: true, connected: { user: true, here: false, plugin: 'plugin:edge:edgemat' } };
  assert.match(stateOf(twice), /^connected twice: by the EDGE plugin \(plugin:edge:edgemat\) and by an entry of its own$/);
  const both = await connect(twice, c.run, NODE, FILE);
  assert.ok(!both.ok && /runs twice/.test(both.said) && /Nothing was changed/.test(both.said));
  assert.equal(both.copy, 'claude mcp remove --scope user edgemat');
  const hereToo = { ...twice, connected: { user: false, here: true, plugin: 'plugin:edge:edgemat' } };
  assert.match(stateOf(hereToo), /and by an entry of its own in this folder$/);
  const local = await connect(hereToo, c.run, NODE, FILE, 'E:\\Mods\\Proj');
  assert.equal(local.copy, 'claude mcp remove --scope local edgemat');
  assert.match(local.said, /\(the local one in this folder\)/);
  const bothScopes = await connect({ ...twice, connected: { user: true, here: true, plugin: 'plugin:edge:edgemat' } }, c.run, NODE, FILE, 'E:\\Mods\\Proj');
  assert.equal(bothScopes.copy, 'claude mcp remove --scope user edgemat\nclaude mcp remove --scope local edgemat', 'two lines, no &&: PowerShell 5.1 refuses it');
  const percent = await connect({ id: 'codex', name: 'Codex', cli: true, connected: { user: false, here: false } }, c.run, NODE, '%LOCALAPPDATA%\\EDGEmat\\server\\edgemat-mcp.cjs');
  assert.ok(!percent.ok && /unexpanded variable/.test(percent.said));
  const none = await connect({ id: 'claude', name: 'Claude Code', cli: false, connected: { user: false, here: false } }, c.run, NODE, FILE);
  assert.ok(!none.ok && /isn't on the PATH \(Claude Code's VS Code extension keeps its own\)/.test(none.said));
  assert.deepEqual(c.ran, [], 'nothing was run for any of these');

  const f = commands(['codex'], [/^codex mcp add/]);
  const failed = await connect({ id: 'codex', name: 'Codex', cli: true, connected: { user: true, here: false } }, f.run, NODE, FILE);
  assert.ok(!failed.ok);
  assert.match(failed.said, /Codex didn't take the server: refused\. EDGEmat's earlier registration \(for every session\) was removed before, so Codex has none now/);
});

test('a key goes to the assistant, and never into a line that is copied, shown or logged', async () => {
  const env = { ELECTRON_RUN_AS_NODE: '1', OPENAI_API_KEY: 'sk-test-0123' };
  assert.deepEqual(masked(env), { ELECTRON_RUN_AS_NODE: '1', OPENAI_API_KEY: '<key>' });
  const who = { id: 'codex', name: 'Codex', cli: true, connected: { user: false, here: false } };
  const good = commands(['codex']);
  const done = await connect(who, good.run, { command: 'node', env }, FILE);
  assert.ok(done.ok && good.ran[0].line.includes('--env OPENAI_API_KEY=sk-test-0123'));
  assert.ok(!JSON.stringify(done).includes('sk-test-0123') && done.line.includes('OPENAI_API_KEY=<key>'));
  // A failed add whose answer repeats the key.
  const bad = await connect(who, async () => ({ ok: false, out: 'bad entry OPENAI_API_KEY=sk-test-0123' }), { command: 'node', env }, FILE);
  assert.ok(!bad.ok && !JSON.stringify(bad).includes('sk-test-0123') && /bad entry/.test(bad.said));
});

const at = (home, ...p) => path.join(home, ...p);
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

test('the apps are found by their settings folder, and connected by an entry written into their own file', async () => {
  const home = scratch();
  try {
    const desktopFile = at(home, 'AppData', 'Roaming', 'Claude', 'claude_desktop_config.json');
    write(desktopFile, { mcpServers: {}, preferences: { x: 1 } });
    write(at(home, '.gemini', 'settings.json'), { mcpServers: { pencil: { command: 'p' } }, theme: 'dark' });
    fs.mkdirSync(at(home, '.cursor'));
    write(at(home, '.codeium', 'windsurf', 'mcp_config.json'), { mcpServers: { edgemat: { command: 'old', args: ['old.cjs'] } } });
    write(at(home, '.config', 'opencode', 'opencode.json'), { $schema: 'x', mcp: { pencil: { type: 'local' } } });
    const c = commands([]);
    const found = await findAssistants(home, c.run);
    c.ran.length = 0;
    assert.deepEqual(found.map((a) => [a.id, stateOf(a)]), [['desktop', ''], ['gemini', ''], ['cursor', ''], ['windsurf', 'connected'], ['opencode', '']]);
    const by = (id) => found.find((a) => a.id === id);

    const desktop = await connect(by('desktop'), c.run, NODE, FILE, undefined, 's1');
    assert.ok(desktop.ok && /Quit Claude Desktop/.test(desktop.said) && desktop.said.includes('claude_desktop_config.json.s1.edgemat-backup'));
    assert.deepEqual(readJson(desktopFile), { mcpServers: { edgemat: { command: 'node', args: [FILE] } }, preferences: { x: 1 } });
    assert.deepEqual(readJson(`${desktopFile}.s1.edgemat-backup`), { mcpServers: {}, preferences: { x: 1 } }, 'the file as it was, kept');

    await connect(by('gemini'), c.run, { command: 'Code.exe', env: { ELECTRON_RUN_AS_NODE: '1' } }, FILE, undefined, 's');
    assert.deepEqual(readJson(at(home, '.gemini', 'settings.json')), { mcpServers: { pencil: { command: 'p' }, edgemat: { command: 'Code.exe', args: [FILE], env: { ELECTRON_RUN_AS_NODE: '1' } } }, theme: 'dark' });

    const cursor = await connect(by('cursor'), c.run, NODE, FILE, undefined, 's');
    assert.ok(cursor.ok && !/kept beside it/.test(cursor.said), 'a new file: nothing to keep');
    assert.deepEqual(readJson(at(home, '.cursor', 'mcp.json')), { mcpServers: { edgemat: { command: 'node', args: [FILE] } } });

    assert.deepEqual((await connect(by('windsurf'), c.run, NODE, FILE, undefined, 's')).removed, ['its earlier entry, replaced']);

    await connect(by('opencode'), c.run, { command: 'node', env: { OPENAI_API_KEY: 'sk-test' } }, FILE, undefined, 's');
    assert.deepEqual(readJson(at(home, '.config', 'opencode', 'opencode.json')), { $schema: 'x', mcp: { pencil: { type: 'local' }, edgemat: { type: 'local', command: ['node', FILE], enabled: true, environment: { OPENAI_API_KEY: 'sk-test' } } } });
    assert.deepEqual(c.ran, [], 'no command was run for any app');
    assert.ok((await findAssistants(home, commands([]).run)).every((a) => stateOf(a) === 'connected'));
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a key goes into the file it was given for, never into what is said or copied; a backup that holds one is named', async () => {
  const home = scratch();
  try {
    fs.mkdirSync(at(home, '.cursor'));
    const file = at(home, '.cursor', 'mcp.json');
    const [cursor] = await findAssistants(home, commands([]).run);
    const env = { OPENAI_API_KEY: 'sk-test-0123' };
    const first = await connect(cursor, commands([]).run, { command: 'node', env }, FILE, undefined, 'a');
    assert.equal(readJson(file).mcpServers.edgemat.env.OPENAI_API_KEY, 'sk-test-0123');
    assert.ok(first.ok && !JSON.stringify(first).includes('sk-test-0123') && /"OPENAI_API_KEY": "<key>"/.test(first.line));
    // Connected again: what the modder has in the entry stays, but the runner's own setting goes with the runner.
    write(file, { mcpServers: { edgemat: { command: 'Code.exe', args: ['old'], env: { ELECTRON_RUN_AS_NODE: '1', ...env, MINE: 'x' } } } });
    const second = await connect(cursor, commands([]).run, NODE, FILE, undefined, 'b');
    assert.deepEqual(readJson(file).mcpServers.edgemat, { command: 'node', args: [FILE], env: { ...env, MINE: 'x' } });
    assert.match(second.said, /mcp\.json\.b\.edgemat-backup, with the key the earlier entry had\)\. The settings you gave the entry are still in it \(OPENAI_API_KEY, MINE\)/);
    assert.ok(!JSON.stringify(second).includes('sk-test-0123') && /"OPENAI_API_KEY": "<key>"/.test(second.line));
    // A new key wins over the earlier one; a key the modder says no to is taken out, the rest stays.
    await connect(cursor, commands([]).run, { command: 'node', env: { OPENAI_API_KEY: 'sk-new' } }, FILE, undefined, 'c');
    assert.deepEqual(readJson(file).mcpServers.edgemat.env, { OPENAI_API_KEY: 'sk-new', MINE: 'x' });
    await connect(cursor, commands([]).run, NODE, FILE, undefined, 'd', ['OPENAI_API_KEY']);
    assert.deepEqual(readJson(file).mcpServers.edgemat.env, { MINE: 'x' });
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a settings file that is not plain JSON, or has an unknown shape, is left as it is, with the entry to copy', async () => {
  const home = scratch();
  try {
    const file = at(home, '.config', 'opencode', 'opencode.jsonc'), body = '{\n  // mine\n  "mcp": {}\n}\n';
    write(file, body);
    const [open] = await findAssistants(home, commands([]).run);
    assert.equal(open.config, file, 'opencode.jsonc when there is no opencode.json');
    const secret = { command: 'node', env: { OPENAI_API_KEY: 'sk-test-0123' } };
    const r = await connect(open, commands([]).run, secret, FILE, undefined, 's');
    assert.ok(!r.ok && /not plain JSON/.test(r.said) && /"mcp"/.test(r.copy) && r.copy.includes('<key>') && !JSON.stringify(r).includes('sk-test-0123'));
    const percent = await connect(open, commands([]).run, NODE, '%LOCALAPPDATA%\\x.cjs', undefined, 's');
    assert.ok(!percent.ok && /unexpanded variable/.test(percent.said));
    for (const odd of ['{"mcp":[]}', '{"mcp":null}', '[]', '"x"', 'null']) {
      write(file, odd);
      assert.ok(!(await connect(open, commands([]).run, NODE, FILE, undefined, 's')).ok, odd);
      assert.equal(fs.readFileSync(file, 'utf8'), odd);
    }
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ['opencode.jsonc'], 'no backup, no temporary file');
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('a settings file that cannot be written is left as it was, with no backup or temporary file left', { skip: process.platform !== 'win32' }, async () => {
  const home = scratch(), file = at(home, '.cursor', 'mcp.json');
  try {
    write(file, { mcpServers: { pencil: {} } });
    fs.chmodSync(file, 0o444); // read-only: the rename over it fails (EPERM on Windows)
    const [cursor] = await findAssistants(home, commands([]).run);
    const r = await connect(cursor, commands([]).run, NODE, FILE, undefined, 's');
    assert.ok(!r.ok && /was not changed/.test(r.said) && /"mcpServers"/.test(r.copy), r.said);
    assert.deepEqual(readJson(file), { mcpServers: { pencil: {} } });
    assert.deepEqual(fs.readdirSync(path.dirname(file)), ['mcp.json']);
    fs.mkdirSync(at(home, '.gemini', 'settings.json'), { recursive: true }); // a folder in the file's place
    const gemini = (await findAssistants(home, commands([]).run)).find((a) => a.id === 'gemini');
    const r2 = await connect(gemini, commands([]).run, NODE, FILE, undefined, 's');
    assert.ok(!r2.ok && /was not changed/.test(r2.said), r2.said);
  } finally { try { fs.chmodSync(file, 0o644); } catch { /* gone */ } fs.rmSync(home, { recursive: true, force: true }); }
});
