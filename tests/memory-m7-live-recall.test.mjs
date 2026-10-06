import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { buildM3Locator } from "../src/memory/m3-locator.mjs";
import { M7_ARCHIVE_LIVE_RECALL_TOOLS, openM7ArchiveLiveRecall } from "../src/memory/m7-live-recall.mjs";

const NOW = () => new Date("2026-10-06T03:00:00.000Z");
const ALIASES = { version: "m7-live-synthetic-empty-v1", entries: [] };

async function addArchive(store, era) {
  const ids = [`${era}-synthetic-01`, `${era}-synthetic-02`];
  const provenance = { time_range: { start: "2026-10-01", end: "2026-10-02" }, source_era: era, source_type: "archive", source_range: `synthetic:${era}`, historical_read_only: true };
  const messages = ids.map((id, index) => ({ id, role: index ? "assistant" : "user", visible: true, mainline: true, source_era: era, text: index ? `${era} 合成回答` : `${era} 合成纸花标记`, visible_multimodal_text: [], attachments: [], timestamp: `2026-10-0${index + 1}T03:00:00.000Z` }));
  const canonical = await store.createCanonical({ kind: "archive_record", objectId: `archive.synthetic.${era}`, sourcePointer: `synthetic://${era}`, content: messages, provenance });
  const dependsOn = { object_id: canonical.object_id, revision: canonical.revision }, sourceRange = { canonical: provenance.source_range, start_id: ids[0], end_id: ids[1] };
  const handoffId = `m2.handoff.synthetic.${era}`, payload = { state: "SEALED", depends_on: dependsOn, source_range: sourceRange, provenance, segments: ids.map((id, index) => ({ start_id: id, end_id: id, navigation_labels: [index ? `${era} 回答` : "纸花"] })) };
  const operation = await store.beginOperation({ idempotencyKey: `m7-live:${era}`, fingerprint: handoffId });
  await store.completeOperation(operation.operation_id, handoffId);
  await store.writeDerived({ kind: "sealed_archive_handoff", artifactId: handoffId, dependsOn, sourceRange, payload, status: "SEALED", operationId: operation.operation_id });
  return buildM3Locator({ store, canonicalObjectId: canonical.object_id, sealedHandoffId: handoffId, aliases: ALIASES });
}

async function fixture(fn) {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "m7-live-recall-"));
  try {
    const project = path.join(temporary, "continuity-a"), profile = path.join(project, "state", "tools", "v04-profile"), memory = path.join(project, "data", "memory");
    await mkdir(profile, { recursive: true });
    await writeFile(path.join(profile, "profile.json"), `${JSON.stringify({ project_dir: project })}\n`, "utf8");
    const store = await M1MemoryStore.create({ allowedRoot: project, dataRoot: memory, now: NOW });
    const chat = await addArchive(store, "chat"), codex = await addArchive(store, "codex");
    await fn({ temporary, project, profile, memory, chat, codex });
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

test("M7 live Archive adapter binds only the run-local store and exposes no writes", async () => {
  await fixture(async ({ profile }) => {
    const recall = await openM7ArchiveLiveRecall({ profileDir: profile });
    assert.deepEqual(M7_ARCHIVE_LIVE_RECALL_TOOLS, ["search_archive_history", "read_archive_history_segment"]);
    assert.deepEqual(recall.describeBinding(), { source_eras: ["chat", "codex"], locator_count: 4, run_local_profile: true, run_local_store: true, canonical_fallback_count: 0, write_tool_count: 0 });
  });
});

test("M7 live Archive R1 filters Chat candidates and R3 stays bounded with one-step expansion", async () => {
  await fixture(async ({ profile }) => {
    const recall = await openM7ArchiveLiveRecall({ profileDir: profile });
    const found = await recall.search({ request_ref: "synthetic-nightg-request", query: "纸花", source_era: "chat" });
    assert.equal(found.status, "candidates");
    assert(found.candidates.length > 0);
    assert(found.candidates.every((candidate) => candidate.source_era === "chat"));
    assert.doesNotMatch(JSON.stringify(found), /合成纸花标记/);
    const initial = await recall.read({ request_ref: "synthetic-r3", locator_id: found.candidates[0].locator_id });
    assert.equal(initial.messages.length, 1);
    assert.deepEqual(initial.bounded_range, { start_id: "chat-synthetic-01", end_id: "chat-synthetic-01" });
    assert.equal(initial.historical_read_only, true);
    const expanded = await recall.read({ request_ref: "synthetic-r3-expand", range_token: initial.range_token, expansion: "expand_next" });
    assert.equal(expanded.messages.length, 2);
    assert.deepEqual(expanded.bounded_range, { start_id: "chat-synthetic-01", end_id: "chat-synthetic-02" });
  });
});

test("M7 live Archive R1 globally pages Chat and Codex with a bound deterministic cursor", async () => {
  await fixture(async ({ profile }) => {
    const recall = await openM7ArchiveLiveRecall({ profileDir: profile });
    const first = await recall.search({ request_ref: "synthetic-global-page-1", query: "纸花" });
    assert.equal(first.status, "candidates");
    assert(first.candidates.length <= 3);
    assert.equal(first.has_more, true);
    assert(first.next_cursor);
    const second = await recall.search({ request_ref: "synthetic-global-page-2", query: "纸花", cursor: first.next_cursor });
    assert.equal(second.status, "candidates");
    assert(second.candidates.length <= 3);
    assert.equal(new Set([...first.candidates, ...second.candidates].map((candidate) => candidate.locator_id)).size, first.candidates.length + second.candidates.length);
    await assert.rejects(() => recall.search({ request_ref: "changed-query", query: "回答", cursor: first.next_cursor }), /does not match/);
    await assert.rejects(() => recall.search({ request_ref: "changed-date", query: "纸花", date: "2026-10-01", cursor: first.next_cursor }), /does not match/);
    await assert.rejects(() => recall.search({ request_ref: "changed-source", query: "纸花", source_era: "chat", cursor: first.next_cursor }), /does not match/);
    recall.identityByEra.set("chat", { ...recall.identityByEra.get("chat"), index_fingerprint: "changed-synthetic-index" });
    await assert.rejects(() => recall.search({ request_ref: "changed-locator", query: "纸花", cursor: first.next_cursor }), /does not match/);
  });
});

test("M7 live Archive routing cannot masquerade as visible-history and fails closed without profile/store", async () => {
  await fixture(async ({ temporary, profile, memory }) => {
    const recall = await openM7ArchiveLiveRecall({ profileDir: profile });
    await assert.rejects(() => recall.search({ request_ref: "x", query: "纸花", source_era: "web" }), /source is unavailable/);
    await assert.rejects(() => openM7ArchiveLiveRecall({ profileDir: path.join(temporary, "missing-profile") }), /profile is missing/);
    await assert.rejects(() => openM7ArchiveLiveRecall({ profileDir: profile, memoryRoot: path.join(temporary, "outside") }), /store is missing|escapes/);
    await assert.rejects(() => recall.read({ request_ref: "x", locator_id: "vh_1_2" }), /not in the run-local store/);
    assert.equal(memory.startsWith(temporary), true);
  });
});
