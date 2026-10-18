import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { integrityHash } from '../src/memory/contracts.mjs';
import { CanonicalForeground, FOREGROUND_STATE_RELATIVE, openCanonicalForeground } from '../src/memory/canonical-foreground.mjs';
import { registerCanonicalForegroundTools, diaryFocusSchema, FOREGROUND_TOOLS } from '../src/memory/canonical-memory-tools.mjs';
import { foregroundHookOutput } from '../scripts/canonical-foreground-hook.mjs';

const dep = process.env.NIGHTG_MCP_DEPENDENCY_ROOT;
const z = dep ? createRequire(path.join(dep, 'package.json'))('zod').z : null;
async function fixture(t) {
  const project = await mkdtemp(path.join(os.tmpdir(), 'm8-foreground-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  const root = path.join(project, 'memory'), configFile = path.join(root, 'runtime.json');
  await mkdir(path.dirname(path.join(root, FOREGROUND_STATE_RELATIVE)), { recursive: true });
  await mkdir(path.join(project, '.codex'));
  await writeFile(path.join(project, '.codex/config.toml'), '[memories]\nuse_memories=false\ngenerate_memories=false\n');
  const body = { schema: 'canonical-memory-runtime-v1', active: true, test_only: false, project_root: project, memory_root: root, foreground: { state: 'READY_EMPTY_ALLOWED', state_relative: FOREGROUND_STATE_RELATIVE } };
  await writeFile(configFile, JSON.stringify({ ...body, integrity: integrityHash(body) }));
  const foreground = await openCanonicalForeground(configFile, { cwd: project });
  return { project, root, configFile, foreground, write: foreground.bindWriter('nightg') };
}
const authored = (action, content) => ({ action, ...(content === undefined ? {} : { content }), input_mode: 'authored_text' });

test('empty current is read-only and creates no page, state, placeholder or hook output', async t => {
  const x = await fixture(t);
  assert.deepEqual(await x.foreground.view(), { current: null });
  assert.equal((await x.foreground.hook('new-thread')).inject, false);
  assert.equal(await foregroundHookOutput({ hook_event_name: 'SessionStart', source: 'compact', cwd: x.project }, x.configFile), null);
  await assert.rejects(access(path.join(x.root, FOREGROUND_STATE_RELATIVE)), { code: 'ENOENT' });
});

test('create/replace/archive/delete reuse the accepted current/history lifecycle and reopen', async t => {
  const x = await fixture(t);
  await x.write(authored('create', 'SYNTHETIC_FIRST'));
  await assert.rejects(x.write(authored('create', 'DUPLICATE')));
  await x.write(authored('replace', 'SYNTHETIC_SECOND'));
  assert.equal((await x.foreground.state()).history[0].content, 'SYNTHETIC_FIRST');
  const reopened = new CanonicalForeground(x.foreground.stateFile);
  assert.equal((await reopened.view()).current.content, 'SYNTHETIC_SECOND');
  await x.write(authored('archive'));
  assert.equal((await x.foreground.view()).current, null);
  assert.equal((await x.foreground.hook('post-compaction')).inject, false);
  await x.write(authored('create', 'SYNTHETIC_THIRD'));
  await x.write(authored('delete'));
  const state = await x.foreground.state();
  assert.equal(state.current, null);
  assert.deepEqual(state.history.map(v => v.history_state), ['superseded', 'archived', 'deleted_current']);
  assert.deepEqual(Object.keys(await x.foreground.view()), ['current']);
});

test('only the bound NightG writer accepts already-authored text, and the soft limit preserves it', async t => {
  const x = await fixture(t);
  assert.throws(() => x.foreground.bindWriter('qingling'));
  assert.throws(() => x.foreground.bindWriter('background-summarizer'));
  for (const extra of ['actor', 'chat_text', 'chat_summary', 'derive_from_chat', 'prompt', 'transcript']) await assert.rejects(x.write({ ...authored('create', 'SYNTHETIC'), [extra]: 'not-authority' }));
  await assert.rejects(x.write({ ...authored('create', 'SYNTHETIC'), input_mode: 'chat_summary' }));
  const content = '合'.repeat(901);
  const result = await x.write(authored('create', content));
  assert(result.warning);
  assert.equal((await x.foreground.view()).current.content, content);
});

test('separate MCP instances cannot silently overwrite each other current/history', async t => {
  const x = await fixture(t);
  await x.write(authored('create', 'SYNTHETIC_BASE'));
  const other = new CanonicalForeground(x.foreground.stateFile).bindWriter('nightg');
  const results = await Promise.allSettled([x.write(authored('replace', 'SYNTHETIC_A')), other(authored('replace', 'SYNTHETIC_B'))]);
  const success = results.filter(result => result.status === 'fulfilled').length;
  assert(success >= 1);
  const state = await x.foreground.state();
  assert.equal(state.history.length, success);
  assert.equal(state.history[0].content, 'SYNTHETIC_BASE');
});

test('native SessionStart triggers expose only current; ordinary rounds and resume do not inject', async t => {
  const x = await fixture(t);
  await x.write(authored('create', 'SYNTHETIC_HISTORY_NOT_INJECTED'));
  await x.write(authored('replace', 'SYNTHETIC_CURRENT'));
  for (const source of ['startup', 'clear', 'fork', 'compact']) {
    const result = await foregroundHookOutput({ hook_event_name: 'SessionStart', source, cwd: x.project }, x.configFile);
    assert.equal(result.hookSpecificOutput.hookEventName, 'SessionStart');
    assert(result.hookSpecificOutput.additionalContext.includes('SYNTHETIC_CURRENT'));
    assert(!result.hookSpecificOutput.additionalContext.includes('SYNTHETIC_HISTORY_NOT_INJECTED'));
    assert(result.hookSpecificOutput.additionalContext.includes('当前对话中的新明确表达优先'));
  }
  assert.equal(await foregroundHookOutput({ hook_event_name: 'UserPromptSubmit', cwd: x.project }, x.configFile), null);
  assert.equal(await foregroundHookOutput({ hook_event_name: 'SessionStart', source: 'resume', cwd: x.project }, x.configFile), null);
  assert.equal((await x.foreground.hook('ordinary-round')).inject, false);
  assert.equal((await x.foreground.hook('explicit-view')).inject, true);
  await assert.rejects(openCanonicalForeground(x.configFile, { cwd: os.tmpdir() }));
});

test('foreground tools bind identity outside arguments and expose correct read/write annotations', { skip: !z }, async t => {
  const x = await fixture(t), tools = new Map();
  registerCanonicalForegroundTools({ registerTool: (name, definition, handler) => tools.set(name, { definition, handler }) }, z, x.foreground, 'nightg');
  assert.deepEqual([...tools.keys()], FOREGROUND_TOOLS);
  const write = tools.get(FOREGROUND_TOOLS[0]), read = tools.get(FOREGROUND_TOOLS[1]);
  assert.equal(write.definition.annotations.readOnlyHint, false);
  assert.equal(read.definition.annotations.readOnlyHint, true);
  assert(!('actor' in write.definition.inputSchema.shape));
  const input = write.definition.inputSchema;
  assert.throws(() => input.parse({ ...authored('create', 'SYNTHETIC'), actor: 'nightg' }));
  const { McpServer } = createRequire(path.join(dep, 'package.json'))('@modelcontextprotocol/sdk/server/mcp.js');
  const server = new McpServer({ name: 'synthetic-validation-only', version: '1' });
  await assert.rejects(server.validateToolInput({ inputSchema: input }, { ...authored('create', 'SYNTHETIC'), derive_from_chat: true }, FOREGROUND_TOOLS[0]));
  assert.equal((await write.handler(input.parse(authored('create', 'SYNTHETIC_TOOL')))).structuredContent.current.content, 'SYNTHETIC_TOOL');
  assert.equal((await read.handler({})).structuredContent.current.content, 'SYNTHETIC_TOOL');
});

test('diary focus discriminated schema requires anchors exactly where existing M4 requires them', { skip: !z }, () => {
  const schema = diaryFocusSchema(z);
  assert.deepEqual(schema.parse({ kind: 'diary_overall' }), { kind: 'diary_overall' });
  for (const kind of ['explicit_anchors', 'self_contained']) {
    assert.throws(() => schema.parse({ kind }));
    assert.throws(() => schema.parse({ kind, anchors: [] }));
    assert.throws(() => schema.parse({ kind, anchors: [' '] }));
    assert.deepEqual(schema.parse({ kind, anchors: ['SYNTHETIC'] }), { kind, anchors: ['SYNTHETIC'] });
  }
});

test('Windows native hook entry launches with the required PowerShell call operator', { skip: process.platform !== 'win32' }, async t => {
  const x = await fixture(t);
  // No model or real transcript: send an empty synthetic startup event through
  // exactly the commandWindows call shape used by the project hook.
  const script = path.resolve('scripts/canonical-foreground-hook.mjs');
  const quote = value => `'${value.replaceAll("'", "''")}'`;
  const event = JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: x.project });
  const command = `${quote(event)} | & ${quote(process.execPath)} ${quote(script)} ${quote(x.configFile)}`;
  const result = await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], { windowsHide: true });
  assert.equal(result.stdout.trim(), '');
  assert.equal(result.stderr.trim(), '');
});
