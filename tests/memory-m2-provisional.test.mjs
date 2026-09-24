import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";
import { parseShadowSampleTxt } from "../src/memory/m2-shadow-txt.mjs";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";

function copy(count, { closed = true, text = "熊熊熊熊熊" } = {}) {
  return { copy_kind: "synthetic_fixture", source_object_id: "m2-test-copy", source_date: "2026-09-24", source_era: "codex", closed_copy: closed,
    messages: Array.from({ length: count }, (_, i) => ({ id: `m${String(i + 1).padStart(2, "0")}`, role: i % 2 ? "assistant" : "user", visible: true, mainline: true, source_era: "codex", text })) };
}
async function withQueue(fn) {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-provisional-test-"));
  try { await fn(await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 10, haloBodyChars: 5 }), parent); }
  finally { await rm(parent, { recursive: true, force: true }); }
}
async function answer(queue, pkg, kind, raw) { return queue.submit(pkg, kind, JSON.stringify(raw)); }
async function finish(queue, id, { flagged = false, seamFlagged = false } = {}) {
  let pkg = await queue.package(id);
  if (pkg.stage === "gemini_split") pkg = await answer(queue, id, "gemini_split", { segments: [{ start_id: pkg.block.core.start_id, end_id: pkg.block.core.end_id, reason: "synthetic topic" }] });
  if (pkg.stage === "gemini_seam") pkg = await answer(queue, id, "gemini_seam", { candidate: seamFlagged ? "NEEDS_REVIEW" : "KEEP_SPLIT_CANDIDATE", reason: "synthetic boundary" });
  if (pkg.stage === "glm_review") pkg = await answer(queue, id, "glm_review", { boundary_review: flagged ? "FLAGGED" : "PASS", labels: pkg.candidate.segments.map((segment) => ({ start_id: segment.start_id, end_id: segment.end_id, label: "合成导航" })) });
  if (pkg.stage === "glm_seam") pkg = await answer(queue, id, "glm_seam", { boundary_review: "PASS" });
  return pkg;
}

test("M2 provisional queue releases only three stable whole-message packages and retains tail", async () => withQueue(async (queue) => {
  const input = copy(10, { closed: false });
  let state = await queue.scan(input);
  assert.equal(state.in_flight, 3);
  assert.deepEqual(state.packages.map((pkg) => [pkg.source_range.start_id, pkg.source_range.end_id]), [["m01", "m02"], ["m03", "m04"], ["m05", "m06"]]);
  assert.equal(state.tail.start_id, "m07");
  assert.equal(state.tail.message_count, 4);
  const first = await queue.package("PKG-0001");
  assert.match(first.prompt, /core_ids/);
  assert.equal(first.versions.glm_mode, "extreme");
  assert.equal(first.provisional_record, undefined);
  await finish(queue, "PKG-0001");
  state = await queue.list();
  assert.equal(state.packages.length, 4);
  assert.equal(state.in_flight, 3);
  assert.equal(state.tail.start_id, "m09");
  const stored = JSON.parse(await readFile(path.join(queue.root, "state.json"), "utf8"));
  assert.equal(stored.packages[0].provisional_record.formal_archive_state, null);
  assert.equal(stored.packages[0].provisional_record.formal_locator, null);
  assert.equal(stored.classification, "provisional-only");
}));

test("M2 provisional scan rejects changed prefix and resumes from stable ID after append", async () => withQueue(async (queue) => {
  await queue.scan(copy(3, { closed: false }));
  assert.equal((await queue.list()).packages.length, 1);
  const changed = copy(5, { closed: false }); changed.messages[0].text = "changed";
  await assert.rejects(() => queue.scan(changed), /source changed/);
  let state = await queue.scan(copy(5, { closed: false }));
  assert.equal(state.packages.length, 2);
  assert.equal(state.tail.start_id, "m05");
  state = await queue.scan(copy(8, { closed: false }));
  assert.deepEqual(state.packages.map((pkg) => pkg.source_range.start_id), ["m01", "m03", "m05"]);
  assert.equal(state.tail.start_id, "m07");
  assert.equal(state.released_count, 6);
}));

test("M2 provisional validators retain failed raw output and require Sol resolutions", async () => withQueue(async (queue) => {
  await queue.scan(copy(4));
  await assert.rejects(() => queue.submit("PKG-0001", "gemini_split", '{"segments":[]}'), /semantic segments/);
  let first = await queue.package("PKG-0001");
  assert.equal(first.attempts.length, 1);
  assert.equal(first.attempts[0].valid, false);
  first = await finish(queue, "PKG-0001", { flagged: true });
  assert.equal(first.stage, "needs_sol_boundary_resolution");
  assert.equal(first.status, "in-progress");
  first = await queue.resolve("PKG-0001", { reviewer: "Sol", reason: "人工确认这个合成块的边界", decision: "ACCEPT_SEGMENTS" });
  assert.equal(first.stage, "provisional-complete");
  let second = await finish(queue, "PKG-0002", { seamFlagged: true });
  assert.equal(second.stage, "needs_sol_seam_resolution");
  second = await queue.resolve("PKG-0002", { reviewer: "Sol", reason: "两段任务连续", decision: "MERGE_ACROSS_BLOCK" });
  assert.equal(second.stage, "provisional-complete");
  assert.equal(second.seam.decision, "NEEDS_REVIEW");
  assert.equal(second.resolutions.seam.decision, "MERGE_ACROSS_BLOCK");
  assert.equal(second.raw_outputs.gemini_seam.includes("NEEDS_REVIEW"), true);
}));

test("M2 provisional default sizing carries a 40k CORE and 5k halo at whole messages", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-provisional-size-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"));
    const state = await queue.scan(copy(12, { text: "熊".repeat(4_000) }));
    assert.equal(state.packages.length, 2);
    const first = await queue.package("PKG-0001");
    assert.equal(first.block.core_body_chars, 40_000);
    assert.deepEqual(first.block.right_halo.message_ids, ["m11", "m12"]);
    assert.equal(first.block.processing.halo_body_chars, 5_000);
    assert.equal(first.block.core.message_ids.length, 10);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 old shadow TXT importer preserves declared CORE and halos without repacking them", async () => withQueue(async (queue) => {
  const raw = `[SAMPLE S01]\n[CORE_RANGE M000002-M000003]\n[LEFT_HALO_RANGE M000001-M000001]\n[RIGHT_HALO_RANGE M000004-M000004]\n<<< LEFT_HALO START >>>\n[SOURCE_FRAME synthetic]\n[M000001][2026-05-07T00:00:00Z][U]\nleft\n<<< LEFT_HALO END >>>\n<<< CORE START >>>\n[M000002][2026-05-07T00:01:00Z][N]\ncore one\n[M000003][2026-05-07T00:02:00Z][U]\ncore two\n<<< CORE END >>>\n<<< RIGHT_HALO START >>>\n[M000004][2026-05-07T00:03:00Z][N]\nright\n<<< RIGHT_HALO END >>>`;
  const sample = parseShadowSampleTxt(raw);
  assert.deepEqual(sample.regression_core.message_ids, ["M000002", "M000003"]);
  assert.equal(sample.messages.length, 4);
  const state = await queue.scan(sample);
  assert.equal(state.packages.length, 1);
  const pkg = await queue.package("PKG-0001");
  assert.deepEqual(pkg.block.core.message_ids, ["M000002", "M000003"]);
  assert.deepEqual(pkg.block.left_halo.message_ids, ["M000001"]);
  assert.deepEqual(pkg.block.right_halo.message_ids, ["M000004"]);
  assert.equal(pkg.packing_version, "m2-shadow-regression-v1");
  assert.equal(pkg.prompt.includes("left"), true);
  assert.equal(pkg.prompt.includes("right"), true);
  assert.equal(pkg.prompt.includes("source_frame"), true);
}));

test("M2 provisional unstarted source-frame repair repacks, but model work locks the source", async () => withQueue(async (queue) => {
  const first = copy(4);
  await queue.scan(first);
  const amended = structuredClone(first); amended.messages.forEach((message) => { message.source_frame = "frame-a"; });
  const repaired = await queue.scan(amended);
  assert.equal(repaired.packages.length, 2);
  assert.equal((await queue.package("PKG-0001")).prompt.includes("source_frame"), true);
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

test("M2 panel retains an Antigravity 503 attempt notice while validating the following JSON", async () => withQueue(async (queue) => {
  await queue.scan(copy(2));
  const body = JSON.stringify({ segments: [{ start_id: "m01", end_id: "m02", reason: "同一合成任务" }] });
  const raw = `Error: API error (attempt 1): UNAVAILABLE (code 503): No capacity available for model gemini-3.8-flash-high on the server (Error ID: synthetic)\n\nViewed SKILL.md:1-107\n\n${body}`;
  await assert.rejects(() => queue.submit("PKG-0001", "gemini_split", `Unexpected wrapper\n${body}`), /not valid JSON/);
  const pkg = await queue.retryLastFailed("PKG-0001").catch(() => null);
  assert.equal(pkg, null);
  const accepted = await queue.submit("PKG-0001", "gemini_split", raw);
  assert.equal(accepted.stage, "glm_review");
  assert.equal(accepted.candidate.segments.length, 1);
  assert.equal(accepted.raw_outputs.gemini_split, raw);
  assert.deepEqual(accepted.accepted_projection.gemini_split.warnings, ["antigravity_prior_attempt_503"]);
  assert.equal(accepted.attempts.at(-1).valid, true);
}));

test("M2 isolated-copy GLM web review advances in bounded packets and merges exact frozen ranges", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-glm-web-test-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 20_000, haloBodyChars: 1_000 });
    const input = copy(4, { text: "熊".repeat(3_000) });
    input.copy_kind = "isolated_history_copy";
    await queue.scan(input);
    let pkg = await answer(queue, "PKG-0001", "gemini_split", { segments: [
      { start_id: "m01", end_id: "m02", reason: "合成前段" },
      { start_id: "m03", end_id: "m04", reason: "合成后段" },
    ] });
    assert.equal(pkg.stage, "glm_review");
    assert.equal(pkg.glm_packet.total, 2);
    assert(pkg.glm_packet.prompt_chars <= 10_000);
    assert.match(pkg.prompt, /m01/);
    assert.match(pkg.prompt, /m02/);
    await assert.rejects(() => answer(queue, "PKG-0001", "glm_review", { packet_id: "wrong", boundary_review: "PASS", labels: [{ start_id: "m01", end_id: "m02", label: "前段" }] }), /packet ID/);
    pkg = await answer(queue, "PKG-0001", "glm_review", { packet_id: "P01-01", boundary_review: "PASS", labels: [{ start_id: "m01", end_id: "m02", label: "前段" }] });
    assert.equal(pkg.glm_packet.index, 2);
    assert.equal(pkg.review, null);
    assert.equal(pkg.glm_review_parts.length, 1);
    pkg = await answer(queue, "PKG-0001", "glm_review", { packet_id: "P02-02", boundary_review: "FLAGGED", labels: [{ start_id: "m03", end_id: "m04", label: "后段" }] });
    assert.equal(pkg.stage, "needs_sol_boundary_resolution");
    assert.equal(pkg.review.boundary_review, "FLAGGED");
    assert.deepEqual(pkg.review.labels.map((x) => x.label), ["前段", "后段"]);
    assert.equal(pkg.raw_outputs.glm_review.length, 2);
    assert.equal(pkg.versions.glm_review_prompt, "m2-glm-web-packets-v1");
    assert.equal(pkg.glm_review_parts.every((part) => part.prompt_fingerprint && part.raw), true);
  } finally { await rm(parent, { recursive: true, force: true }); }
});
