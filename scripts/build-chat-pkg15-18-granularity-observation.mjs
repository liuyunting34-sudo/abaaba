import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const localReviewManifestPath = path.join(repo, ".local", "chat-v2-20260928", "sol-review", "Sol_Chat_PKG-0016-0017_FLAGGED_review_manifest.json");
const repoReviewManifestPath = path.join(repo, "docs", "memory", "Chat_PKG0016-0017_FLAGGED_review_manifest_20260929.json");
const resultManifestPath = path.join(repo, "docs", "memory", "Chat_PKG0015-0018_granularity_observation_manifest_20260929.json");

function fail(message) { throw new Error(message); }
function checked(raw, name) {
  const record = JSON.parse(raw), { integrity, ...body } = record;
  if (integrity !== integrityHash(body)) fail(`${name} integrity check failed`);
  return record;
}

const state = checked(await readFile(path.join(queueRoot, "state.json"), "utf8"), "queue state");
const localReviewManifest = JSON.parse(await readFile(localReviewManifestPath, "utf8"));
const packageIds = ["PKG-0015", "PKG-0016", "PKG-0017", "PKG-0018"];
const packages = packageIds.map((packageId) => state.packages.find((item) => item.package_id === packageId));
if (packages.some((pkg) => !pkg?.candidate || !pkg.review || !pkg.seam)) fail("PKG-0015 through PKG-0018 are not all reviewed");
if (packages.some((pkg) => pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v4.1" || pkg.versions.glm_review_prompt !== "m2-manual-glm-v3" || pkg.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill || pkg.versions.gemini_skill_sha256 !== NIGHTG_ANTIGRAVITY_RULES.skill_sha256)) fail("observation package identity mismatch");
if (packages.some((pkg) => pkg.attempts.length !== 2 || pkg.attempts.some((attempt) => !attempt.valid || (attempt.warnings ?? []).length))) fail("observation contains a failed or warning-bearing model attempt");
if (packages.map((pkg) => pkg.review.boundary_review).join(",") !== "PASS,FLAGGED,FLAGGED,PASS") fail("unexpected PASS / FLAGGED distribution");
if (packages.some((pkg) => pkg.seam.decision !== "MERGE_ACROSS_BLOCK" || pkg.seam.review_basis.glm.signal_context.conflicts.length)) fail("unexpected seam result");
if (localReviewManifest.source_object_id !== sourceId || localReviewManifest.packages.map((item) => item.package_id).join(",") !== "PKG-0016,PKG-0017" || localReviewManifest.mixture_entries.length !== 3 || localReviewManifest.seam_entries.length !== 0) fail("FLAGGED review manifest identity mismatch");

const packageRecords = packages.map((pkg) => {
  const issues = Object.fromEntries(["none", "left_may_continue", "right_may_continue", "both_sides_may_continue", "internal_topic_mixture"].map((kind) => [kind, pkg.review.navigation_slices.filter((slice) => slice.boundary_issue === kind).length]));
  return {
    package_id: pkg.package_id,
    input_fingerprint: pkg.input_fingerprint,
    block_id: pkg.block.block_id,
    candidate_revision_id: pkg.candidate.revision_id,
    candidate_segment_count: pkg.candidate.segments.length,
    review_id: pkg.review.review_id,
    boundary_review: pkg.review.boundary_review,
    navigation_fingerprint: pkg.review.navigation_fingerprint,
    navigation_slice_count: pkg.review.navigation_slices.length,
    boundary_issue_counts: issues,
    suggested_cut_count: pkg.review.navigation_slices.reduce((sum, slice) => sum + slice.suggested_cuts.length, 0),
    seam_id: pkg.seam.seam_id,
    seam_decision: pkg.seam.decision,
    seam_conflict_count: pkg.seam.review_basis.glm.signal_context.conflicts.length,
    valid_attempt_count: pkg.attempts.filter((attempt) => attempt.valid).length,
    warning_count: pkg.attempts.flatMap((attempt) => attempt.warnings ?? []).length,
    status: pkg.status,
  };
});
const result = {
  format: "nightg-chat-pkg15-pkg18-granularity-observation-v1",
  source_object_id: sourceId,
  versions: {
    gemini_prompt: "m2-manual-gemini-v4.1",
    gemini_skill: NIGHTG_ANTIGRAVITY_RULES.skill,
    gemini_skill_sha256: NIGHTG_ANTIGRAVITY_RULES.skill_sha256,
    glm_prompt: "m2-manual-glm-v3",
    seam_prompt: "derived-from-two-step-output-v2",
  },
  packages: packageRecords,
  batch_summary: {
    package_count: packageRecords.length,
    pass_count: packageRecords.filter((pkg) => pkg.boundary_review === "PASS").length,
    flagged_count: packageRecords.filter((pkg) => pkg.boundary_review === "FLAGGED").length,
    mixture_slice_count: packageRecords.reduce((sum, pkg) => sum + pkg.boundary_issue_counts.internal_topic_mixture, 0),
    suggested_cut_count: packageRecords.reduce((sum, pkg) => sum + pkg.suggested_cut_count, 0),
    failed_attempt_count: packages.flatMap((pkg) => pkg.attempts).filter((attempt) => !attempt.valid).length,
    warning_count: packages.flatMap((pkg) => pkg.attempts).flatMap((attempt) => attempt.warnings ?? []).length,
    seam_conflict_count: packageRecords.reduce((sum, pkg) => sum + pkg.seam_conflict_count, 0),
  },
  flagged_review_bundle: localReviewManifest.bundle,
  model_calls_performed_by_evidence_build: 0,
  raw_outputs_preserved: true,
  navigation_content_omitted: true,
  private_text_omitted: true,
};

await writeFile(repoReviewManifestPath, `${JSON.stringify(localReviewManifest, null, 2)}\n`, "utf8");
await writeFile(resultManifestPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "PKG0015_0018_OBSERVATION_READY", result_manifest: resultManifestPath, review_manifest: repoReviewManifestPath, batch_summary: result.batch_summary, review_bundle: result.flagged_review_bundle }, null, 2)}\n`);
