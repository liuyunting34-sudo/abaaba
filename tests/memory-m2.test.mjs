import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { createAntigravityDesktopExchange, createAntigravityGeminiAdapter, createZaiGlmAdapter, M2_GEMINI_MODEL, M2_GLM_MODEL } from "../src/memory/m2-adapters.mjs";
import { archiveSource, assertSealable, createBoundaryResolution, createCandidateRevision, createGlmReview, createSeamArtifact, createSeamResolution, M2_DEFAULTS, packArchiveMessageRange, packArchiveMessages, parseGeminiSeamCandidate, validateAppendStableMechanicalBlocks, validateMechanicalBlocks } from "../src/memory/m2-archive.mjs";
import { integrityHash } from "../src/memory/contracts.mjs";
import { geminiSeamPrompt, glmReviewPrompt, glmSeamPrompt } from "../src/memory/m2-adapters.mjs";
import { M2ArchivePipeline } from "../src/memory/m2-pipeline.mjs";
import { createManualSemanticFinal, createManualSemanticSeamFinal, MANUAL_SEMANTIC_FINAL_SCOPE, MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE, validateManualSemanticFinal, validateManualSemanticSeamFinal } from "../src/memory/m2-manual-final.mjs";

const NOW = () => new Date("2026-09-24T12:00:00.000Z");
const provenance = { date: "2026-09-24", source_era: "codex", source_type: "archive", source_range: "synthetic:m01..m06", historical_read_only: true };
const options = { target_body_chars: 10, halo_body_chars: 5 };

function messages(count = 6, text = "熊熊熊熊熊") {
  return Array.from({ length: count }, (_, i) => ({ id: `synthetic-m${String(i + 1).padStart(2, "0")}`, role: i % 2 ? "assistant" : "user", visible: true, mainline: true, source_era: "codex", text }));
}

async function withStore(fn, content = messages(), sourceRange = provenance.source_range) {
  const allowedRoot = await mkdtemp(path.join(os.tmpdir(), "nightg-m2-"));
  try {
    const dataRoot = path.join(allowedRoot, "memory-data");
    const store = await M1MemoryStore.create({ allowedRoot, dataRoot, now: NOW });
    const canonical = await store.createCanonical({ kind: "archive_record", objectId: "archive.synthetic.m2", sourcePointer: "synthetic://archive/m2", content, provenance: { ...provenance, source_range: sourceRange } });
    await fn({ store, canonical, dataRoot });
  } finally { await rm(allowedRoot, { recursive: true, force: true }); }
}

function fakeAdapters({ seam = "KEEP_SPLIT_CANDIDATE", review = "PASS", failSplitAt = 0 } = {}) {
  const calls = { split: 0, seam: 0, review: 0, seamReview: 0 };
  const gemini = {
    model_id: M2_GEMINI_MODEL,
    split: async ({ block }) => {
      calls.split++;
      if (failSplitAt && calls.split === failSplitAt) throw new Error("synthetic interruption");
      return { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "同一小段假对话" }] };
    },
    seam: async () => { calls.seam++; return { candidate: seam, reason: "相邻事件边界" }; },
  };
  const glm = {
    model_id: M2_GLM_MODEL,
    review: async ({ candidate }) => { calls.review++; return { boundary_review: review, labels: candidate.segments.map((segment) => ({ start_id: segment.start_id, end_id: segment.end_id, label: "假资料导航" })) }; },
    seamReview: async () => { calls.seamReview++; return { boundary_review: review }; },
  };
  return { gemini, glm, calls };
}

test("M2 packs whole messages into CORE and separate halos with recorded parameters", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, options);
    assert.equal(blocks.length, 3);
    assert.deepEqual(blocks.map((b) => b.core.message_ids.length), [2, 2, 2]);
    assert.deepEqual(blocks[1].left_halo.message_ids, ["synthetic-m02"]);
    assert.deepEqual(blocks[1].right_halo.message_ids, ["synthetic-m05"]);
    assert.equal(blocks[1].processing.target_body_chars, 10);
    assert.equal(blocks[1].processing.halo_body_chars, 5);
    assert.deepEqual(blocks.flatMap((b) => b.core.message_ids), source.messages.map((m) => m.id));
    assert(validateMechanicalBlocks(source, blocks, options));
    const defaults = packArchiveMessages(source);
    assert.equal(defaults[0].processing.target_body_chars, M2_DEFAULTS.target_body_chars);
    assert.equal(defaults[0].processing.halo_body_chars, M2_DEFAULTS.halo_body_chars);
  });
});

test("M2 default 40k CORE and 5k halos still keep oversized messages whole", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source);
    assert.deepEqual(blocks.map((block) => block.core.message_ids.length), [10, 2]);
    assert.deepEqual(blocks.map((block) => block.core_body_chars), [40_000, 8_000]);
    assert.deepEqual(blocks[0].right_halo.message_ids, ["synthetic-m11", "synthetic-m12"]);
    assert.deepEqual(blocks[1].left_halo.message_ids, ["synthetic-m09", "synthetic-m10"]);
    assert.equal(blocks[0].source_range.canonical, "synthetic:m01..m12");
    assert(validateMechanicalBlocks(source, blocks));
  }, messages(12, "熊".repeat(4_000)), "synthetic:m01..m12");
});

test("M2 mechanical gate rejects unknown, omitted, overlapping, stale and halo-escaped ranges", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, options);
    const copy = () => structuredClone(blocks);
    let bad = copy(); bad[0].core.message_ids[0] = "unknown";
    assert.throws(() => validateMechanicalBlocks(source, bad, options), /unknown message ID/);
    bad = copy(); bad[0].core.message_ids.pop();
    assert.throws(() => validateMechanicalBlocks(source, bad, options), /CORE omission/);
    bad = copy(); bad[1].core.message_ids[0] = bad[0].core.message_ids[0];
    assert.throws(() => validateMechanicalBlocks(source, bad, options), /overlap/);
    bad = copy(); bad[0].depends_on.revision++;
    assert.throws(() => validateMechanicalBlocks(source, bad, options), /stale canonical revision/);
    bad = copy(); bad[1].right_halo.message_ids.push("synthetic-m06");
    assert.throws(() => validateMechanicalBlocks(source, bad, options), /halo boundary/);
    bad = copy(); bad[0].provenance.historical_read_only = false;
    assert.throws(() => validateMechanicalBlocks(source, bad, options), /historical_read_only/);
  });
});

test("M2 candidate revisions and GLM labels must cover only ordered CORE ranges", async () => {
  await withStore(async ({ canonical }) => {
    const block = packArchiveMessages(archiveSource(canonical), options)[0];
    const processing = { schema_version: "m2-v1", prompt_version: "split-v1", model_version: M2_GEMINI_MODEL };
    assert.throws(() => createCandidateRevision(block, { segments: [{ start_id: block.left_halo.start_id, end_id: block.core.end_id, reason: "bad" }] }, processing), /unknown or halo/);
    assert.throws(() => createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.start_id, reason: "miss" }] }, processing), /omission/);
    const candidate = createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "same scene" }] }, processing);
    const changed = createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "same scene" }] }, { ...processing, prompt_version: "split-v2" });
    assert.equal(candidate.candidate_id, changed.candidate_id);
    assert.notEqual(candidate.revision_id, changed.revision_id);
    assert.deepEqual(candidate.provenance, provenance);
    assert.throws(() => createGlmReview(candidate, { boundary_review: "PASS", labels: [{ start_id: "wrong", end_id: block.core.end_id, label: "薄" }] }, processing), /range mismatch/);
    assert.throws(() => createGlmReview(candidate, { boundary_review: "PASS", labels: [{ start_id: block.core.start_id, end_id: block.core.end_id, label: "长".repeat(33) }] }, processing), /not thin/);
  });
});

test("M2 every adjacent block has a seam and unresolved seams cannot SEALED", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, options);
    const processing = { schema_version: "m2-v1", gemini_prompt_version: "seam-v1", gemini_model_version: M2_GEMINI_MODEL, glm_prompt_version: "review-v1", glm_model_version: M2_GLM_MODEL };
    const candidates = blocks.map((block) => createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "same" }] }, { schema_version: "m2-v1", prompt_version: "split-v1", model_version: M2_GEMINI_MODEL }));
    const seams = blocks.slice(0, -1).map((block, i) => createSeamArtifact(block, blocks[i + 1], candidates[i], candidates[i + 1], { candidate: "KEEP_SPLIT_CANDIDATE", reason: "separate" }, { boundary_review: "PASS" }, processing));
    assert.equal(seams.length, blocks.length - 1);
    assert(seams.every((seam) => seam.decision === "KEEP_SPLIT"));
    const flagged = createSeamArtifact(blocks[0], blocks[1], candidates[0], candidates[1], { candidate: "MERGE_CANDIDATE", reason: "unclear" }, { boundary_review: "FLAGGED" }, processing);
    assert.equal(flagged.decision, "FLAGGED");
    const needs = createSeamArtifact(blocks[0], blocks[1], candidates[0], candidates[1], { candidate: "NEEDS_REVIEW", reason: "unclear" }, { boundary_review: "PASS" }, processing);
    assert.equal(needs.decision, "NEEDS_REVIEW");
    assert.throws(() => assertSealable({ source, blocks, candidates: [], reviews: [], seams, operation: { status: "running" }, packingOptions: options }), /unfinished operation/);
  });
});

test("M2 Gemini seam candidate is validated before GLM review", () => {
  assert.equal(parseGeminiSeamCandidate('{"candidate":"MERGE_CANDIDATE","reason":"synthetic bridge continues"}').candidate, "MERGE_CANDIDATE");
  assert.throws(() => parseGeminiSeamCandidate('{"candidate":"MERGE","reason":"bad"}'), /invalid Gemini seam candidate/);
  assert.throws(() => parseGeminiSeamCandidate('{"candidate":"KEEP_SPLIT_CANDIDATE"}'), /Gemini seam reason/);
});

test("M2 pipeline seals only after all Gemini, GLM and seam evidence; replay skips model calls", async () => {
  await withStore(async ({ store }) => {
    const adapters = fakeAdapters();
    const pipeline = new M2ArchivePipeline({ store, ...adapters, packing: options });
    const first = await pipeline.run("archive.synthetic.m2");
    assert.equal(first.state, "SEALED");
    assert.deepEqual(adapters.calls, { split: 3, seam: 2, review: 3, seamReview: 2 });
    assert.equal((await store.readDerived("sealed_archive_handoff", first.handoff_id)).status, "SEALED");
    const second = await pipeline.run("archive.synthetic.m2");
    assert(second.idempotent_replay);
    assert.deepEqual(adapters.calls, { split: 3, seam: 2, review: 3, seamReview: 2 });
    assert.equal(first.handoff_id, second.handoff_id);
    assert.deepEqual(first.handoff.provenance, provenance);
  });
});

test("M2 resolved merge seams join handoff spans and preserve component labels", async () => {
  await withStore(async ({ store }) => {
    const result = await new M2ArchivePipeline({ store, ...fakeAdapters({ seam: "MERGE_CANDIDATE" }), packing: options }).run("archive.synthetic.m2");
    assert.equal(result.state, "SEALED");
    assert.equal(result.handoff.segments.length, 1);
    assert.equal(result.handoff.segments[0].start_id, "synthetic-m01");
    assert.equal(result.handoff.segments[0].end_id, "synthetic-m06");
    assert.equal(result.handoff.segments[0].navigation_labels.length, 3);
    assert.equal(result.handoff.segments[0].component_ranges.length, 3);
  });
});

test("M2 interruption resumes from confirmed artifacts without sealing partial work", async () => {
  await withStore(async ({ store }) => {
    const interrupted = fakeAdapters({ failSplitAt: 2 });
    const pipeline = new M2ArchivePipeline({ store, ...interrupted, packing: options });
    await assert.rejects(() => pipeline.run("archive.synthetic.m2"), /synthetic interruption/);
    const recovered = fakeAdapters();
    const resumed = await new M2ArchivePipeline({ store, ...recovered, packing: options }).run("archive.synthetic.m2");
    assert.equal(resumed.state, "SEALED");
    assert.equal(recovered.calls.split, 2);
    assert.equal(recovered.calls.review, 2);
    assert.deepEqual(await store.listCanonicalRevisions("archive.synthetic.m2"), [1]);
  });
});

test("M2 flagged review remains unsealed; suppression, deletion and tamper stop handoff", async () => {
  await withStore(async ({ store, dataRoot }) => {
    const flagged = fakeAdapters({ seam: "NEEDS_REVIEW" });
    const pending = await new M2ArchivePipeline({ store, ...flagged, packing: options }).run("archive.synthetic.m2");
    assert.equal(pending.state, "NEEDS_REVIEW");
    assert.equal(flagged.calls.seam, 2);
    await store.suppressCanonical({ objectId: "archive.synthetic.m2" });
    await assert.rejects(() => new M2ArchivePipeline({ store, ...fakeAdapters(), packing: options }).run("archive.synthetic.m2"), /suppressed canonical/);
    await store.deleteCanonical({ objectId: "archive.synthetic.m2" });
    await assert.rejects(() => new M2ArchivePipeline({ store, ...fakeAdapters(), packing: options }).run("archive.synthetic.m2"), /missing or deleted/);
    const artifactId = pending.block_ids[0];
    const artifactPath = path.join(dataRoot, "derived", "archive_block", `${artifactId}.json`);
    await assert.rejects(() => readFile(artifactPath, "utf8"), /ENOENT/);
  });
  await withStore(async ({ store, dataRoot }) => {
    const result = await new M2ArchivePipeline({ store, ...fakeAdapters(), packing: options }).run("archive.synthetic.m2");
    const file = path.join(dataRoot, "derived", "sealed_archive_handoff", `${result.handoff_id}.json`);
    const artifact = JSON.parse(await readFile(file, "utf8"));
    artifact.payload.state = "tampered";
    await writeFile(file, JSON.stringify(artifact));
    await assert.rejects(() => store.readDerived("sealed_archive_handoff", result.handoff_id), /integrity check failed/);
  });
});

test("M2 processing version change produces new derived revision while canonical stays unchanged", async () => {
  await withStore(async ({ store, canonical }) => {
    const first = await new M2ArchivePipeline({ store, ...fakeAdapters(), packing: options }).run(canonical.object_id);
    const second = await new M2ArchivePipeline({ store, ...fakeAdapters(), packing: options, versions: { gemini_split_prompt: "m2-gemini-split-v2" } }).run(canonical.object_id);
    assert.notEqual(first.handoff_id, second.handoff_id);
    assert.notDeepEqual(first.handoff.seam_ids, second.handoff.seam_ids);
    assert.deepEqual(await store.listCanonicalRevisions(canonical.object_id), [1]);
    assert.equal((await store.readCanonical(canonical.object_id)).integrity, canonical.integrity);
  });
});

test("M2 adapters require subscription invocation and GLM max reasoning without leaking the key", async () => {
  assert.throws(() => createAntigravityGeminiAdapter({}), /explicit subscription invoke/);
  const invocations = [];
  const gemini = createAntigravityGeminiAdapter({ invoke: async (request) => { invocations.push(request); return "{}"; } });
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical); const block = packArchiveMessages(source, options)[0];
    await gemini.split({ source, block });
    assert.equal(invocations[0].model_id, M2_GEMINI_MODEL);
    assert.equal(invocations[0].reasoning, "high");
    assert.match(invocations[0].prompt, /synthetic/);
  });
  let request; let requestUrl;
  const glm = createZaiGlmAdapter({ apiKey: "SYNTHETIC_SECRET", fetchImpl: async (url, init) => { requestUrl = String(url); request = init; return { ok: true, json: async () => ({ choices: [{ message: { content: "{}" } }] }) }; } });
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical); const block = packArchiveMessages(source, options)[0];
    await glm.review({ source, block, candidate: { segments: [] } });
    const body = JSON.parse(request.body);
    assert.equal(body.model, M2_GLM_MODEL);
    assert.equal(requestUrl, "https://open.bigmodel.cn/api/paas/v4/chat/completions");
    assert.equal(body.reasoning_effort, "max");
    assert.equal(body.thinking.type, "enabled");
    assert.equal(body.max_tokens, 4096);
    assert.equal(body.response_format.type, "json_object");
    assert.doesNotMatch(request.body, /SYNTHETIC_SECRET/);
  });
});

test("M2 Antigravity desktop exchange pauses for a matching High response", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-m2-exchange-"));
  try {
    const invoke = createAntigravityDesktopExchange({ exchangeDir: root });
    const request = { model_id: M2_GEMINI_MODEL, reasoning: "high", task: "split", prompt: "synthetic only" };
    await assert.rejects(() => invoke(request), /ANTIGRAVITY_RESPONSE_REQUIRED/);
    const files = await readdir(root);
    assert.equal(files.length, 1);
    const saved = JSON.parse(await readFile(path.join(root, files[0]), "utf8"));
    const responsePath = path.join(root, files[0].replace(".request.json", ".response.json"));
    await writeFile(responsePath, JSON.stringify({ request_id: "wrong", model_id: M2_GEMINI_MODEL, reasoning: "high", raw_text: "{}" }));
    await assert.rejects(() => invoke(request), /does not match/);
    await writeFile(responsePath, JSON.stringify({ request_id: saved.request_id, model_id: M2_GEMINI_MODEL, reasoning: "high", raw_text: "{}" }));
    assert.equal(await invoke(request), "{}");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("M2 halo-derived seam and GLM prompts use the full configured boundary context", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, { target_body_chars: 20, halo_body_chars: 15 });
    const candidate = createCandidateRevision(blocks[0], { segments: [{ start_id: blocks[0].core.start_id, end_id: blocks[0].core.end_id, reason: "same" }] }, { schema_version: "m2-v1", prompt_version: "split-v2", model_version: M2_GEMINI_MODEL });
    const next = createCandidateRevision(blocks[1], { segments: [{ start_id: blocks[1].core.start_id, end_id: blocks[1].core.end_id, reason: "same" }] }, { schema_version: "m2-v1", prompt_version: "split-v2", model_version: M2_GEMINI_MODEL });
    const gemini = JSON.parse(geminiSeamPrompt(source, blocks[0], blocks[1], candidate, next).split("\n\n").at(-1));
    const glm = JSON.parse(glmSeamPrompt(source, blocks[0], blocks[1], candidate, next, { candidate: "KEEP_SPLIT_CANDIDATE", reason: "same" }).split("\n\n").at(-1));
    const review = JSON.parse(glmReviewPrompt(source, blocks[1], next).split("\n\n").at(-1));
    assert.equal(gemini.left_boundary.length, blocks[1].left_halo.message_ids.length);
    assert.equal(glm.right_boundary.length, blocks[0].right_halo.message_ids.length);
    assert.deepEqual(review.left_halo.map((message) => message.id), blocks[1].left_halo.message_ids);
  });
});

test("M2 independent human resolutions can close flagged block and seam without changing model evidence", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, options);
    const candidates = blocks.map((block) => createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "same" }] }, { schema_version: "m2-v1", prompt_version: "split-v1", model_version: M2_GEMINI_MODEL }));
    const reviews = candidates.map((candidate, i) => createGlmReview(candidate, { boundary_review: i === 0 ? "FLAGGED" : "PASS", labels: candidate.segments.map((segment) => ({ start_id: segment.start_id, end_id: segment.end_id, label: "合成" })) }, { schema_version: "m2-v1", prompt_version: "review-v1", model_version: M2_GLM_MODEL }));
    const seamProcessing = { schema_version: "m2-v1", gemini_prompt_version: "seam-v1", gemini_model_version: M2_GEMINI_MODEL, glm_prompt_version: "review-v1", glm_model_version: M2_GLM_MODEL };
    const seams = blocks.slice(0, -1).map((block, i) => createSeamArtifact(block, blocks[i + 1], candidates[i], candidates[i + 1], { candidate: i === 0 ? "NEEDS_REVIEW" : "KEEP_SPLIT_CANDIDATE", reason: "synthetic boundary" }, { boundary_review: "PASS" }, seamProcessing));
    const input = { source, blocks, candidates, reviews, seams, operation: { status: "completed", result_ref: source.object_id }, packingOptions: options };
    assert.throws(() => assertSealable(input), /flagged boundary lacks resolution/);
    const boundary = createBoundaryResolution(candidates[0], reviews[0], { reviewer: "Sol", reason: "人工确认合成段", decision: "ACCEPT_SEGMENTS" });
    const seam = createSeamResolution(seams[0], { reviewer: "Sol", reason: "人工确认跨块连续", decision: "MERGE_ACROSS_BLOCK" });
    const resolutions = { boundaries: { [candidates[0].revision_id]: boundary }, seams: { [seams[0].seam_id]: seam } };
    const handoff = assertSealable({ ...input, resolutions });
    assert.equal(handoff.state, "SEALED");
    assert.equal(handoff.resolution_ids.length, 2);
    assert.equal(handoff.segments.length, 2);
    assert.equal(reviews[0].boundary_review, "FLAGGED");
    assert.equal(seams[0].decision, "NEEDS_REVIEW");
    const tampered = structuredClone(resolutions); tampered.seams[seams[0].seam_id].decision = "KEEP_SPLIT";
    assert.throws(() => assertSealable({ ...input, resolutions: tampered }), /integrity mismatch/);
  });
});

test("M2 formal sealing accepts PASS REPLACE_SEGMENTS and rejects invalid PASS resolutions", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, options);
    const candidateProcessing = { schema_version: "m2-v1", prompt_version: "split-v1", model_version: M2_GEMINI_MODEL };
    const reviewProcessing = { schema_version: "m2-v1", prompt_version: "review-v1", model_version: M2_GLM_MODEL };
    const candidates = blocks.map((block) => createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "same" }] }, candidateProcessing));
    const reviews = candidates.map((candidate) => createGlmReview(candidate, { boundary_review: "PASS", labels: candidate.segments.map((segment) => ({ start_id: segment.start_id, end_id: segment.end_id, label: "合成" })) }, reviewProcessing));
    const seamProcessing = { schema_version: "m2-v1", gemini_prompt_version: "seam-v1", gemini_model_version: M2_GEMINI_MODEL, glm_prompt_version: "review-v1", glm_model_version: M2_GLM_MODEL };
    const seams = blocks.slice(0, -1).map((block, i) => createSeamArtifact(block, blocks[i + 1], candidates[i], candidates[i + 1], { candidate: "KEEP_SPLIT_CANDIDATE", reason: "synthetic boundary" }, { boundary_review: "PASS" }, seamProcessing));
    const input = { source, blocks, candidates, reviews, seams, operation: { status: "completed", result_ref: source.object_id }, packingOptions: options };
    const firstIds = blocks[0].core.message_ids;
    const segments = firstIds.map((id, i) => ({ start_id: id, end_id: id, reason: `audited topic ${i + 1}` }));
    const labels = segments.map((segment, i) => ({ start_id: segment.start_id, end_id: segment.end_id, label: `审计${i + 1}` }));
    const replacement = createBoundaryResolution(candidates[0], reviews[0], { reviewer: "NightG", reason: "PASS audit found mixed topics", decision: "REPLACE_SEGMENTS", segments, labels });
    const resolutions = { boundaries: { [candidates[0].revision_id]: replacement }, seams: {} };
    const handoff = assertSealable({ ...input, resolutions });
    assert.equal(handoff.state, "SEALED");
    assert.deepEqual(handoff.resolution_ids, [replacement.resolution_id]);
    assert.deepEqual(handoff.segments.slice(0, 2).map((segment) => [segment.start_id, segment.end_id, segment.navigation_labels[0]]), [[firstIds[0], firstIds[0], "审计1"], [firstIds[1], firstIds[1], "审计2"]]);

    const flagged = createGlmReview(candidates[0], { boundary_review: "FLAGGED", labels: reviews[0].labels }, reviewProcessing);
    const invalidAccept = createBoundaryResolution(candidates[0], flagged, { reviewer: "NightG", reason: "invalid pass accept", decision: "ACCEPT_SEGMENTS" });
    assert.throws(() => createBoundaryResolution(candidates[0], reviews[0], { reviewer: "NightG", reason: "invalid", decision: "ACCEPT_SEGMENTS" }), /requires a flagged review/);
    assert.throws(() => assertSealable({ ...input, resolutions: { boundaries: { [candidates[0].revision_id]: invalidAccept }, seams: {} } }), /requires a flagged review/);

    const wrongReview = structuredClone(replacement); wrongReview.review_id = "m2.review.wrong";
    assert.throws(() => assertSealable({ ...input, resolutions: { boundaries: { [candidates[0].revision_id]: wrongReview }, seams: {} } }), /identity or integrity mismatch/);
    const badSegments = structuredClone(replacement); badSegments.segments[1].start_id = firstIds[0];
    assert.throws(() => assertSealable({ ...input, resolutions: { boundaries: { [candidates[0].revision_id]: badSegments }, seams: {} } }), /omission, overlap or order mismatch/);
    const badLabels = structuredClone(replacement); badLabels.labels[0].start_id = firstIds[1];
    assert.throws(() => assertSealable({ ...input, resolutions: { boundaries: { [candidates[0].revision_id]: badLabels }, seams: {} } }), /label mismatch/);
    assert.throws(() => assertSealable({ ...input, resolutions: { boundaries: { unrelated: replacement }, seams: {} } }), /unrelated review/);
  });
});

test("M2 append-stable validator preserves frozen prefix epochs without weakening strict validation", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const oldEnd = 4;
    const oldPrefix = { ...source, messages: source.messages.slice(0, oldEnd) };
    const oldBlocks = packArchiveMessageRange(oldPrefix, options, { start_index: 0, end_index: oldEnd });
    const deltaBlocks = packArchiveMessageRange(source, options, { start_index: oldEnd, end_index: source.messages.length }).map((block, local) => ({ ...block, ordinal: oldBlocks.length + local }));
    const blocks = [...oldBlocks, ...deltaBlocks];
    const processing = { schema_version: "m2-v1", prompt_version: "split-v1", model_version: M2_GEMINI_MODEL };
    const candidates = blocks.map((block) => createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "same" }] }, processing));
    const oldFingerprint = integrityHash(source.messages.slice(0, oldEnd));
    const currentFingerprint = integrityHash(source.messages);
    const evidence = blocks.map((block, index) => ({ package_id: `PKG-${String(index + 1).padStart(4, "0")}`, ordinal: index, source_object_id: source.object_id, source_fingerprint: index < oldBlocks.length ? oldFingerprint : currentFingerprint, block_id: block.block_id, candidate_revision_id: candidates[index].revision_id }));
    assert.throws(() => validateMechanicalBlocks(source, blocks, options), /CORE source range mismatch|mechanical block count mismatch/);
    assert.equal(validateAppendStableMechanicalBlocks(source, blocks, candidates, evidence, options), true);
    const fingerprintMessages = source.messages.map((message, source_order) => ({ ...message, source_order, source_frame: "fixture-frame" }));
    const fingerprintEvidence = evidence.map((item, index) => ({ ...item, source_fingerprint: index < oldBlocks.length ? integrityHash(fingerprintMessages.slice(0, oldEnd)) : integrityHash(fingerprintMessages) }));
    assert.equal(validateAppendStableMechanicalBlocks(source, blocks, candidates, fingerprintEvidence, options, fingerprintMessages), true);
    const driftedFingerprintMessages = structuredClone(fingerprintMessages); driftedFingerprintMessages[0].text = "drifted";
    assert.throws(() => validateAppendStableMechanicalBlocks(source, blocks, candidates, fingerprintEvidence, options, driftedFingerprintMessages), /differs from canonical/);

    const reject = (mutate, pattern) => { const b = structuredClone(blocks), c = structuredClone(candidates), e = structuredClone(evidence); mutate({ blocks: b, candidates: c, evidence: e }); assert.throws(() => validateAppendStableMechanicalBlocks(source, b, c, e, options), pattern); };
    reject(({ evidence: e }) => { e[0].source_fingerprint = "0".repeat(64); }, /epoch source fingerprint mismatch/);
    reject(({ blocks: b }) => { b[oldBlocks.length].core.message_ids.shift(); b[oldBlocks.length].core.start_id = b[oldBlocks.length].core.message_ids[0]; }, /CORE omission|source order/);
    reject(({ blocks: b }) => { b[0].right_halo.message_ids.pop(); b[0].right_halo.end_id = b[0].right_halo.message_ids.at(-1) ?? null; }, /halo boundary mismatch/);
    reject(({ blocks: b }) => { b[0].block_id = "m2.block.tampered"; }, /identity binding mismatch|block identity mismatch/);
    reject(({ blocks: b }) => { b[0].processing = { ...b[0].processing, packing_version: "tampered" }; }, /packing version or block identity mismatch/);
    reject(({ evidence: e }) => { e[1].source_fingerprint = currentFingerprint; e[2].source_fingerprint = oldFingerprint; }, /reappears non-contiguously|epoch source fingerprint mismatch/);
    reject(({ evidence: e }) => { e.at(-1).source_fingerprint = oldFingerprint; }, /reappears non-contiguously|final epoch fingerprint|epoch source fingerprint mismatch/);
    reject(({ blocks: b }) => { b[1].core.message_ids[0] = b[0].core.message_ids[0]; }, /overlap|source order/);
    reject(({ blocks: b }) => { [b[0], b[1]] = [b[1], b[0]]; }, /source order|ordinal/);

    const strictBlocks = packArchiveMessages(source, options);
    assert.equal(validateMechanicalBlocks(source, strictBlocks, options), true);
  }, messages(8));
});

test("M2 formal sealing accepts allowlisted manual semantic final and seam evidence without fake model reviews", async () => {
  await withStore(async ({ canonical }) => {
    const source = archiveSource(canonical);
    const blocks = packArchiveMessages(source, options);
    const candidateProcessing = { schema_version: "m2-v1", prompt_version: "manual-final-fixture", model_version: M2_GEMINI_MODEL };
    const candidates = blocks.map((block) => createCandidateRevision(block, { segments: [{ start_id: block.core.start_id, end_id: block.core.end_id, reason: "synthetic candidate" }] }, candidateProcessing));
    const packageAllowlist = candidates.map((candidate, index) => ({
      source_object_id: source.object_id,
      package_id: `PKG-${String(index + 1).padStart(4, "0")}`,
      block_id: candidate.block_id,
      input_fingerprint: `input-${index + 1}`,
      source_fingerprint: "source-fixture",
      candidate_revision_id: candidate.revision_id,
    }));
    const manualSemanticFinals = Object.fromEntries(candidates.map((candidate, index) => {
      const identity = packageAllowlist[index];
      const artifact = createManualSemanticFinal(candidate, identity, {
        reviewer: "Sol",
        decision_document: "synthetic-final.md",
        decision_document_commit: "synthetic-commit",
        final_segments: [{ start_id: candidate.core.start_id, end_id: candidate.core.end_id, reason: "synthetic manual final" }],
        navigation: [{ start_id: candidate.core.start_id, end_id: candidate.core.end_id, navigation_labels: [`人工终审${index + 1}`], label_provenance: [{ kind: "synthetic" }] }],
      }, { allowlist: packageAllowlist, completeExchangeBoundaryAfterIds: [candidate.core.end_id] });
      return [candidate.revision_id, artifact];
    }));
    const seamAllowlist = candidates.slice(0, -1).map((candidate, index) => ({
      source_object_id: source.object_id,
      left_package_id: packageAllowlist[index].package_id,
      right_package_id: packageAllowlist[index + 1].package_id,
      left_block_id: candidate.block_id,
      right_block_id: candidates[index + 1].block_id,
      left_candidate_revision_id: candidate.revision_id,
      right_candidate_revision_id: candidates[index + 1].revision_id,
      left_end_id: candidate.core.end_id,
      right_start_id: candidates[index + 1].core.start_id,
    }));
    const manualSemanticSeamFinals = Object.fromEntries(seamAllowlist.map((identity, index) => {
      const artifact = createManualSemanticSeamFinal(candidates[index], candidates[index + 1], identity, {
        reviewer: "Sol",
        decision: index === 0 ? "MERGE_ACROSS_BLOCK" : "KEEP_SPLIT",
        decision_document: "synthetic-final.md",
        decision_document_commit: "synthetic-commit",
      }, { allowlist: seamAllowlist });
      return [`${candidates[index].revision_id}:${candidates[index + 1].revision_id}`, artifact];
    }));
    const handoff = assertSealable({
      source,
      blocks,
      candidates,
      reviews: candidates.map(() => null),
      seams: candidates.slice(0, -1).map(() => null),
      operation: { status: "completed", result_ref: source.object_id },
      packingOptions: options,
      manualSemanticFinals,
      manualSemanticSeamFinals,
      manualFinalAllowlist: { packages: packageAllowlist, seams: seamAllowlist },
    });
    assert.equal(handoff.state, "SEALED");
    assert.equal(handoff.semantic_final_artifact_ids.length, 3);
    assert.equal(handoff.semantic_seam_final_artifact_ids.length, 2);
    assert.equal(handoff.segments.length, 2);
    assert.deepEqual(handoff.segments[0].navigation_labels, ["人工终审1", "人工终审2"]);
    assert.deepEqual(handoff.seam_ids, [null, null]);
  });
});

test("M2 reviewer-unavailable manual scope is explicit, allowlisted and leaves historical scope stable", () => {
  const candidate = (suffix, ids) => ({ revision_id: `revision-${suffix}`, block_id: `block-${suffix}`, core: { start_id: ids[0], end_id: ids.at(-1), message_ids: ids }, segments: [{ start_id: ids[0], end_id: ids.at(-1), reason: "fixture" }] });
  const left = candidate("70", ["m01", "m02"]), right = candidate("71", ["m03", "m04"]);
  const identity = { source_object_id: "source-fixture", package_id: "PKG-0070", block_id: left.block_id, input_fingerprint: "input-70", source_fingerprint: "source-fingerprint", candidate_revision_id: left.revision_id };
  const scopedIdentity = { ...identity, scope_id: MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE };
  const input = { reviewer: "Sol", decision_document: "reviewer-unavailable.md", decision_document_commit: "fixture-commit", final_segments: left.segments, navigation: left.segments.map((segment) => ({ start_id: segment.start_id, end_id: segment.end_id, navigation_labels: ["人工闭合"], label_provenance: [{ kind: "supplemental_grok_navigation" }] })) };
  const historical = createManualSemanticFinal(left, identity, input, { allowlist: [identity], completeExchangeBoundaryAfterIds: [left.core.end_id] });
  assert.equal(historical.scope_id, MANUAL_SEMANTIC_FINAL_SCOPE);
  assert.doesNotThrow(() => validateManualSemanticFinal(historical, left, identity, { allowlist: [identity], completeExchangeBoundaryAfterIds: [left.core.end_id] }));
  const scoped = createManualSemanticFinal(left, identity, input, { allowlist: [scopedIdentity], completeExchangeBoundaryAfterIds: [left.core.end_id] });
  assert.equal(scoped.scope_id, MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE);
  assert.throws(() => validateManualSemanticFinal(scoped, left, identity, { allowlist: [identity], completeExchangeBoundaryAfterIds: [left.core.end_id] }), /differs from validated content/);
  assert.throws(() => createManualSemanticFinal(left, identity, input, { allowlist: [{ ...identity, scope_id: "unknown-scope" }], completeExchangeBoundaryAfterIds: [left.core.end_id] }), /scope is not supported/);
  const seamIdentity = { source_object_id: "source-fixture", left_package_id: "PKG-0070", right_package_id: "PKG-0071", left_block_id: left.block_id, right_block_id: right.block_id, left_candidate_revision_id: left.revision_id, right_candidate_revision_id: right.revision_id, left_end_id: left.core.end_id, right_start_id: right.core.start_id };
  const scopedSeamIdentity = { ...seamIdentity, scope_id: MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE };
  const seam = createManualSemanticSeamFinal(left, right, seamIdentity, { reviewer: "Sol", decision: "MERGE_ACROSS_BLOCK", decision_document: "reviewer-unavailable.md", decision_document_commit: "fixture-commit" }, { allowlist: [scopedSeamIdentity] });
  assert.equal(seam.scope_id, MANUAL_SEMANTIC_REVIEWER_UNAVAILABLE_SCOPE);
  assert.doesNotThrow(() => validateManualSemanticSeamFinal(seam, left, right, seamIdentity, { allowlist: [scopedSeamIdentity] }));
});

test("M2 pipeline resumes unresolved seams with persisted resolution artifacts", async () => {
  await withStore(async ({ store }) => {
    const pipeline = new M2ArchivePipeline({ store, ...fakeAdapters({ seam: "NEEDS_REVIEW" }), packing: options });
    const pending = await pipeline.run("archive.synthetic.m2");
    assert.equal(pending.state, "NEEDS_REVIEW");
    const resolutions = { seams: {} };
    for (const seamId of pending.seam_ids) {
      const artifact = await store.readDerived("seam_artifact", seamId);
      resolutions.seams[seamId] = createSeamResolution(artifact.payload, { reviewer: "Sol", reason: "人工确认保留跨块边界", decision: "KEEP_SPLIT" });
    }
    const final = await pipeline.run("archive.synthetic.m2", { resolutions });
    assert.equal(final.state, "SEALED");
    assert.equal(final.handoff.resolution_ids.length, 2);
    for (const resolution of Object.values(resolutions.seams)) assert.equal((await store.readDerived("archive_resolution", resolution.resolution_id)).payload.decision, "KEEP_SPLIT");
    assert.equal((await store.readDerived("seam_artifact", pending.seam_ids[0])).payload.decision, "NEEDS_REVIEW");
  });
});
