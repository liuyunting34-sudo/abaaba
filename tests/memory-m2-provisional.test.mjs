import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";
import { parseShadowSampleTxt } from "../src/memory/m2-shadow-txt.mjs";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";
import { integrityHash } from "../src/memory/contracts.mjs";
import { inheritNavigationLabels } from "../src/memory/m2-manual-final.mjs";

function copy(count, { closed = true, text = "熊熊熊熊熊" } = {}) {
  return { copy_kind: "synthetic_fixture", source_object_id: "m2-test-copy", source_date: "2026-09-24", source_era: "codex", closed_copy: closed,
    messages: Array.from({ length: count }, (_, i) => ({ id: `m${String(i + 1).padStart(2, "0")}`, role: i % 2 ? "assistant" : "user", visible: true, mainline: true, source_era: "codex", text })) };
}
function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
async function withQueue(fn) {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-provisional-test-"));
  try { await fn(await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 10, haloBodyChars: 5, antigravityRules: await ruleFixture(parent) }), parent); }
  finally { await rm(parent, { recursive: true, force: true }); }
}
async function ruleFixture(parent) {
  const agentsPath = path.join(parent, "AGENTS.md"), skillPath = path.join(parent, "SKILL.md");
  await writeFile(agentsPath, "synthetic agents rule\n", "utf8");
  await writeFile(skillPath, "synthetic archive skill\n", "utf8");
  return { agents_path: agentsPath, skill_path: skillPath, agents_sha256: sha256("synthetic agents rule\n"), skill_sha256: sha256("synthetic archive skill\n") };
}
async function answer(queue, pkg, kind, raw) { return queue.submit(pkg, kind, JSON.stringify(raw)); }
function identity(pkg) { return { sample_id: pkg.source_object_id.replace(/^shadow-/, ""), package_id: pkg.package_id, block_id: pkg.block.block_id }; }
async function geminiAnswer(queue, id, { leftOpen = false, rightOpen = false, slices } = {}) {
  const pkg = await queue.package(id);
  return answer(queue, id, "gemini_split", { ...identity(pkg), left_boundary_open: leftOpen, right_boundary_open: rightOpen, slices: slices ?? [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id }] });
}
async function glmAnswer(queue, id, { issue = "none" } = {}) {
  const pkg = await queue.package(id);
  return answer(queue, id, "glm_review", { ...identity(pkg), reviewer_role: "navigation_and_boundary_review", slices: pkg.candidate.segments.map((segment, index) => ({ start: segment.start_id, end: segment.end_id, tags: [`合成${index + 1}`], entities: [], anchor: null, boundary_issue: issue, suggested_cuts: issue === "internal_topic_mixture" ? [{ after: segment.start_id, reason: "topic_shift" }] : [] })) });
}
async function finish(queue, id, options = {}) {
  let pkg = await queue.package(id);
  if (pkg.stage === "gemini_split") pkg = await geminiAnswer(queue, id, options);
  if (pkg.stage === "glm_review") pkg = await glmAnswer(queue, id, { issue: options.flagged ? "internal_topic_mixture" : options.issue });
  return pkg;
}
async function rewriteQueueState(queue, mutate) {
  const file = path.join(queue.root, "state.json");
  const stored = JSON.parse(await readFile(file, "utf8"));
  const { integrity: _integrity, ...body } = stored;
  mutate(body);
  await writeFile(file, `${JSON.stringify({ ...body, integrity: integrityHash(body) }, null, 2)}\n`, "utf8");
}

test("M2 provisional queue releases only three stable whole-message packages and retains tail", async () => withQueue(async (queue) => {
  let state = await queue.scan(copy(10, { closed: false }));
  assert.equal(state.in_flight, 3);
  assert.deepEqual(state.packages.map((pkg) => [pkg.source_range.start_id, pkg.source_range.end_id]), [["m01", "m02"], ["m03", "m04"], ["m05", "m06"]]);
  assert.equal(state.tail.start_id, "m07");
  const first = await queue.package("PKG-0001");
  assert.equal(first.prompt, null);
  assert.deepEqual(Object.keys(first.files).sort(), ["gemini_instruction", "original"]);
  assert.equal(first.versions.glm_mode, "extreme");
  await finish(queue, "PKG-0001");
  state = await queue.list();
  assert.equal(state.packages.length, 4);
  assert.equal(state.in_flight, 3);
  assert.equal(state.tail.start_id, "m09");
  const stored = JSON.parse(await readFile(path.join(queue.root, "state.json"), "utf8"));
  assert.equal(stored.packages[0].provisional_record.formal_archive_state, null);
  assert.equal(stored.classification, "provisional-only");
}));

test("M2 provisional scan rejects changed prefix and resumes from stable ID after append", async () => withQueue(async (queue) => {
  await queue.scan(copy(3, { closed: false }));
  const changed = copy(5, { closed: false }); changed.messages[0].text = "changed";
  await assert.rejects(() => queue.scan(changed), /source changed/);
  let state = await queue.scan(copy(5, { closed: false }));
  assert.equal(state.packages.length, 2);
  state = await queue.scan(copy(8, { closed: false }));
  assert.deepEqual(state.packages.map((pkg) => pkg.source_range.start_id), ["m01", "m03", "m05"]);
  assert.equal(state.tail.start_id, "m07");
}));

test("M2 two-step validators retain failures and require sparse human resolutions", async () => withQueue(async (queue) => {
  await queue.scan(copy(4));
  const pending = await queue.package("PKG-0001");
  await assert.rejects(() => answer(queue, "PKG-0001", "gemini_split", { ...identity(pending), left_boundary_open: false, right_boundary_open: false, slices: [] }), /slices are required/);
  let first = await finish(queue, "PKG-0001", { flagged: true });
  assert.equal(first.stage, "needs_sol_boundary_resolution");
  first = await queue.resolve("PKG-0001", { reviewer: "Sol", reason: "人工确认合成范围", decision: "ACCEPT_SEGMENTS" });
  assert.equal(first.stage, "provisional-complete");
  await geminiAnswer(queue, "PKG-0002", { leftOpen: true });
  let second = await glmAnswer(queue, "PKG-0002", { issue: "none" });
  assert.equal(second.stage, "needs_sol_seam_resolution");
  assert.equal(second.seam.review_basis.gemini.candidate, "NEEDS_REVIEW");
  second = await queue.resolve("PKG-0002", { reviewer: "Sol", reason: "人工确认跨块连续", decision: "MERGE_ACROSS_BLOCK" });
  assert.equal(second.stage, "provisional-complete");
}));

test("M2 provisional default sizing carries a 40k CORE and 5k halo at whole messages", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-provisional-size-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { antigravityRules: await ruleFixture(parent) });
    const state = await queue.scan(copy(12, { text: "熊".repeat(4_000) }));
    assert.equal(state.packages.length, 2);
    const first = await queue.package("PKG-0001");
    assert.equal(first.block.core_body_chars, 40_000);
    assert.deepEqual(first.block.right_halo.message_ids, ["m11", "m12"]);
    assert.equal(first.block.processing.halo_body_chars, 5_000);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 old shadow TXT importer preserves declared CORE, halos and human-readable upload file", async () => withQueue(async (queue) => {
  const raw = `[SAMPLE S01]\n[CORE_RANGE M000002-M000003]\n[LEFT_HALO_RANGE M000001-M000001]\n[RIGHT_HALO_RANGE M000004-M000004]\n<<< LEFT_HALO START >>>\n[SOURCE_FRAME synthetic]\n[M000001][2026-05-07T00:00:00Z][U]\nleft\n<<< LEFT_HALO END >>>\n<<< CORE START >>>\n[M000002][2026-05-07T00:01:00Z][N]\ncore one\n[M000003][2026-05-07T00:02:00Z][U]\ncore two\n<<< CORE END >>>\n<<< RIGHT_HALO START >>>\n[M000004][2026-05-07T00:03:00Z][N]\nright\n<<< RIGHT_HALO END >>>`;
  const state = await queue.scan(parseShadowSampleTxt(raw));
  assert.equal(state.packages.length, 1);
  const pkg = await queue.package("PKG-0001");
  assert.deepEqual(pkg.block.core.message_ids, ["M000002", "M000003"]);
  assert.match(pkg.instruction, /本机原始资料文件路径/);
  assert.doesNotMatch(pkg.instruction, /随本指令上传/);
  assert.match(pkg.instruction, /唯一的语义判断规则；本指令只规定本包身份和输出合同/);
  assert.match(pkg.instruction, /Antigravity Project 中的 AGENTS\.md/);
  assert.doesNotMatch(pkg.instruction, /NightG 编写/);
  assert.match(pkg.instruction, /第一个字符必须是 \{/);
  assert.doesNotMatch(pkg.instruction, /新的、持续发展的事件/);
  assert.doesNotMatch(pkg.instruction, /抽象分析转成/);
  const original = await queue.file("PKG-0001", "original");
  assert.match(original.content, /<<< LEFT_HALO START >>>/);
  assert.match(original.content, /SOURCE_FRAME:synthetic/);
  assert.match(original.content, /core one/);
  assert.match(original.content, /right/);
}));

test("M2 unstarted source-frame repair updates upload file, but model work locks source", async () => withQueue(async (queue) => {
  const first = copy(4);
  await queue.scan(first);
  const amended = structuredClone(first); amended.messages.forEach((message) => { message.source_frame = "frame-a"; });
  await queue.scan(amended);
  assert.match((await queue.file("PKG-0001", "original")).content, /SOURCE_FRAME:frame-a/);
  await finish(queue, "PKG-0001");
  const changed = structuredClone(amended); changed.messages[0].source_frame = "frame-b";
  await assert.rejects(() => queue.scan(changed), /after model work began/);
}));

test("M2 panel decodes UTF-8 after joining network chunks", async () => {
  const bytes = Buffer.from(JSON.stringify({ raw: "桥和花" }), "utf8");
  const split = bytes.indexOf(Buffer.from("桥", "utf8")) + 1;
  const request = Readable.from([bytes.subarray(0, split), bytes.subarray(split)]);
  request.headers = { "content-type": "application/json" };
  assert.deepEqual(await readJsonBody(request), { raw: "桥和花" });
});

test("M2 retains an Antigravity capacity notice while accepting following thin JSON", async () => withQueue(async (queue) => {
  await queue.scan(copy(2));
  const pkg = await queue.package("PKG-0001");
  const body = JSON.stringify({ ...identity(pkg), left_boundary_open: false, right_boundary_open: false, slices: [{ start: "m01", end: "m02" }] });
  const raw = `Error: API error (attempt 1): UNAVAILABLE (code 503): No capacity available for model gemini-3.8-flash-high on the server (Error ID: synthetic)\n\nViewed SKILL.md:1-107\n\n${body}`;
  const accepted = await queue.submit("PKG-0001", "gemini_split", raw);
  assert.equal(accepted.stage, "glm_review");
  assert.equal(accepted.raw_outputs.gemini_split, raw);
  assert.deepEqual(accepted.accepted_projection.gemini_split.warnings, ["antigravity_prior_attempt_503"]);
}));

test("M2 manual files finish one package in exactly one Gemini and one GLM interaction", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-two-step-test-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 20_000, haloBodyChars: 1_000, antigravityRules: await ruleFixture(parent) });
    const input = copy(4, { text: "熊".repeat(3_000) }); input.copy_kind = "isolated_history_copy";
    await queue.scan(input);
    let pkg = await geminiAnswer(queue, "PKG-0001", { slices: [{ start: "m01", end: "m02" }, { start: "m03", end: "m04" }] });
    assert.equal(pkg.stage, "glm_review");
    assert.match(pkg.instruction, /本条对话指令/);
    assert.doesNotMatch(pkg.instruction, /本指令文件/);
    assert.deepEqual(Object.keys(pkg.files).sort(), ["gemini_instruction", "gemini_result", "glm_instruction", "original"]);
    const original = await queue.file("PKG-0001", "original");
    assert.equal(original.fingerprint, (await queue.file("PKG-0001", "original")).fingerprint);
    await assert.rejects(() => answer(queue, "PKG-0001", "glm_review", { ...identity(pkg), reviewer_role: "navigation_and_boundary_review", slices: [{ start: "m01", end: "m04", tags: [], entities: [], anchor: null, boundary_issue: "none" }] }), /match every frozen/);
    pkg = await glmAnswer(queue, "PKG-0001");
    assert.equal(pkg.stage, "provisional-complete");
    assert.deepEqual(pkg.review.labels.map((item) => item.label), ["合成1", "合成2"]);
    assert.equal(pkg.review.navigation_slices.length, 2);
    assert.equal(pkg.attempts.filter((attempt) => attempt.valid).length, 2);
    assert.equal(typeof pkg.raw_outputs.glm_review, "string");
    assert.equal(pkg.versions.workflow, "manual-two-step-v1");
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 exposes three GLM tasks together and reconciles adjacent seams after out-of-order returns", async () => withQueue(async (queue) => {
  await queue.scan(copy(6));
  for (const id of ["PKG-0001", "PKG-0002", "PKG-0003"]) await geminiAnswer(queue, id);
  for (const id of ["PKG-0001", "PKG-0002", "PKG-0003"]) assert.equal((await queue.package(id)).stage, "glm_review");

  let third = await glmAnswer(queue, "PKG-0003");
  assert.equal(third.stage, "waiting_previous_review");
  let second = await glmAnswer(queue, "PKG-0002");
  assert.equal(second.stage, "waiting_previous_review");
  third = await queue.package("PKG-0003");
  assert.equal(third.stage, "provisional-complete");
  assert.ok(third.seam);

  await glmAnswer(queue, "PKG-0001");
  second = await queue.package("PKG-0002");
  assert.equal(second.stage, "provisional-complete");
  assert.ok(second.seam);
  assert.deepEqual((await queue.list()).packages.map((pkg) => pkg.stage), ["provisional-complete", "provisional-complete", "provisional-complete"]);
}));

test("M2 defers a reviewed package left seam across an approved predecessor execution failure", async () => withQueue(async (queue) => {
  const input = copy(6); input.packing_mode = "closed_message_manual";
  await queue.scan(input);
  await queue.syncIncremental();
  for (const id of ["PKG-0001", "PKG-0002", "PKG-0003"]) await geminiAnswer(queue, id);
  let second = await glmAnswer(queue, "PKG-0002");
  assert.equal(second.stage, "waiting_previous_review");
  assert.equal(second.provisional_record, undefined);

  const first = await queue.package("PKG-0001");
  const deferralInput = {
    predecessor_package_id: first.package_id,
    predecessor_reason_code: "synthetic_execution_failed",
    predecessor_candidate_revision_id: first.candidate.revision_id,
    candidate_revision_id: second.candidate.revision_id,
    review_id: second.review.review_id,
    reason_code: "predecessor_execution_failed",
    reason: "Sol approved synthetic deferral",
  };
  await assert.rejects(() => queue.deferManualLeftSeam("PKG-0002", { ...deferralInput, review_id: "wrong" }), /current identity mismatch/);
  second = await queue.deferManualLeftSeam("PKG-0002", deferralInput);
  assert.equal(second.stage, "deferred_left_seam");
  assert.equal(second.status, "in-progress");
  assert.equal(second.left_seam_deferral.status, "OPEN");
  assert.equal(second.provisional_record, undefined);
  let summary = await queue.list();
  assert.equal(summary.in_flight, 2);
  assert.equal(summary.high_water.processed, null);

  const identityFields = ["predecessor_candidate_revision_id", "candidate_revision_id", "review_id"];
  for (const field of identityFields) {
    await rewriteQueueState(queue, (state) => { state.packages[1].left_seam_deferral[field] = "stale"; });
    assert.equal((await queue.package("PKG-0002")).stage, "waiting_previous_review");
    await rewriteQueueState(queue, (state) => { state.packages[1].left_seam_deferral[field] = deferralInput[field]; });
    assert.equal((await queue.package("PKG-0002")).stage, "deferred_left_seam");
  }

  await glmAnswer(queue, "PKG-0001");
  second = await queue.package("PKG-0002");
  assert.equal(second.stage, "provisional-complete");
  assert.equal(second.left_seam_deferral.status, "RESOLVED");
  assert.equal(second.left_seam_deferral.seam_id, second.seam.seam_id);
  assert.ok(second.provisional_record);
  summary = await queue.list();
  assert.equal(summary.high_water.processed, second.source_range.end_id);
}));

test("M2 deferred left seam resumes at Sol seam review when derived evidence is flagged", async () => withQueue(async (queue) => {
  const input = copy(4); input.packing_mode = "closed_message_manual";
  await queue.scan(input);
  await queue.syncIncremental();
  const first = await geminiAnswer(queue, "PKG-0001");
  await geminiAnswer(queue, "PKG-0002", { leftOpen: true });
  let second = await glmAnswer(queue, "PKG-0002");
  assert.equal(second.stage, "waiting_previous_review");
  second = await queue.deferManualLeftSeam("PKG-0002", {
    predecessor_package_id: first.package_id,
    predecessor_reason_code: "synthetic_execution_failed",
    predecessor_candidate_revision_id: first.candidate.revision_id,
    candidate_revision_id: second.candidate.revision_id,
    review_id: second.review.review_id,
    reason_code: "predecessor_execution_failed",
    reason: "Sol approved synthetic deferral",
  });
  assert.equal(second.stage, "deferred_left_seam");
  await glmAnswer(queue, "PKG-0001");
  second = await queue.package("PKG-0002");
  assert.equal(second.left_seam_deferral.status, "RESOLVED");
  assert.equal(second.stage, "needs_sol_seam_resolution");
  assert.equal(second.status, "in-progress");
  assert.equal(second.provisional_record, undefined);
}));

test("M2 GLM thin contract enforces counts and per-item character limits", async () => withQueue(async (queue) => {
  await queue.scan(copy(2));
  const pkg = await geminiAnswer(queue, "PKG-0001");
  const submitSlice = (overrides) => answer(queue, "PKG-0001", "glm_review", {
    ...identity(pkg), reviewer_role: "navigation_and_boundary_review", slices: [{
      start: "m01", end: "m02", tags: [], entities: [], anchor: null, boundary_issue: "none", suggested_cuts: [], ...overrides,
    }],
  });
  await assert.rejects(() => submitSlice({ tags: ["一", "二", "三", "四"] }), /at most 3/);
  await assert.rejects(() => submitSlice({ tags: ["字".repeat(17)] }), /at most 16 characters/);
  await assert.rejects(() => submitSlice({ entities: ["一", "二", "三", "四", "五"] }), /at most 4/);
  await assert.rejects(() => submitSlice({ entities: ["字".repeat(33)] }), /at most 32 characters/);
  await assert.rejects(() => submitSlice({ anchor: "字".repeat(49) }), /at most 48 characters/);
  const accepted = await submitSlice({ tags: ["字".repeat(16), "二", "三"], entities: ["字".repeat(32), "二", "三", "四"], anchor: "字".repeat(48) });
  assert.equal(accepted.stage, "provisional-complete");
}));

test("M2 records internal-mixture cut suggestions as review evidence without changing candidate", async () => withQueue(async (queue) => {
  await queue.scan(copy(4));
  const pkg = await geminiAnswer(queue, "PKG-0001");
  const submitSlice = (boundary_issue, suggested_cuts) => answer(queue, "PKG-0001", "glm_review", {
    ...identity(pkg), reviewer_role: "navigation_and_boundary_review", slices: [{
      start: "m01", end: "m02", tags: [], entities: [], anchor: null, boundary_issue, suggested_cuts,
    }],
  });
  await assert.rejects(() => submitSlice("internal_topic_mixture", []), /requires at least one/);
  await assert.rejects(() => submitSlice("none", [{ after: "m01", reason: "topic_shift" }]), /require internal_topic_mixture/);
  await assert.rejects(() => submitSlice("internal_topic_mixture", [{ after: "m02", reason: "topic_shift" }]), /strictly inside/);
  const accepted = await submitSlice("internal_topic_mixture", [{ after: "m01", reason: "topic_shift" }]);
  assert.equal(accepted.stage, "needs_sol_boundary_resolution");
  assert.deepEqual(accepted.candidate.segments.map(({ start_id, end_id }) => [start_id, end_id]), [["m01", "m02"]]);
  assert.deepEqual(accepted.review.navigation_slices[0].suggested_cuts, [{ after_id: "m01", reason: "topic_shift" }]);
}));

test("M2 fails closed when attested Antigravity rules are missing or change", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-rule-attestation-"));
  try {
    const rules = await ruleFixture(parent);
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { antigravityRules: rules });
    const state = await queue.scan(copy(2));
    const pkg = await queue.package("PKG-0001");
    assert.equal(pkg.versions.gemini_agents_sha256, rules.agents_sha256);
    await writeFile(rules.skill_path, "changed skill\n", "utf8");
    await assert.rejects(() => queue.package("PKG-0001"), /skill rule hash mismatch/);
    assert.equal(state.packages.length, 1);
    await assert.rejects(() => M2ProvisionalQueue.open(path.join(parent, "other", "m2-provisional"), { antigravityRules: { ...rules, agents_path: path.join(parent, "missing.md") } }), /agents rule file is unavailable/);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 stale packages require restart before use under a newly attested rule version", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-package-rule-version-"));
  try {
    const root = path.join(parent, "m2-provisional");
    const rulesV1 = await ruleFixture(parent);
    const queueV1 = await M2ProvisionalQueue.open(root, { antigravityRules: rulesV1 });
    await queueV1.scan(copy(2));
    const old = await queueV1.package("PKG-0001");

    await writeFile(rulesV1.skill_path, "synthetic archive skill v2\n", "utf8");
    const rulesV2 = { ...rulesV1, skill: "nightg-archive-semantic-split-v2", skill_sha256: sha256("synthetic archive skill v2\n") };
    const queueV2 = await M2ProvisionalQueue.open(root, { antigravityRules: rulesV2 });
    await assert.rejects(() => queueV2.package("PKG-0001"), /package rule version stale; restart required/);
    await assert.rejects(() => queueV2.file("PKG-0001", "original"), /package rule version stale; restart required/);
    await assert.rejects(() => queueV2.submit("PKG-0001", "gemini_split", "{}"), /package rule version stale; restart required/);
    await assert.rejects(() => queueV2.resolve("PKG-0001", { reviewer: "Sol", reason: "stale", decision: "ACCEPT_SEGMENTS" }), /package rule version stale; restart required/);

    const restarted = await queueV2.restartPackage("PKG-0001", "attested rule upgrade");
    assert.equal(restarted.stage, "gemini_split");
    assert.equal(restarted.versions.gemini_skill, rulesV2.skill);
    assert.equal(restarted.versions.gemini_skill_sha256, rulesV2.skill_sha256);
    assert.equal(restarted.superseded_runs[0].versions.gemini_skill_sha256, old.versions.gemini_skill_sha256);
    assert.equal((await queueV2.file("PKG-0001", "original")).filename, "PKG-0001_原始资料.txt");
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 can supersede a completed accepted boundary with 17 reviewed segments without overwriting evidence", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-boundary-supersession-"));
  try {
    const root = path.join(parent, "m2-provisional"), rules = await ruleFixture(parent);
    const queue = await M2ProvisionalQueue.open(root, { targetBodyChars: 1_000, haloBodyChars: 5, antigravityRules: rules });
    await queue.scan(copy(34));
    await assert.rejects(() => queue.supersedeBoundaryResolution("PKG-0001", {}), /provisional-complete/);
    await geminiAnswer(queue, "PKG-0001");
    let pkg = await glmAnswer(queue, "PKG-0001", { issue: "internal_topic_mixture" });
    pkg = await queue.resolve("PKG-0001", { reviewer: "Sol", reason: "accept first candidate", decision: "ACCEPT_SEGMENTS" });
    const oldResolution = structuredClone(pkg.resolutions.boundary);
    const originalEvidence = { candidate: structuredClone(pkg.candidate), review: structuredClone(pkg.review), raw_outputs: structuredClone(pkg.raw_outputs) };
    const segments = Array.from({ length: 17 }, (_, index) => ({ start_id: `m${String(index * 2 + 1).padStart(2, "0")}`, end_id: `m${String(index * 2 + 2).padStart(2, "0")}`, reason: `reviewed segment ${index + 1}` }));
    const labels = segments.map((segment, index) => ({ start_id: segment.start_id, end_id: segment.end_id, label: `薄标签${index + 1}` }));
    await assert.rejects(() => queue.supersedeBoundaryResolution("PKG-0001", { reviewer: "NightG", reason: "invalid decision", decision: "ACCEPT_SEGMENTS" }), /requires REPLACE_SEGMENTS/);
    pkg = await queue.supersedeBoundaryResolution("PKG-0001", { reviewer: "NightG", reason: "17 segment manual semantic review", decision: "REPLACE_SEGMENTS", segments, labels });
    assert.equal(pkg.status, "provisional-complete");
    assert.equal(pkg.resolutions.boundary.decision, "REPLACE_SEGMENTS");
    assert.equal(pkg.resolutions.boundary.segments.length, 17);
    assert.equal(pkg.resolutions.boundary.supersedes_resolution_id, oldResolution.resolution_id);
    assert.deepEqual(pkg.superseded_resolutions[0], { ...oldResolution, superseded_by_resolution_id: pkg.resolutions.boundary.resolution_id, superseded_at: pkg.superseded_resolutions[0].superseded_at, supersession_reason: "17 segment manual semantic review" });
    assert.deepEqual({ candidate: pkg.candidate, review: pkg.review, raw_outputs: pkg.raw_outputs }, originalEvidence);
    assert.deepEqual(pkg.provisional_record.active_resolution_ids, [pkg.resolutions.boundary.resolution_id]);
    assert.deepEqual(pkg.provisional_record.superseded_resolution_ids, [oldResolution.resolution_id]);
    assert.deepEqual(pkg.provisional_record.resolution_ids, pkg.provisional_record.active_resolution_ids);

    await writeFile(rules.skill_path, "synthetic archive skill v2\n", "utf8");
    const queueV2 = await M2ProvisionalQueue.open(root, { antigravityRules: { ...rules, skill_sha256: sha256("synthetic archive skill v2\n") } });
    await assert.rejects(() => queueV2.supersedeBoundaryResolution("PKG-0001", { reviewer: "NightG", reason: "stale", decision: "REPLACE_SEGMENTS", segments, labels }), /package rule version stale; restart required/);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 permits sparse REPLACE_SEGMENTS audit on a completed PASS package without inventing a flag", async () => withQueue(async (queue, parent) => {
  await queue.scan(copy(2));
  await geminiAnswer(queue, "PKG-0001");
  let pkg = await glmAnswer(queue, "PKG-0001");
  assert.equal(pkg.review.boundary_review, "PASS");
  assert.equal(pkg.status, "provisional-complete");
  assert.equal(pkg.resolutions.boundary, null);
  const originalEvidence = { candidate: structuredClone(pkg.candidate), review: structuredClone(pkg.review), raw_outputs: structuredClone(pkg.raw_outputs) };
  const segments = [
    { start_id: "m01", end_id: "m01", reason: "manual audit topic one" },
    { start_id: "m02", end_id: "m02", reason: "manual audit topic two" },
  ];
  const labels = [
    { start_id: "m01", end_id: "m01", label: "主题一" },
    { start_id: "m02", end_id: "m02", label: "主题二" },
  ];
  await assert.rejects(() => queue.supersedeBoundaryResolution("PKG-0001", { reviewer: "NightG", reason: "PASS audit", decision: "ACCEPT_SEGMENTS" }), /requires REPLACE_SEGMENTS/);
  pkg = await queue.supersedeBoundaryResolution("PKG-0001", { reviewer: "NightG", reason: "PASS audit found mixed topics", decision: "REPLACE_SEGMENTS", segments, labels });
  assert.equal(pkg.review.boundary_review, "PASS");
  assert.equal(pkg.resolutions.boundary.decision, "REPLACE_SEGMENTS");
  assert.deepEqual(pkg.resolutions.boundary.segments, segments);
  assert.deepEqual(pkg.resolutions.boundary.labels, labels);
  assert.equal(pkg.resolutions.boundary.supersedes_resolution_id, undefined);
  assert.deepEqual(pkg.superseded_resolutions ?? [], []);
  assert.deepEqual({ candidate: pkg.candidate, review: pkg.review, raw_outputs: pkg.raw_outputs }, originalEvidence);
  assert.deepEqual(pkg.provisional_record.resolution_ids, [pkg.resolutions.boundary.resolution_id]);
  assert.deepEqual(pkg.provisional_record.active_resolution_ids, [pkg.resolutions.boundary.resolution_id]);
  assert.deepEqual(pkg.provisional_record.superseded_resolution_ids, []);

  const skillPath = path.join(parent, "SKILL.md");
  await writeFile(skillPath, "synthetic archive skill v2\n", "utf8");
  const staleQueue = await M2ProvisionalQueue.open(queue.root, { antigravityRules: {
    agents_path: path.join(parent, "AGENTS.md"), skill_path: skillPath,
    agents_sha256: sha256("synthetic agents rule\n"), skill_sha256: sha256("synthetic archive skill v2\n"),
  } });
  await assert.rejects(() => staleQueue.supersedeBoundaryResolution("PKG-0001", { reviewer: "NightG", reason: "stale", decision: "REPLACE_SEGMENTS", segments, labels }), /package rule version stale; restart required/);
}));

test("M2 restart preserves superseded evidence and requires an explicit override when later model work exists", async () => withQueue(async (queue) => {
  await queue.scan(copy(4));
  await geminiAnswer(queue, "PKG-0001");
  await geminiAnswer(queue, "PKG-0002");
  await assert.rejects(() => queue.restartPackage("PKG-0001", "failed packet experiment"), /later package model work/);
  const restarted = await queue.restartPackage("PKG-0001", "failed packet experiment", { allowLaterWork: true });
  assert.equal(restarted.stage, "gemini_split");
  assert.equal(restarted.attempts.length, 0);
  assert.equal(restarted.superseded_runs.length, 1);
  assert.equal(typeof restarted.superseded_runs[0].raw_outputs.gemini_split, "string");
  assert.equal((await queue.package("PKG-0002")).stage, "glm_review");
}));

test("M2 holds untouched old-prompt packages until explicit canary release", async () => withQueue(async (queue) => {
  await queue.scan(copy(2));
  const statePath = path.join(queue.root, "state.json"), stored = JSON.parse(await readFile(statePath, "utf8"));
  const { integrity, ...state } = stored;
  state.packages[0].versions.gemini_split_prompt = "m2-manual-gemini-v1";
  state.packages[0].versions.glm_review_prompt = "m2-manual-glm-v2";
  await writeFile(statePath, `${JSON.stringify({ ...state, integrity: integrityHash(state) }, null, 2)}\n`, "utf8");

  assert.equal((await queue.list()).packages[0].stage, "awaiting_canary_release");
  const held = await queue.package("PKG-0001");
  assert.equal(held.stage, "awaiting_canary_release");
  assert.equal(held.output_kind, null);
  assert.equal(held.instruction, null);
  await assert.rejects(() => queue.file("PKG-0001", "original"), /waiting for explicit canary release/);

  const released = await queue.restartPackage("PKG-0001", "single-package canary release");
  assert.equal(released.stage, "gemini_split");
  assert.equal(released.versions.gemini_split_prompt, "m2-manual-gemini-v4.1");
  assert.equal(released.versions.glm_review_prompt, "m2-manual-glm-v3");
}));

test("M2 manual semantic final is allowlisted, exchange-safe, labeled and provenance-explicit", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-manual-final-"));
  try {
    const root = path.join(parent, "m2-provisional"), rules = await ruleFixture(parent);
    const initial = await M2ProvisionalQueue.open(root, { targetBodyChars: 10, haloBodyChars: 5, antigravityRules: rules });
    await initial.scan(copy(2));
    const candidatePkg = await geminiAnswer(initial, "PKG-0001");
    const packageIdentity = { source_object_id: candidatePkg.source_object_id, package_id: candidatePkg.package_id, block_id: candidatePkg.block.block_id, input_fingerprint: candidatePkg.input_fingerprint, source_fingerprint: candidatePkg.source_fingerprint, candidate_revision_id: candidatePkg.candidate.revision_id };
    const input = { reviewer: "Sol", decision_document: "synthetic-final.md", decision_document_commit: "synthetic-commit", final_segments: [{ start_id: "m01", end_id: "m02", reason: "synthetic manual final" }], navigation: [{ start_id: "m01", end_id: "m02", navigation_labels: ["合成终审"], label_provenance: [{ kind: "synthetic" }] }] };
    await assert.rejects(() => initial.applyManualSemanticFinal("PKG-0001", input), /not allowlisted/);
    const queue = await M2ProvisionalQueue.open(root, { targetBodyChars: 10, haloBodyChars: 5, antigravityRules: rules, manualFinalAllowlist: { packages: [packageIdentity], seams: [] } });
    await assert.rejects(() => queue.applyManualSemanticFinal("PKG-0001", { ...input, reviewer: "NightG" }), /reviewer must be Sol/);
    await assert.rejects(() => queue.applyManualSemanticFinal("PKG-0001", { ...input, final_segments: [{ start_id: "m01", end_id: "m01" }, { start_id: "m02", end_id: "m02" }], navigation: [{ start_id: "m01", end_id: "m01", navigation_labels: ["坏切点"], label_provenance: [{ kind: "synthetic" }] }, { start_id: "m02", end_id: "m02", navigation_labels: ["回复"], label_provenance: [{ kind: "synthetic" }] }] }), /cuts a complete exchange/);
    await assert.rejects(() => queue.applyManualSemanticFinal("PKG-0001", { ...input, navigation: [{ start_id: "m01", end_id: "m02", navigation_labels: [], label_provenance: [] }] }), /requires a navigation label/);
    const before = structuredClone((await queue.package("PKG-0001")).raw_outputs);
    const pkg = await queue.applyManualSemanticFinal("PKG-0001", input);
    assert.equal(pkg.stage, "provisional-complete");
    assert.equal(pkg.review, null);
    assert.equal(pkg.manual_semantic_final.reviewer_kind, "human");
    assert.equal(pkg.provisional_record.review_id, null);
    assert.equal(pkg.provisional_record.semantic_final_kind, "manual_semantic_final");
    assert.deepEqual(pkg.raw_outputs, before);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 manual semantic seam final binds adjacent revisions and closes a waiting package", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-manual-seam-"));
  try {
    const root = path.join(parent, "m2-provisional"), rules = await ruleFixture(parent);
    const initial = await M2ProvisionalQueue.open(root, { targetBodyChars: 10, haloBodyChars: 5, antigravityRules: rules });
    await initial.scan(copy(4));
    const first = await geminiAnswer(initial, "PKG-0001"), second = await geminiAnswer(initial, "PKG-0002");
    const packageIdentity = (pkg) => ({ source_object_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id, input_fingerprint: pkg.input_fingerprint, source_fingerprint: pkg.source_fingerprint, candidate_revision_id: pkg.candidate.revision_id });
    const seamIdentity = { source_object_id: second.source_object_id, left_package_id: first.package_id, right_package_id: second.package_id, left_block_id: first.block.block_id, right_block_id: second.block.block_id, left_candidate_revision_id: first.candidate.revision_id, right_candidate_revision_id: second.candidate.revision_id, left_end_id: first.block.core.end_id, right_start_id: second.block.core.start_id };
    const allowlist = { packages: [packageIdentity(first), packageIdentity(second)], seams: [seamIdentity] };
    const queue = await M2ProvisionalQueue.open(root, { targetBodyChars: 10, haloBodyChars: 5, antigravityRules: rules, manualFinalAllowlist: allowlist });
    const finalInput = (start, end) => ({ reviewer: "Sol", decision_document: "synthetic-final.md", decision_document_commit: "synthetic-commit", final_segments: [{ start_id: start, end_id: end, reason: "synthetic manual final" }], navigation: [{ start_id: start, end_id: end, navigation_labels: ["合成终审"], label_provenance: [{ kind: "synthetic" }] }] });
    assert.equal((await queue.applyManualSemanticFinal("PKG-0001", finalInput("m01", "m02"))).stage, "provisional-complete");
    assert.equal((await queue.applyManualSemanticFinal("PKG-0002", finalInput("m03", "m04"))).stage, "waiting_manual_semantic_seam_final");
    await assert.rejects(() => queue.applyManualSemanticSeamFinal("PKG-0002", { reviewer: "NightG", decision: "MERGE_ACROSS_BLOCK", decision_document: "synthetic-final.md", decision_document_commit: "synthetic-commit" }), /reviewer must be Sol/);
    const closed = await queue.applyManualSemanticSeamFinal("PKG-0002", { reviewer: "Sol", decision: "MERGE_ACROSS_BLOCK", decision_document: "synthetic-final.md", decision_document_commit: "synthetic-commit" });
    assert.equal(closed.stage, "provisional-complete");
    assert.equal(closed.manual_semantic_seam_final.decision, "MERGE_ACROSS_BLOCK");
    assert.equal(closed.provisional_record.semantic_seam_final_artifact_id, closed.manual_semantic_seam_final.artifact_id);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 manual final labels inherit every overlapping historical GLM parent in source order", () => {
  const core = ["m01", "m02", "m03", "m04", "m05", "m06"];
  const historicalCandidate = { revision_id: "old-candidate", core: { message_ids: core }, segments: [{ start_id: "m01", end_id: "m02" }, { start_id: "m03", end_id: "m04" }, { start_id: "m05", end_id: "m06" }] };
  const historicalReview = { review_id: "old-review", candidate_revision_id: "old-candidate", labels: [{ start_id: "m01", end_id: "m02", label: "甲" }, { start_id: "m03", end_id: "m04", label: "乙" }, { start_id: "m05", end_id: "m06", label: "甲" }] };
  const inherited = inheritNavigationLabels([{ start_id: "m01", end_id: "m04" }, { start_id: "m05", end_id: "m06" }], historicalCandidate, historicalReview);
  assert.deepEqual(inherited.map((entry) => entry.navigation_labels), [["甲", "乙"], ["甲"]]);
  assert.equal(inherited[0].label_provenance.length, 2);
  assert.throws(() => inheritNavigationLabels([{ start_id: "m01", end_id: "m06" }], historicalCandidate, { ...historicalReview, labels: historicalReview.labels.slice(0, 2) }), /not mechanically valid/);
});
