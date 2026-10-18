import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEMORY_TOOLS, FOREGROUND_TOOLS } from '../src/memory/canonical-memory-tools.mjs';
import { readFile } from 'node:fs/promises';

const dependencyRoot = process.env.NIGHTG_MCP_DEPENDENCY_ROOT;
if (!dependencyRoot || !process.env.NIGHTG_MEMORY_CONFIG) throw Error('explicit runtime and dependency configuration required');
const require = createRequire(path.join(dependencyRoot, 'package.json'));
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const client = new Client({ name: 'memory-registration-only', version: '0.1.0' });
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entry = process.env.NIGHTG_MEMORY_ENTRY ?? path.join(repo, 'scripts/start-canonical-memory.mjs');
assert(path.isAbsolute(entry));
try {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], env: { ...process.env }, stderr: 'pipe' }));
  const result = await client.listTools();
  const config = JSON.parse(await readFile(process.env.NIGHTG_MEMORY_CONFIG, 'utf8'));
  const foreground = config.foreground.state === 'READY_EMPTY_ALLOWED';
  assert.deepEqual(result.tools.map(t => t.name), [...MEMORY_TOOLS, ...(foreground ? FOREGROUND_TOOLS : [])]);
  assert(result.tools.every(t => t.annotations.readOnlyHint === (t.name !== 'write_current_foreground_page')));
  console.log(JSON.stringify({ status: 'MCP_INITIALIZE_AND_LIST_TOOLS_PASS', runtime_entry: entry, tools: result.tools.map(t => ({ name: t.name, read_only: t.annotations.readOnlyHint })), tool_calls: 0, model_calls: 0, existing_nightg_client_reload_verified: false }));
} finally { await client.close(); }
