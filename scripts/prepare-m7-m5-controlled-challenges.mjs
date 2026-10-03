import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { M7_M5_CONTROLLED_CHALLENGES, M7_M5_MODE, prepareM7M5ControlledChallenge } from "../src/memory/m7-m5-controlled-challenge.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const testRoot = path.join(repo, ".local", "m7-precutover", "test-stores", "m7.build.20261003.first.005");
const dataRoot = path.join(testRoot, "runtime", "memory");
const output = path.join(repo, "docs", "memory", "M7_M5_controlled_challenge_fixture_manifest_20261004.json");
const source = {
  logical_source_id: "nightg-codex-era-visible-v1",
  archive_object_id: "provisional.nightg-codex-era-visible-v1",
  sealed_handoff_id: "m2.handoff.formal.d214fe8037163c67c3c17d28833e4b2e",
  enumerator_version: "m7-real-enumerator-v1",
  neighbor_policy: { version: "m7-real-neighbor-v1", max_messages_per_side: 1, max_primary_codepoints: 160, max_context_codepoints: 240 },
};

const store = await M1MemoryStore.create({ allowedRoot: testRoot, dataRoot });
const results = [];
for (const challenge of M7_M5_CONTROLLED_CHALLENGES.challenges) {
  const prepared = await prepareM7M5ControlledChallenge({ store, challengeId: challenge.challenge_id, logicalSourceId: source.logical_source_id, archiveObjectId: source.archive_object_id, sealedHandoffId: source.sealed_handoff_id, enumeratorVersion: source.enumerator_version, neighborPolicy: source.neighbor_policy });
  results.push({ challenge_id: challenge.challenge_id, review_unit_id: challenge.review_unit_id, selected_primary_range_id: challenge.selected_primary_range_id, selected_context_range_ids: challenge.selected_context_range_ids, source_time: challenge.source_time, approval_basis: challenge.approval_basis, candidate_id: prepared.candidate_id, bundle_fingerprint: prepared.bundle_fingerprint, archive_source: prepared.bundle.archive_source, primary_range_integrity: prepared.bundle.primary.range.content_integrity, context_range_integrities: prepared.bundle.context.map((item) => item.range.content_integrity), resolution_status: "CURRENT_SEALED_RANGE_RESOLVED" });
}

const manifest = {
  schema_version: "m7-m5-controlled-challenge-fixture-manifest-v2",
  build_id: "m7.build.20261003.first.005",
  test_only: true,
  mode: M7_M5_MODE,
  automatic_m5: false,
  private_delivery_performed: false,
  source,
  challenge_count: results.length,
  challenges: results,
  fixture_admission_contract: { test_only: true, test_stage: "M7", test_mode: M7_M5_MODE, run_id: "REQUIRED_NON_EMPTY_FROM_FROZEN_M7_RUN" },
  checks: { registry_contains_source_body: false, current_revision_revalidated: true, sealed_handoff_revalidated: true, exact_range_identity_revalidated: true, suppress_delete_stale_fail_closed: true, existing_m5_payload_contract_reused: true, orphan_claimed_recovery_tested: true, strict_test_context_admission_tested: true, audit_bound_to_run_id: true, actual_challenge_started: false },
};
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ output, challenge_count: results.length, statuses: results.map((item) => `${item.challenge_id}:${item.resolution_status}`), private_delivery_performed: false }, null, 2));
