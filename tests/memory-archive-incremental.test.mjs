import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { archiveMessageBodyChars, packArchiveMessages, renderArchiveMessageBody } from "../src/memory/m2-archive.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";
import { deriveSeamEvidence } from "../src/memory/m2-manual-files.mjs";

const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");

async function rules(parent) {
  const agentsPath = path.join(parent, "AGENTS.md"), skillPath = path.join(parent, "SKILL.md");
  await writeFile(agentsPath, "synthetic agents rule\n", "utf8");
  await writeFile(skillPath, "synthetic archive skill\n", "utf8");
  return { agents_path: agentsPath, skill_path: skillPath, agents_sha256: sha256("synthetic agents rule\n"), skill_sha256: sha256("synthetic archive skill\n") };
}

function message(id, role, text, attachmentKinds = []) {
  return { id, role, text, attachment_kinds: attachmentKinds, visible_multimodal_text: [], attachments: [], source_era: "codex", visible: true, mainline: true };
}

function copy(messages) {
  return { copy_kind: "isolated_history_copy", source_object_id: "manual-exchanges", source_date: "2026-09-28", source_era: "codex", closed_copy: false, packing_mode: "complete_exchange_manual", messages };
}

test("M2 v2 packing keeps user plus multiple assistant responses in one indivisible exchange", () => {
  const messages = [
    message("u1", "user", "一".repeat(6), ["image"]),
    message("a1", "assistant", "二".repeat(6)),
    message("a2", "assistant", "三".repeat(6)),
    message("u2", "user", "四".repeat(6)),
    message("a3", "assistant", "五".repeat(6)),
  ];
  const source = { object_id: "source", revision: 1, provenance: { source_range: "source" }, messages };
  const blocks = packArchiveMessages(source, { target_body_chars: 10, halo_body_chars: 5, packing_version: "test-v2", boundary_mode: "complete_exchange" });
  assert.deepEqual(blocks.map((block) => block.core.message_ids), [["u1", "a1", "a2"], ["u2", "a3"]]);
  assert.deepEqual(blocks[0].right_halo.message_ids, ["u2", "a3"]);
  assert.deepEqual(blocks[1].left_halo.message_ids, ["u1", "a1", "a2"]);
  assert.equal(renderArchiveMessageBody(messages[0]), `[图片]\n${"一".repeat(6)}`);
  assert.equal(archiveMessageBodyChars(messages[0]), 11);
});

test("M2 v2 halo stops after the first whole exchange that reaches the soft target", () => {
  const messages = [
    message("u1", "user", "甲甲"), message("a1", "assistant", "乙乙"),
    message("u2", "user", "丙丙"), message("a2", "assistant", "丁丁"),
    message("u3", "user", "戊戊"), message("a3", "assistant", "己己"),
    message("u4", "user", "庚庚"), message("a4", "assistant", "辛辛"),
  ];
  const source = { object_id: "source", revision: 1, provenance: { source_range: "source" }, messages };
  const blocks = packArchiveMessages(source, { target_body_chars: 4, halo_body_chars: 5, packing_version: "test-v2", boundary_mode: "complete_exchange" });
  assert.deepEqual(blocks[0].right_halo.message_ids, ["u2", "a2", "u3", "a3"]);
  assert.deepEqual(blocks.at(-1).left_halo.message_ids, ["u2", "a2", "u3", "a3"]);
});

test("M2 manual sync pauses an unanswered trailing user and keeps released package IDs stable after append", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-manual-sync-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 50, haloBodyChars: 5, antigravityRules: await rules(parent) });
    let state = await queue.scan(copy([message("u1", "user", "问一"), message("a1", "assistant", "答一"), message("u2", "user", "等待回复")]));
    assert.equal(state.packages.length, 0);
    assert.deepEqual(state.pending_delta, { message_count: 2, exchange_count: 1, rendered_chars: 4 });
    assert.equal(state.incomplete_tail.start_id, "u2");
    state = await queue.syncIncremental();
    assert.deepEqual(state.packages.map((pkg) => pkg.package_id), ["PKG-0001"]);
    assert.deepEqual({ message_count: state.last_sync.message_count, exchange_count: state.last_sync.exchange_count, rendered_chars: state.last_sync.rendered_chars, generated_package_count: state.last_sync.generated_package_count, result: state.last_sync.result }, { message_count: 2, exchange_count: 1, rendered_chars: 4, generated_package_count: 1, result: "packages_generated" });
    assert.equal(state.released_count, 2);
    assert.equal(state.incomplete_tail.start_id, "u2");
    const firstFingerprint = state.packages[0].input_fingerprint;

    state = await queue.scan(copy([message("u1", "user", "问一"), message("a1", "assistant", "答一"), message("u2", "user", "等待回复"), message("a2", "assistant", "现在回复"), message("u3", "user", "问三"), message("a3", "assistant", "答三")]));
    assert.equal(state.packages.length, 1);
    assert.deepEqual(state.pending_delta, { message_count: 4, exchange_count: 2, rendered_chars: 12 });
    state = await queue.syncIncremental();
    assert.deepEqual(state.packages.map((pkg) => pkg.package_id), ["PKG-0001", "PKG-0002"]);
    assert.equal(state.packages[0].input_fingerprint, firstFingerprint);
    assert.deepEqual(state.packages[1].source_range.message_ids, ["u2", "a2", "u3", "a3"]);
    assert.equal(state.pending_delta.message_count, 0);
    state = await queue.syncIncremental();
    assert.equal(state.last_sync.result, "no_new_complete_exchange");
    assert.equal(state.packages.length, 2);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 closed manual backlog refills model slots while sparse human reviews accumulate separately", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-closed-refill-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 30, haloBodyChars: 5, antigravityRules: await rules(parent) });
    const messages = [];
    for (let i = 1; i <= 5; i++) messages.push(message(`u${i}`, "user", "问".repeat(20)), message(`a${i}`, "assistant", "答".repeat(20)));
    await queue.scan({ ...copy(messages), closed_copy: true });
    let state = await queue.syncIncremental();
    assert.deepEqual(state.packages.map((pkg) => pkg.package_id), ["PKG-0001", "PKG-0002", "PKG-0003"]);

    let pkg = await queue.package("PKG-0001");
    const identity = { sample_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id };
    pkg = await queue.submit("PKG-0001", "gemini_split", JSON.stringify({ ...identity, left_boundary_open: false, right_boundary_open: false, slices: [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id }] }));
    await queue.submit("PKG-0001", "glm_review", JSON.stringify({ ...identity, reviewer_role: "navigation_and_boundary_review", slices: pkg.candidate.segments.map((segment) => ({ start: segment.start_id, end: segment.end_id, tags: ["合成"], entities: [], anchor: null, boundary_issue: "none", suggested_cuts: [] })) }));

    state = await queue.list();
    assert.deepEqual(state.packages.map((item) => item.package_id), ["PKG-0001", "PKG-0002", "PKG-0003", "PKG-0004"]);
    assert.equal(state.in_flight, 3);
    assert.equal(state.pending_review, 0);

    pkg = await queue.package("PKG-0002");
    const secondIdentity = { sample_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id };
    pkg = await queue.submit("PKG-0002", "gemini_split", JSON.stringify({ ...secondIdentity, left_boundary_open: false, right_boundary_open: false, slices: [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id }] }));
    pkg = await queue.submit("PKG-0002", "glm_review", JSON.stringify({ ...secondIdentity, reviewer_role: "navigation_and_boundary_review", slices: pkg.candidate.segments.map((segment) => ({ start: segment.start_id, end: segment.end_id, tags: ["合成"], entities: [], anchor: null, boundary_issue: "internal_topic_mixture", suggested_cuts: [{ after: segment.start_id, reason: "topic_shift" }] })) }));
    assert.equal(pkg.stage, "needs_sol_boundary_resolution");

    state = await queue.list();
    assert.deepEqual(state.packages.map((item) => item.package_id), ["PKG-0001", "PKG-0002", "PKG-0003", "PKG-0004", "PKG-0005"]);
    assert.equal(state.in_flight, 3);
    assert.equal(state.pending_review, 1);
    assert.equal(state.pending_delta.message_count, 0);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 manual source fails closed on assistant-first and consecutive unanswered users", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-manual-invalid-"));
  try {
    const attestation = await rules(parent);
    const first = await M2ProvisionalQueue.open(path.join(parent, "first", "m2-provisional"), { antigravityRules: attestation });
    await assert.rejects(() => first.scan(copy([message("a1", "assistant", "unexpected")])), /exchange must start with user/);
    const recovered = await first.scan(copy([message("u1", "user", "question"), message("a1", "assistant", "answer")]));
    assert.equal(recovered.pending_delta.exchange_count, 1);
    const second = await M2ProvisionalQueue.open(path.join(parent, "second", "m2-provisional"), { antigravityRules: attestation });
    await assert.rejects(() => second.scan(copy([message("u1", "user", "one"), message("u2", "user", "two")])), /has no assistant response/);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 frontier seam treats a missing old right halo as unknown instead of a split vote", async () => {
  const parent = await mkdtemp(path.join(os.tmpdir(), "m2-frontier-seam-"));
  try {
    const queue = await M2ProvisionalQueue.open(path.join(parent, "m2-provisional"), { targetBodyChars: 50, haloBodyChars: 5, antigravityRules: await rules(parent) });
    const firstMessages = [message("u1", "user", "问".repeat(20)), message("a1", "assistant", "答".repeat(20))];
    await queue.scan(copy(firstMessages));
    await queue.syncIncremental();
    let pkg = await queue.package("PKG-0001");
    let identity = { sample_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id };
    pkg = await queue.submit("PKG-0001", "gemini_split", JSON.stringify({ ...identity, left_boundary_open: false, right_boundary_open: false, slices: [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id }] }));
    await queue.submit("PKG-0001", "glm_review", JSON.stringify({ ...identity, reviewer_role: "navigation_and_boundary_review", slices: [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id, tags: [], entities: [], anchor: null, boundary_issue: "none", suggested_cuts: [] }] }));
    assert.equal((await queue.package("PKG-0001")).block.right_halo.message_ids.length, 0);

    const appended = [...firstMessages, message("u2", "user", "续问".repeat(20)), message("a2", "assistant", "续答".repeat(20))];
    await queue.scan(copy(appended));
    await queue.syncIncremental();
    pkg = await queue.package("PKG-0002");
    identity = { sample_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id };
    pkg = await queue.submit("PKG-0002", "gemini_split", JSON.stringify({ ...identity, left_boundary_open: true, right_boundary_open: false, slices: [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id }] }));
    pkg = await queue.submit("PKG-0002", "glm_review", JSON.stringify({ ...identity, reviewer_role: "navigation_and_boundary_review", slices: [{ start: pkg.block.core.start_id, end: pkg.block.core.end_id, tags: [], entities: [], anchor: null, boundary_issue: "left_may_continue", suggested_cuts: [] }] }));

    assert.equal(pkg.stage, "provisional-complete");
    assert.equal(pkg.seam.decision, "MERGE_ACROSS_BLOCK");
    assert.equal(pkg.seam.review_basis.gemini.signal_context.left_has_cross_seam_right_halo, false);
    assert.equal(pkg.seam.review_basis.gemini.signal_context.right_has_cross_seam_left_halo, true);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test("M2 seam v2 treats package-internal mixture as orthogonal and preserves directional conflicts", () => {
  const candidate = (left, right) => ({ boundary: { left_open: left, right_open: right } });
  const review = (first, last = first) => ({ navigation_slices: [{ boundary_issue: first }, { boundary_issue: last }] });
  const context = { left_has_cross_seam_right_halo: true, right_has_cross_seam_left_halo: true };

  const mixture = deriveSeamEvidence(candidate(false, true), candidate(true, false), review("none", "right_may_continue"), review("internal_topic_mixture"), context);
  assert.equal(mixture.gemini.candidate, "MERGE_CANDIDATE");
  assert.equal(mixture.glm.boundary_review, "PASS");
  assert.equal(mixture.glm.signal_context.glm_votes.right, "unknown");

  const asymmetric = deriveSeamEvidence(candidate(false, false), candidate(true, false), review("none"), review("left_may_continue"), context);
  assert.equal(asymmetric.gemini.candidate, "MERGE_CANDIDATE");
  assert.equal(asymmetric.glm.boundary_review, "PASS");

  const conflict = deriveSeamEvidence(candidate(false, true), candidate(true, false), review("none", "right_may_continue"), review("none"), context);
  assert.equal(conflict.gemini.candidate, "NEEDS_REVIEW");
  assert.equal(conflict.glm.boundary_review, "FLAGGED");
  assert.deepEqual(conflict.glm.signal_context.conflicts, ["right"]);
});
