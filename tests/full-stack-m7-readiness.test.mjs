import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createBodyFreeReadinessProfile, validateReadinessProfile } from "../src/full-stack-m7/contracts.mjs";
import { CurrentContextSnapshotAdapter } from "../src/full-stack-m7/context-snapshot.mjs";
import { runBodyFreeReadinessDryRun } from "../src/full-stack-m7/dry-run.mjs";
import { executeOwnedTeardown, initializeReadinessBundle } from "../src/full-stack-m7/lifecycle.mjs";

test("full-stack readiness profile freezes baseline, isolation, epoch, and separate attachment roots", () => {
  const profile = createBodyFreeReadinessProfile({ ownerRoot: path.resolve(os.tmpdir(), "full-stack-contract") });
  assert.equal(profile.model.name, "gpt-5.6-sol");
  assert.equal(profile.model.effort, "medium");
  assert.equal(profile.run.epoch, 1);
  assert.notEqual(profile.roots.attachments, profile.roots.dropbox);
  assert.equal(profile.permissions.official_memory_read, false);
  assert.equal(profile.permissions.canonical_fallback, 0);
  assert.throws(() => validateReadinessProfile({ ...profile, model: { ...profile.model, name: "gpt-5.6-luna" } }), /cannot be substituted/);
  assert.throws(() => validateReadinessProfile({ ...profile, run: { ...profile.run, epoch: null } }), /epoch/);
});

test("current context adapter preserves native compaction and excludes runtime-only items", () => {
  const result = new CurrentContextSnapshotAdapter().prepare({
    snapshotId: "context.synthetic.001",
    sourceThreadIdHash: "a".repeat(64),
    items: [
      { id: "u1", type: "message", role: "user", content: [{ type: "input_text", text: "synthetic" }] },
      { id: "c1", type: "compaction", encrypted_content: "synthetic" },
      { id: "d1", type: "message", role: "developer", content: [{ type: "input_text", text: "excluded" }] },
      { id: "r1", type: "reasoning", content: "excluded" },
    ],
  });
  assert.deepEqual(result.items.map((item) => item.type), ["message", "compaction"]);
  assert.equal(result.descriptor.native_compaction_count, 1);
  assert.equal(result.descriptor.fixed_n_replay, false);
  assert.equal(result.descriptor.body_included, false);
});

test("body-free full-stack readiness dry-run covers composition and stops after teardown", async () => {
  const testRoot = path.resolve("runtime", "test-tmp");
  await mkdir(testRoot, { recursive: true });
  const temporary = await mkdtemp(path.join(testRoot, "full-stack-m7-readiness-"));
  try {
    const result = await runBodyFreeReadinessDryRun({ allowedRoot: temporary, seed: "test-full-stack-readiness" });
    assert.equal(result.status, "PASS", result.error);
    assert.equal(result.evidence.recommendation, "READINESS_PASS_STOP_FOR_FORMAL_RELEASE");
    assert.equal(result.evidence.contains_private_body, false);
    for (const required of ["startup", "provider_tool_routing", "ordinary_attachment", "dropbox_separation", "send_stream", "restart_reconnect", "startup_failure_rollback", "teardown"]) {
      assert.equal(result.evidence.checks.find((entry) => entry.name === required)?.status, "PASS", required);
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("teardown keeps an owned retry marker when external cleanup is unavailable", async () => {
  const testRoot = path.resolve("runtime", "test-tmp");
  await mkdir(testRoot, { recursive: true });
  const temporary = await mkdtemp(path.join(testRoot, "full-stack-m7-teardown-retry-"));
  const profile = createBodyFreeReadinessProfile({ ownerRoot: path.join(temporary, "run"), seed: "teardown-retry" });
  try {
    await initializeReadinessBundle(profile);
    const partial = await executeOwnedTeardown({
      profile,
      evidenceDir: path.join(temporary, "evidence"),
      externalIdentities: { web_thread_id: "thread.synthetic.retry" },
    });
    assert.equal(partial.status, "PARTIAL_FAILURE");
    assert.equal(partial.content_retained, true);
    assert.equal(partial.retention_status, "RETRY_REQUIRED");
    const retried = await executeOwnedTeardown({
      profile,
      evidenceDir: path.join(temporary, "evidence"),
      externalIdentities: { web_thread_id: "thread.synthetic.retry" },
      externalCleanup: { "thread.archive": async () => {} },
    });
    assert.equal(retried.status, "PASS");
    assert.equal(retried.content_retained, false);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});
