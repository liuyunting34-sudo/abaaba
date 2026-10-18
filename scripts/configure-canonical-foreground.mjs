import assert from 'node:assert/strict';
import { readFile, writeFile, copyFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { integrityHash } from '../src/memory/contracts.mjs';
import { FOREGROUND_STATE_RELATIVE } from '../src/memory/canonical-foreground.mjs';
import { MEMORY_TOOLS, FOREGROUND_TOOLS } from '../src/memory/canonical-memory-tools.mjs';

const project = path.resolve(process.argv[2] ?? '');
assert.equal(project, path.resolve('C:/Users/86130/Documents/黑风寨-大熊猫饲养计划'), 'explicit NightG project required');
const root = path.join(project, '记忆系统'), deployed = path.join(root, '程序');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtimeFile = path.join(root, 'runtime.json'), configFile = path.join(project, '.codex/config.toml'), hooksFile = path.join(project, '.codex/hooks.json');
const beforeRuntime = await readFile(runtimeFile, 'utf8'), beforeConfig = await readFile(configFile, 'utf8'), beforeHooks = await readFile(hooksFile, 'utf8');
const runtime = JSON.parse(beforeRuntime), hooks = JSON.parse(beforeHooks);
const { integrity, ...body } = runtime;
assert.equal(integrityHash(body), integrity);
assert.equal(runtime.foreground.state, 'NOT_INSTANTIATED', 'do not overwrite an existing foreground deployment');
assert.equal(path.resolve(runtime.project_root), project);
assert.equal(path.resolve(runtime.memory_root), root);
assert(!hooks.hooks.SessionStart, 'existing SessionStart requires explicit merge');
await assert.rejects(access(path.join(root, FOREGROUND_STATE_RELATIVE)), { code: 'ENOENT' });
const oldTools = `enabled_tools = [${MEMORY_TOOLS.map(v => JSON.stringify(v)).join(', ')}]`;
const newTools = `enabled_tools = [${[...MEMORY_TOOLS, ...FOREGROUND_TOOLS].map(v => JSON.stringify(v)).join(', ')}]`;
assert.equal(beforeConfig.split(oldTools).length, 2, 'expected exact four-tool whitelist once');
const config = beforeConfig.replace(oldTools, newTools);
const entry = path.join(deployed, 'scripts/canonical-foreground-hook.mjs');
const command = [process.execPath, entry, runtimeFile].map(value => JSON.stringify(value.replaceAll('\\', '/'))).join(' ');
hooks.hooks.SessionStart = [{ matcher: '^(startup|clear|fork|compact)$', hooks: [{ type: 'command', command, commandWindows: `& ${command}`, timeout: 10, statusMessage: 'Loading the current foreground page', additionalContextLimit: 0 }] }];
// Do not edit hook trust state. Codex must ask the user to review the new hash.
const foreground = { ...runtime.foreground, state: 'READY_EMPTY_ALLOWED', state_relative: FOREGROUND_STATE_RELATIVE, hooks_installed: true, hook_event: 'SessionStart', hook_sources: ['startup', 'clear', 'fork', 'compact'], hook_entry: entry, hook_trust: 'USER_REVIEW_PENDING' };
const next = { ...body, foreground, connection_scope: 'PROJECT_MEMORY_WITH_NIGHTG_FOREGROUND' };
next.integrity = integrityHash(next);
const backup = path.join(project, '.codex/backups/m8-foreground-20261018');
await mkdir(backup, { recursive: false });
for (const [name, source] of [['runtime.json', beforeRuntime], ['config.toml', beforeConfig], ['hooks.json', beforeHooks]]) await writeFile(path.join(backup, name), source, { flag: 'wx' });
const modules = ['scripts/start-canonical-memory.mjs', 'scripts/canonical-foreground-hook.mjs', 'src/memory/canonical-memory-candidate.mjs', 'src/memory/canonical-memory-tools.mjs', 'src/memory/canonical-foreground.mjs'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const agents = path.join(project, 'AGENTS.md'), agentsHash = sha(await readFile(agents));
for (const relative of modules) {
  await mkdir(path.dirname(path.join(deployed, relative)), { recursive: true });
  await copyFile(path.join(repo, relative), path.join(deployed, relative));
}
// Recheck all three inputs before changing their configuration.
assert.equal(await readFile(runtimeFile, 'utf8'), beforeRuntime);
assert.equal(await readFile(configFile, 'utf8'), beforeConfig);
assert.equal(await readFile(hooksFile, 'utf8'), beforeHooks);
await writeFile(runtimeFile, JSON.stringify(next, null, 2) + '\n');
await writeFile(configFile, config);
await writeFile(hooksFile, JSON.stringify(hooks, null, 2) + '\n');
assert.equal(sha(await readFile(agents)), agentsHash);
const receipt = { schema: 'canonical-foreground-connection-v1', configured_at: new Date().toISOString(), project, state_file: path.join(root, FOREGROUND_STATE_RELATIVE), history_location: 'history array in the same atomic lifecycle record; never automatically injected', state_created: false, tools: [...MEMORY_TOOLS, ...FOREGROUND_TOOLS], hook_event: 'SessionStart', hook_sources: foreground.hook_sources, hook_entry: entry, hook_trust: 'USER_REVIEW_PENDING', client_restart_required: true, modules: await Promise.all(modules.map(async relative => ({ relative, hash: sha(await readFile(path.join(deployed, relative))) }))), backup, agents_unchanged_hash: agentsHash, real_body_tool_calls: 0, model_calls: 0, archive_and_diary_config_unchanged: integrityHash(next.archive) === integrityHash(runtime.archive) && integrityHash(next.diary) === integrityHash(runtime.diary) };
receipt.integrity = integrityHash(receipt);
await writeFile(path.join(root, 'foreground-connection-receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(receipt, null, 2));
