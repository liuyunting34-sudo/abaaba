import { readFile, writeFile, access, lstat, realpath } from 'node:fs/promises';
import { createHash, randomInt } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import assert from 'node:assert/strict';
import { requireExternalProject } from '../src/full-stack-m7/external-project.mjs';
import { readRetagJson, validateRetagAnswer } from '../src/memory/archive-navigation-retag.mjs';
import { StagedLocatorStore, stageReplacement, activateLocators, createPending } from '../src/memory/archive-navigation-retag-apply.mjs';
import { openM7ArchiveLiveRecall } from '../src/memory/m7-live-recall.mjs';
import { normalizeVisibleMainlineRecord } from '../src/memory/contracts.mjs';

const option = name => { const value = process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  assert(value && path.isAbsolute(value), `--${name} requires an absolute path`); return path.resolve(value); };
const root = requireExternalProject(option('project-root')), materials = option('materials-root');
const workspace = path.join(root, 'workspace'), memory = path.join(workspace, 'data/memory');
const reportFile = path.join(materials, 'formal-writeback-evidence.json');
await access(reportFile).then(() => { throw Error('Writeback already recorded: STOP, do not repeat'); }, e => { if (e.code !== 'ENOENT') throw e; });
const stateFile = path.join(root, 'runtime/state.json'), stateBefore = await readFile(stateFile);
const state = JSON.parse(stateBefore);
assert.equal(state.currentThreadId, '01a11712-1f71-7b11-a649-75e83577252a');
assert.equal(state.activeTurnId, null); assert.equal(state.transition, null);
// Fail if the old backend is listening; do not close unrelated processes.
await new Promise((resolve, reject) => { const probe = createServer(); probe.once('error', reject);
  probe.listen(4318, '127.0.0.1', () => probe.close(resolve)); });
const manifest = await readRetagJson(path.join(materials, 'manifest.json'));
assert.equal(manifest.total, 1146); assert.equal(manifest.target_count, 403); assert.equal(manifest.unchanged_count, 743);
const replacements = new Map(), models = {};
for (const batch of manifest.batches) {
  const receipt = await readRetagJson(path.join(materials, 'answers', `${batch.batch_id}.json`));
  const model = batch.model ?? manifest.model; assert.equal(receipt.model, model);
  const navigation = validateRetagAnswer(receipt.raw, batch);
  assert.deepEqual(navigation, receipt.navigation, 'saved answer mapping');
  for (const item of navigation) { assert(!replacements.has(item.locator_id)); replacements.set(item.locator_id, item); }
  models[model] = (models[model] ?? 0) + navigation.length;
}
assert.equal(replacements.size, 403);
const derived = path.join(memory, 'derived'), active = path.join(derived, 'sealed_locator');
assert(!(await lstat(active)).isSymbolicLink()); assert.equal(path.resolve(await realpath(active)), active);
const pending = path.join(derived, '.archive403-pending-20261008'), retired = path.join(derived, '.archive403-retired-20261008');
await access(retired).then(() => { throw Error('Existing transaction directory: STOP'); }, e => { if (e.code !== 'ENOENT') throw e; });
await createPending(pending);
const store = new StagedLocatorStore({ allowedRoot: workspace, dataRoot: memory }, pending);
const immutableFiles = manifest.sources.flatMap(s => [
  path.join(memory, 'canonical/archive', s.depends_on.object_id, `r${s.depends_on.revision}.json`),
  path.join(memory, 'derived/sealed_archive_handoff', `${s.handoff_id}.json`)]);
const hash = buffer => createHash('sha256').update(buffer).digest('hex');
const immutableBefore = await Promise.all(immutableFiles.map(async f => hash(await readFile(f))));
const built = [];
for (const [sourceIndex, source] of manifest.sources.entries()) {
  const segments = manifest.segments.filter(s => s.source_index === sourceIndex);
  built.push(await stageReplacement({ store, source, segments, replacements }));
}
assert.deepEqual(await readFile(stateFile), stateBefore, 'conversation state unchanged before activation');
assert.deepEqual(await Promise.all(immutableFiles.map(async f => hash(await readFile(f)))), immutableBefore);
let binding;
await activateLocators({ active, pending, retired, oldFiles: manifest.sources.map(s => s.locator_file), verify: async () => {
  binding = (await openM7ArchiveLiveRecall({ profileDir: path.join(workspace, 'state/profile'), memoryRoot: memory })).describeBinding();
  assert.equal(binding.locator_count, 1146); assert.equal(binding.canonical_fallback_count, 0);
} });
assert.deepEqual(await readFile(stateFile), stateBefore);
assert.deepEqual(await Promise.all(immutableFiles.map(async f => hash(await readFile(f)))), immutableBefore);
// One equal-probability sample without replacement, drawn from the new formal
// locators, not old labels or model input copies. No semantic verdict generated.
const pool = manifest.segments.filter(s => s.target).map(s => s.locator_id);
for (let i = 0; i < 6; i++) { const j = randomInt(i, pool.length); [pool[i], pool[j]] = [pool[j], pool[i]]; }
const sampleIds = pool.slice(0, 6), sampleFile = path.join(materials, 'Archive403正式新导航_随机六段对照_20261008.md');
const parts = ['# Archive403 正式新导航：随机六段对照', '', '仅供本地审查；不提交 Git。等概率无放回，从 403 段新正式导航中抽 6 段。未附旧标签，也未生成质量结论。', ''];
for (const [i, id] of sampleIds.entries()) {
  const current = built.find(b => b.artifact.payload.navigation.some(n => n.locator_id === id)).artifact;
  const entry = current.payload.navigation.find(n => n.locator_id === id);
  const canonical = await store.readCanonical(entry.depends_on.object_id);
  const all = canonical.payload.content, first = all.findIndex(m => m.id === entry.segment_start_id), last = all.findIndex(m => m.id === entry.segment_end_id);
  const messages = all.slice(first, last + 1);
  assert.deepEqual(messages.map(m => m.id), entry.message_ids);
  parts.push(`## ${i + 1}. ${id}`, '', `时间：${entry.segment_time_range.start} — ${entry.segment_time_range.end}`,
    `来源：${canonical.source_pointer}`, `start：${entry.segment_start_id}`, `end：${entry.segment_end_id}`, '',
    '### 当前正式导航', '', '```json', JSON.stringify(entry.navigation_labels, null, 2), '```', '', '### 完整原始可见正文', '');
  for (const message of messages) {
    const visible = normalizeVisibleMainlineRecord(message);
    parts.push(`#### ${visible.role} · ${message.id}`, '', visible.text, '');
    if (visible.visible_multimodal_text.length) parts.push('可见多模态文字：', JSON.stringify(visible.visible_multimodal_text, null, 2), '');
    if (visible.attachments.length) parts.push('原记录附件：', JSON.stringify(visible.attachments, null, 2), '');
  }
}
await writeFile(sampleFile, parts.join('\n') + '\n', { flag: 'wx' });
const report = { status: 'FORMAL_LOCATORS_UPDATED_SAMPLE_REVIEW_PENDING', applied_at: new Date().toISOString(),
  project_root: root, thread_id: state.currentThreadId, model_calls: 0, targets: 403, preserved: 743, total: 1146, models,
  locator_ids_unchanged: 1146, boundaries_unchanged: 1146, non_navigation_fields_unchanged: true,
  canonical_and_handoff_sha256_unchanged: true, canonical_writeback: 0, old_m7_writeback: 0,
  current_locators: built.map(b => ({ old_artifact_id: b.old.artifact_id, artifact_id: b.artifact.artifact_id,
    integrity: b.artifact.integrity, index_fingerprint: b.artifact.payload.index_fingerprint, source_era: b.artifact.payload.navigation[0].source_era })),
  binding, conversation_state_unchanged: true, old_run_local_locators_removed: true,
  sampling_method: 'crypto.randomInt partial Fisher-Yates: uniform without replacement, 6 of 403',
  sample_ids: sampleIds, sample_file: sampleFile, private_batch_cleanup: 'PENDING_SAMPLE_REVIEW', private_body_in_report: false };
await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ ...report, report_file: reportFile }));
