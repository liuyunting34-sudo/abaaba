import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { CurrentContextSnapshotAdapter } from "../src/full-stack-m7/context-snapshot.mjs";
import { createReadinessComposition } from "../src/full-stack-m7/composition.mjs";
import { createBodyFreeReadinessProfile, sha256 } from "../src/full-stack-m7/contracts.mjs";
import { executeOwnedTeardown } from "../src/full-stack-m7/lifecycle.mjs";

const prepare = (items) => new CurrentContextSnapshotAdapter().prepare({ snapshotId: "context.synthetic.compaction-contract", sourceThreadIdHash: "b".repeat(64), items });

test("snapshot preserves both raw checkpoint types and hashes only final eligible items", () => {
  const items = [
    { id: "u1", type: "message", role: "user", content: [{ type: "input_text", text: "body-free fixture" }] },
    { id: "r1", type: "reasoning", summary: [] },
    { id: "d1", type: "message", role: "developer", content: [] },
    { id: "c1", type: "compaction", encrypted_content: "UNIT_FIXTURE_NOT_A_REAL_CHECKPOINT" },
    { id: "c2", type: "context_compaction", encrypted_content: "UNIT_FIXTURE_NOT_A_REAL_CHECKPOINT_2" },
    { id: "t1", type: "function_call", arguments: "{}" },
  ];
  const result = prepare(items);
  const eligible = [items[0], items[3], items[4]];
  assert.deepEqual(result.items, eligible);
  assert.equal(result.descriptor.native_compaction_count, 2);
  assert.equal(result.descriptor.ordered_item_ids_hash, sha256(["u1", "c1", "c2"]));
  assert.equal(result.descriptor.payload_hash, sha256(eligible));
  assert.equal(result.descriptor.fixed_n_replay, false);
});

test("UI contextCompaction marker is explicitly rejected instead of becoming a raw checkpoint", () => {
  assert.throws(() => prepare([{ id: "ui-marker-1", type: "contextCompaction" }]), /UI contextCompaction marker is not a raw model-visible checkpoint/);
});

test("raw optional/null checkpoint ids stay unchanged through snapshot and composition validation", async () => {
  const items = [
    { type: "compaction", encrypted_content: "UNIT_FIXTURE_NO_ID" },
    { id: null, type: "context_compaction", encrypted_content: "UNIT_FIXTURE_NULL_ID" },
  ];
  const context = prepare(items);
  assert.deepEqual(context.items, items);
  assert.equal(context.descriptor.ordered_item_ids_hash, sha256([null, null]));
  assert.equal(context.descriptor.native_compaction_count, 2);
  const parent = path.resolve("runtime", "test-tmp");
  await mkdir(parent, { recursive: true });
  const temporary = await mkdtemp(path.join(parent, "m7-raw-compaction-contract-"));
  try {
    const composition = await createReadinessComposition({
      profile: createBodyFreeReadinessProfile({ ownerRoot: path.join(temporary, "run"), seed: temporary, contextSnapshot: context.descriptor }),
      contextItems: context.items, allowBodyFreeSyntheticProviders: true,
    });
    assert.deepEqual(composition.contextItems, items);
    const receipt = await executeOwnedTeardown({ profile: composition.profile, evidenceDir: path.join(temporary, "evidence") });
    assert.equal(receipt.status, "PASS");
  } finally { await rm(temporary, { recursive: true, force: true }); }
});
