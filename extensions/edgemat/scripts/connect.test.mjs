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
