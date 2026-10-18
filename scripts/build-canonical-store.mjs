import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile, realpath, lstat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { preflightArchive, historicalRecord } from './preflight-canonical-store.mjs';
import { integrityHash, foregroundInjectionDecision } from '../src/memory/contracts.mjs';
import { approvedCanonicalArchiveSource } from '../src/memory/canonical-archive-source.mjs';
import { M1MemoryStore } from '../src/memory/m1-store.mjs';
import { M3Recall, buildM3Locator } from '../src/memory/m3-locator.mjs';
import { M4DiaryRecall, buildM4Segmentation } from '../src/memory/m4-diary.mjs';
import { importPreparedDiaryDocuments } from '../src/memory/diary-real.mjs';
import { buildCombinedFinalDiaryProjection, buildDiaryDualReviewEvidence, validateDiaryReviewOutput } from '../src/memory/diary-real-canary.mjs';
import { openCanonicalMemoryCandidate } from '../src/memory/canonical-memory-candidate.mjs';

const arg = name => { const value = process.argv.find(x => x.startsWith(`--${name}=`)); if (!value) throw Error(`explicit --${name} required`); return path.resolve(value.slice(name.length + 3)); };
const workspace = arg('workspace-root'), project = arg('project-root'), root = arg('memory-root');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const local = (...parts) => path.join(workspace, '.local', ...parts);
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const identity = async file => { const raw = await readFile(file); return { bytes: raw.length, sha256: sha(raw) }; };
const checkIdentity = async (file, expected) => { const actual = await identity(file); assert.equal(actual.bytes, expected.bytes); assert.equal(actual.sha256, expected.sha256); return actual; };
const write = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
const aliasVersion = 'm7-empty-aliases-v1'; // Accepted compatibility identity, not test data.
const aliases = { version: aliasVersion, entries: [] };

async function finishReceipt(config, protectedBefore = null) {
  const configFile = path.join(root, 'candidate.json');
  const candidate = await openCanonicalMemoryCandidate(configFile);
  const protectedPaths = [path.join(project, 'AGENTS.md'), path.join(project, '.codex/config.toml'), 'C:/Users/86130/plugins/v04-continuity/.mcp.json', 'C:/Users/86130/AppData/Local/V04Continuity/profiles/nightg-main/profile.json'];
  const currentIdentities = await Promise.all(protectedPaths.map(identity));
  if (protectedBefore) assert.deepEqual(currentIdentities, protectedBefore, 'active files unchanged during build');
  const stagedAgents = await candidate.store.readCanonical('agents.nightg.current');
  assert.equal(currentIdentities[0].sha256, stagedAgents.payload.metadata.source_sha256, 'NightG AGENTS unchanged since staging');
  const activeProfile = await read(protectedPaths[3]);
  assert.equal(activeProfile.project_dir, project);
  assert(!JSON.stringify(activeProfile).includes(JSON.stringify(root).slice(1, -1)), 'active profile must not point at candidate store');
  const activePlugin = await read(protectedPaths[2]);
  assert(!JSON.stringify(activePlugin).includes(JSON.stringify(root).slice(1, -1)), 'active plugin must not point at candidate store');
  const projectConfig = await readFile(protectedPaths[1], 'utf8');
  assert.match(projectConfig, /\[memories\][\s\S]*?use_memories\s*=\s*false/);
  assert.match(projectConfig, /\[memories\][\s\S]*?generate_memories\s*=\s*false/);
  const fail = () => { throw Error('R0 touched storage'); };
  const untouched = { readDerived: fail, readCanonical: fail, eligibility: fail, listCanonicalObjectIds: fail };
  assert.equal((await new M3Recall({ store: untouched, locatorArtifactId: 'not.loaded', aliases }).search()).status, 'not_searched');
  assert.equal((await new M4DiaryRecall({ store: untouched, aliases }).recall()).status, 'not_searched');
  assert.equal(foregroundInjectionDecision(null, 'new-thread').inject, false);
  assert.equal(candidate.foregroundHook('post-compaction').inject, false);
  const bindings = await candidate.store.listActiveDiarySegmentations();
  assert.equal(bindings.length, config.diary.sources);
  const result = { schema: 'canonical-memory-static-build-v1', built_at: new Date().toISOString(), build_commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8', windowsHide: true }).trim(), code_uncommitted_at_build: true, active: false, root, config: configFile, archive: config.archive, diary: { sources: config.diary.sources, first_level_units: 91, active_bindings: bindings.length, spans: config.diary.spans }, foreground: config.foreground, binding: candidate.describeBinding(), unchanged_protected_files: protectedPaths.map((file, i) => ({ file, ...currentIdentities[i] })), current_canonical_lag: 'UNKNOWN_NOT_RESYNCED', final_delta_done: false, official_memory_project_config_off: true, active_runtime_unchanged: true, nightg_agents_unchanged: true, no_m7_test_life_imported: true, models: 0 };
  result.integrity = integrityHash(result);
  await write(path.join(root, 'build-result.json'), result);
  console.log(JSON.stringify({ phase: 'static_build_complete', root, config: configFile, archive: config.archive.map(a => ({ era: a.era, messages: a.messages, segments: a.segments, reused_labels: a.navigation_reuse.reused_segments })), diary: result.diary, active: false, protected_files_unchanged: true, models: 0 }));
}

assert.equal(project, 'C:\\Users\\86130\\Documents\\黑风寨-大熊猫饲养计划');
assert.equal(root, path.join(project, '记忆系统'));
assert.equal(await realpath(root), root);
assert.equal((await lstat(root)).isSymbolicLink(), false);
if (process.argv.includes('--finish-receipt-only')) {
  await finishReceipt(await read(path.join(root, 'candidate.json')));
  process.exit(0);
}
const resume = process.argv.includes('--resume');
if (!resume) assert.deepEqual(await readdir(root), [], 'initial build refuses to overwrite any existing store');
const protectedFiles = [path.join(project, 'AGENTS.md'), path.join(project, '.codex/config.toml'), 'C:/Users/86130/plugins/v04-continuity/.mcp.json', 'C:/Users/86130/AppData/Local/V04Continuity/profiles/nightg-main/profile.json'];
const before = await Promise.all(protectedFiles.map(identity));
const projectConfig = await readFile(protectedFiles[1], 'utf8');
assert.match(projectConfig, /\[memories\][\s\S]*?use_memories\s*=\s*false/);
assert.match(projectConfig, /\[memories\][\s\S]*?generate_memories\s*=\s*false/);
const activeProfile = await read(protectedFiles[3]);
assert.equal(activeProfile.project_dir, project);
const foregroundEntries = [path.join(project, 'NightG记忆库/眼前页'), path.join(activeProfile.library_dir, '09_AI自我记录/眼前页')];
for (const entry of foregroundEntries) {
  await lstat(entry).then(() => { throw Error('current canonical foreground exists; explicit staging required'); }, error => { if (error.code !== 'ENOENT') throw error; });
}

// All inputs are existing accepted products. Nothing below invokes a model.
const archives = [];
for (const id of ['nightg-chat-era-visible-v2', 'nightg-codex-era-visible-v1']) archives.push({ id, ...await preflightArchive(id) });
const baselineRoot = 'C:/Users/86130/Documents/灯下/workspace/data/memory';
const baselineStore = new M1MemoryStore({ allowedRoot: 'C:/Users/86130/Documents/灯下/workspace', dataRoot: baselineRoot });
const acceptedNavigation = [
  { era: 'chat', id: 'm3.index.c316f051d289408c25c89233224ec8ee', integrity: 'd1250a8db8be6f0ca70e7485a473612a19800194e0a83011169a4e11fd642105', count: 221 },
  { era: 'codex', id: 'm3.index.ce96140b851a29408fd5861af697386e', integrity: 'ced7b78eebf8973d6db5414cdf69f971864ea4b6d9fff542041a586056aa2dc0', count: 925 },
];
for (let i = 0; i < archives.length; i++) {
  const current = archives[i], accepted = acceptedNavigation[i];
  const loaded = await new M3Recall({ store: baselineStore, locatorArtifactId: accepted.id, aliases }).load();
  assert.equal(loaded.artifact.integrity, accepted.integrity, 'accepted Archive403 locator identity');
  assert.equal(loaded.canonical.object_id, current.source.object_id);
  const baselineMessages = loaded.canonical.payload.content;
  assert.equal(integrityHash(baselineMessages), integrityHash(current.snapshot.messages.slice(0, baselineMessages.length)), 'accepted navigation must address an exact canonical source prefix');
  assert.equal(loaded.payload.navigation.length, accepted.count);
  const oldByRange = new Map(loaded.payload.navigation.map(n => [`${n.segment_start_id}\0${n.segment_end_id}`, n]));
  let reused = 0;
  current.navigation = current.handoff.segments.map(segment => {
    const old = oldByRange.get(`${segment.start_id}\0${segment.end_id}`);
    if (old) {
      const start = current.source.messages.findIndex(m => m.id === segment.start_id), end = current.source.messages.findIndex(m => m.id === segment.end_id);
      assert.deepEqual(old.message_ids, current.source.messages.slice(start, end + 1).map(m => m.id));
      reused++;
    }
    return { start_id: segment.start_id, end_id: segment.end_id, navigation_labels: structuredClone(old?.navigation_labels ?? segment.navigation_labels) };
  });
  assert.equal(reused, accepted.count, 'no accepted current-navigation segment may silently disappear');
  current.navigationReuse = { accepted_artifact: accepted.id, accepted_integrity: accepted.integrity, source_prefix_fingerprint: integrityHash(baselineMessages), source_prefix_messages: baselineMessages.length, reused_segments: reused, new_segments: current.navigation.length - reused };
}

const fullManualFile = 'E:/22334455/Diary全量临时包/DIARY-FULL-02-05_MANUAL_RESOLVED/Diary_full_02-05_MANUAL_RESOLVED_private.json';
const dailyManualFile = 'E:/22334455/Diary_canary临时包/manual-resolution-20261002/DIARY-CANARY-DAILY_MANUAL_RESOLVED.json';
await checkIdentity(fullManualFile, { bytes: 321045, sha256: '76590d61403c2e86231394d1b8d1de1a1f7a5b79b52b700f48bc1bd3f5caa66e' });
await checkIdentity(dailyManualFile, historicalRecord('Diary_DAILY_manual_resolution_manifest_20261002.json').private_result);
const prepared = await read(local('diary-real-prep/private-prepared-diary.json'));
const fullState = await read(local('diary-full-review/state.json'));
const revision2 = await read(local('diary-revision2-delta/private-prepared-delta.json'));
const revision2State = await read(local('diary-revision2-delta/panel/state.json'));
const single = await read(local('diary-dual-canary/state.json'));
const acceptedGroups = [{ evidence: single.evidence, review: single.formal_review, evidenceRef: '.local/diary-dual-canary/state.json' }];
const oldCanary = await read(local('diary-real-canary/state.json'));
const range = oldCanary.packages.find(p => p.package_id === 'DIARY-CANARY-RANGE');
const grokFile = local('diary-grok-external/DIARY-CANARY-RANGE.json');
const grokRange = validateDiaryReviewOutput(await read(grokFile), range.primary.normalized, range.primary.normalized.batch_id);
const rangeDual = buildDiaryDualReviewEvidence({ primary: range.primary.normalized, glmReview: range.review.normalized, grokReview: grokRange, identity: { version: 'real-diary-dual-canary-retroactive-v1', config_version: 'real-diary-dual-canary-config-v1', primary_model: range.evidence.primary_model, segmentation_prompt_version: range.evidence.segmentation_prompt_version, canonical_input_fingerprint: range.evidence.canonical_input_fingerprint, primary_output_hash: range.primary.raw_hash, review_rules_hash: single.runtime_identity.review_rules_hash, glm_model: range.evidence.reviewer_model, grok_model: single.runtime_identity.grok_model, review_prompt_version: single.runtime_identity.review_prompt_version, glm_output_hash: range.review.raw_hash, grok_output_hash: sha(await readFile(grokFile)) } });
acceptedGroups.push({ evidence: rangeDual.evidence, review: rangeDual.formal_review, evidenceRef: '.local/diary-grok-external/DIARY-CANARY-RANGE.json' });
const daily = await read(dailyManualFile);
acceptedGroups.push({ evidence: daily.final_evidence, review: daily.formal_review, evidenceRef: 'Diary_DAILY_manual_resolution_manifest_20261002.json' });
acceptedGroups.push({ evidence: fullState.packages[0].evidence, review: fullState.packages[0].formal_review, evidenceRef: '.local/diary-full-review/state.json#DIARY-FULL-01' });
for (const result of (await read(fullManualFile)).package_results) acceptedGroups.push({ evidence: result.final_evidence, review: result.formal_review, evidenceRef: 'Diary_full_02_05_manual_resolution_manifest_20261002.json' });
acceptedGroups.push({ evidence: revision2State.package.evidence, review: revision2State.package.formal_review, evidenceRef: '.local/diary-revision2-delta/panel/state.json' });
const changedId = revision2.current.canonical_input.objectId;
const currentDocuments = prepared.documents.map(d => d.canonical_input.objectId === changedId ? { ...d, canonical_input: revision2.current.canonical_input, first_level_units: [revision2.current.first_level_unit] } : d);
assert.equal(currentDocuments.length, 69);
assert.equal(currentDocuments.reduce((n, d) => n + d.first_level_units.length, 0), 91);
const plans = currentDocuments.map(d => {
  assert.notEqual(d.canonical_input.metadata.test_only, true);
  assert(!d.canonical_input.sourcePointer.startsWith('synthetic://'));
  const ids = new Set(d.first_level_units.map(u => u.unit_id));
  return buildCombinedFinalDiaryProjection({ canonical: d.canonical_input, firstLevelUnits: d.first_level_units, acceptedGroups: acceptedGroups.filter(g => g.evidence.first_level_unit_ids.some(id => ids.has(id))) });
});

if (process.argv.includes('--preflight-only')) {
  console.log(JSON.stringify({ phase: 'input_preflight', archives: archives.map(a => ({ source: a.id, messages: a.snapshot.messages.length, segments: a.handoff.segments.length, navigation: a.navigationReuse })), diary_sources: currentDocuments.length, diary_units: 91, writes: 0, models: 0 }));
  process.exit(0);
}

const store = await M1MemoryStore.create({ allowedRoot: project, dataRoot: root });
if (resume) {
  // Resume only exact inputs of this interrupted build, not an arbitrary old store.
  const expected = new Map([
    ...archives.map(a => [a.source.object_id, { content: a.snapshot.messages, pointer: a.approval.source_pointer }]),
    ...prepared.documents.map(d => [d.canonical_input.objectId, { content: d.canonical_input.content, pointer: d.canonical_input.sourcePointer }]),
  ]);
  for (const kind of ['archive_record', 'public_diary', 'agents_current', 'agents_history', 'foreground_current', 'foreground_history']) {
    const existingIds = await store.listCanonicalObjectIds(kind);
    for (const id of existingIds) {
      const value = await store.readCanonical(id), input = expected.get(id);
      assert(input, 'resume refuses an object outside this build');
      const expectedInput = id === changedId && value.revision === 2 ? { content: revision2.current.canonical_input.content, pointer: revision2.current.canonical_input.sourcePointer } : input;
      assert.equal(integrityHash(value.payload.content), integrityHash(expectedInput.content), 'resume source content differs');
      assert.equal(value.source_pointer, expectedInput.pointer, 'resume source pointer differs');
    }
  }
}
const archiveResults = [];
for (const input of archives) {
  const canonical = await store.readCanonical(input.source.object_id) ?? await store.createCanonical({ kind: 'archive_record', objectId: input.source.object_id, sourcePointer: input.approval.source_pointer, content: input.snapshot.messages, provenance: input.source.provenance, metadata: { origin_class: 'canonical_approved', test_only: false, logical_source_id: input.id, source_fingerprint: input.approval.source_fingerprint } });
  approvedCanonicalArchiveSource(canonical, input.approval);
  const handoff = input.handoff, artifactId = `m2.handoff.formal.${integrityHash(handoff).slice(0, 32)}`;
  const operation = await store.beginOperation({ idempotencyKey: `canonical:${artifactId}`, fingerprint: integrityHash(handoff) });
  if (operation.status !== 'completed') await store.completeOperation(operation.operation_id, canonical.object_id);
  const existingHandoff = await store.readDerived('sealed_archive_handoff', artifactId);
  if (existingHandoff) assert.deepEqual(existingHandoff.payload, handoff);
  else await store.writeDerived({ kind: 'sealed_archive_handoff', artifactId, dependsOn: handoff.depends_on, sourceRange: handoff.source_range, payload: handoff, status: 'SEALED', processing: { schema_version: 'm2-formalization-v1', origin_class: 'canonical_approved', test_only: false }, operationId: operation.operation_id });
  const built = await buildM3Locator({ store, canonicalObjectId: canonical.object_id, sealedHandoffId: artifactId, aliases, currentNavigation: input.navigation });
  const loaded = await new M3Recall({ store, locatorArtifactId: built.artifact.artifact_id, aliases }).load();
  assert.deepEqual(loaded.payload.navigation.flatMap(n => n.message_ids), input.snapshot.messages.map(m => m.id));
  assert.deepEqual(loaded.payload.navigation.map(n => n.navigation_labels), input.navigation.map(n => n.navigation_labels));
  archiveResults.push({ source: input.id, era: input.source.provenance.source_era, object_id: canonical.object_id, source_fingerprint: input.approval.source_fingerprint, messages: input.snapshot.messages.length, segments: handoff.segments.length, handoff_id: artifactId, locator_id: built.artifact.artifact_id, navigation_reuse: input.navigationReuse, build_input_head: input.snapshot.messages.at(-1).id, extracted_head: input.state.high_water.extracted, processed_head: input.state.high_water.processed, store_head: canonical.payload.content.at(-1).id });
  console.log(JSON.stringify({ phase: 'archive_built', era: input.source.provenance.source_era, messages: input.snapshot.messages.length, segments: handoff.segments.length }));
}
await importPreparedDiaryDocuments({ store, preparedDocuments: prepared.documents });
const r2 = revision2.current.canonical_input;
if ((await store.readCanonical(changedId)).revision === 1) await store.advancePublicDiaryCanonical({ objectId: changedId, expectedCurrentRevision: 1, sourcePointer: r2.sourcePointer, content: r2.content, provenance: r2.provenance, metadata: r2.metadata, contentIntegrityStatus: 'verbatim_confirmed' });
let spanCount = 0;
for (let i = 0; i < currentDocuments.length; i++) {
  const d = currentDocuments[i], canonical = await store.readCanonical(d.canonical_input.objectId);
  assert.equal(canonical.payload.content, d.canonical_input.content);
  const p = canonical.payload.provenance, dateLabel = p.date ?? `${p.date_range.start}..${p.date_range.end}`;
  const built = await buildM4Segmentation({ store, diaryObjectId: canonical.object_id, segmentationPlan: plans[i], surfacePolicySnapshot: { version: 'surface-policy-empty-v1', policies: [] }, parentNavigationLabels: [dateLabel, '公开日记', canonical.payload.metadata.source_kind], changeSource: 'canonical_approved_static_build', evidenceRef: plans[i].generator.source_evidence_bindings.map(b => b.evidence_ref).join(' | ') });
  spanCount += built.spans.length;
}
const diary = new M4DiaryRecall({ store, aliases });
for (const d of currentDocuments) {
  const parent = await diary.loadParentDiary(d.canonical_input.objectId);
  assert.equal((await diary.loadActiveSegmentation(parent)).available, true);
}
const agents = await readFile(protectedFiles[0], 'utf8');
await store.createCanonical({ kind: 'agents_current', objectId: 'agents.nightg.current', sourcePointer: protectedFiles[0], content: agents, metadata: { origin_class: 'canonical_approved', test_only: false, source_sha256: before[0].sha256, snapshot_only: true } });
const config = { schema: 'canonical-memory-candidate-v1', active: false, test_only: false, project_root: project, memory_root: root, implementation_module: path.join(repo, 'src/memory/canonical-memory-candidate.mjs'), aliases, archive: archiveResults, diary: { interface: 'M4DiaryRecall', sources: currentDocuments.length, spans: spanCount }, governance: { interface: 'M1MemoryStore', root: path.join(root, 'control'), real_operations_invoked: 0 }, foreground: { state: 'NOT_INSTANTIATED', checked_source_entries: foregroundEntries, decision_module: path.join(repo, 'src/memory/contracts.mjs'), hooks_installed: false }, persona_current_source: path.join(activeProfile.library_dir, '09_AI自我记录/人格自述/当前人格自述.json'), m5: 'RETIRED', fallback: null, official_memory: 'OFF_REQUIRED_AT_ACTIVATION', mcp_registered: false };
config.integrity = integrityHash(config);
const configFile = path.join(root, 'candidate.json');
await write(configFile, config);
assert.deepEqual(await Promise.all(protectedFiles.map(identity)), before, 'canonical AGENTS/config and active plugin/profile must be unchanged');
await finishReceipt(config, before);
