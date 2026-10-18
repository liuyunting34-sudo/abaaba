import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { registerCanonicalMemoryTools, MEMORY_TOOLS } from '../src/memory/canonical-memory-tools.mjs';

const dep = process.env.NIGHTG_MCP_DEPENDENCY_ROOT;
const z = dep ? createRequire(path.join(dep, 'package.json'))('zod').z : null;
function fixture() {
  const tools = new Map(), calls = [];
  const runtime = {
    archive: {
      search: async args => { calls.push(['search', args]); return { status: 'candidates', candidates: [{ locator_id: 'fixture.locator' }], has_more: false }; },
      read: async args => { calls.push(['read', args]); if (!args.locator_id && !args.range_token) throw Error('unselected'); return { status: 'bounded_history', text: 'SYNTHETIC_ARCHIVE' }; },
    },
    diary: {
      recall: async args => { calls.push(['diary_recall', args]); return { status: 'candidates', candidates: [{ diary_object_id: 'diary.fixture', source_range: { diary_object_id: 'diary.fixture', revision: 2, start_codepoint: 0, end_codepoint_exclusive: 3 } }] }; },
      read: async args => { calls.push(['diary_read', args]); return { status: 'explicit_diary_read', range: args.range, text: 'FAKE' }; },
    },
    store: { readCanonical: async () => ({ revision: 2 }) },
  };
  registerCanonicalMemoryTools({ registerTool: (name, definition, handler) => tools.set(name, { definition, handler }) }, z, runtime);
  const call = async (name, args) => { const t = tools.get(name); return t.handler(z.object(t.definition.inputSchema).strict().parse(args)); };
  return { tools, calls, call };
}
test('four read-only tools register without searching; Archive candidate lookup never opens R3', { skip: !z }, async () => {
  const x = fixture();
  assert.deepEqual([...x.tools.keys()], MEMORY_TOOLS); assert.equal(x.calls.length, 0);
  for (const t of x.tools.values()) assert.equal(t.definition.annotations.readOnlyHint, true);
  await assert.rejects(() => x.call('search_archive_history', { query: 'FAKE' }));
  await x.call('search_archive_history', { request_ref: 'explicit-fixture', query: 'FAKE', cursor: 'selected-page' });
  assert.deepEqual(x.calls.map(c => c[0]), ['search']);
  assert.equal(x.calls[0][1].cursor, 'selected-page');
  await x.call('read_archive_history_segment', { request_ref: 'explicit-fixture', locator_id: 'fixture.locator' });
  assert.deepEqual(x.calls.map(c => c[0]), ['search', 'read']);
});
test('Diary constraints and revision-bearing ranges pass unchanged to existing M4 routes', { skip: !z }, async () => {
  const x = fixture();
  const query_constraints = { source_type: 'public_diary', date: '2026-10-01', focus: { kind: 'diary_overall' } };
  const result = await x.call('recall_public_diary', { request_ref: 'explicit-fixture', query: 'FAKE', query_constraints });
  assert.deepEqual(x.calls[0][1].query_constraints, query_constraints);
  assert.equal(x.calls[0][1].trigger.kind, 'nightg_history_request');
  assert.deepEqual(x.calls.map(c => c[0]), ['diary_recall']);
  const selected = result.structuredContent.candidates[0];
  assert(selected.parent_locator_id);
  const read = await x.call('read_public_diary', { request_ref: 'explicit-fixture', parent_locator_id: selected.parent_locator_id, range: selected.source_range });
  assert.deepEqual(read.structuredContent.range, selected.source_range);
});
test('failed selected read stays explicit and does not invoke another source', { skip: !z }, async () => {
  const x = fixture();
  const result = await x.call('read_archive_history_segment', { request_ref: 'explicit-fixture' });
  assert.equal(result.isError, true); assert.equal(result.structuredContent.error_code, 'MEMORY_REQUEST_FAILED');
  assert.deepEqual(x.calls.map(c => c[0]), ['read']);
});
