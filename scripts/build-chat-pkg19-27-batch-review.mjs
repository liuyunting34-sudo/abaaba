import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const resultPath = path.join(repo, "docs", "memory", "Chat_PKG0019-0027_batch_observation_manifest_20260929.json");
const parts = [
  { local: "Sol_Chat_PKG-0019-0024_FLAGGED_review_manifest.json", repo: "Chat_PKG0019-0024_FLAGGED_review_manifest_20260929.json", packages: ["PKG-0019", "PKG-0020", "PKG-0021", "PKG-0024"], cuts: 11 },
  { local: "Sol_Chat_PKG-0026_FLAGGED_review_manifest.json", repo: "Chat_PKG0026_FLAGGED_review_manifest_20260929.json", packages: ["PKG-0026"], cuts: 11 },
  { local: "Sol_Chat_PKG-0027_FLAGGED_review_manifest.json", repo: "Chat_PKG0027_FLAGGED_review_manifest_20260929.json", packages: ["PKG-0027"], cuts: 7 },
];

function fail(message) { throw new Error(message); }
function checked(raw, name) {
  const record = JSON.parse(raw), { integrity, ...body } = record;
  if (integrity !== integrityHash(body)) fail(`${name} integrity check failed`);
  return record;
}

const state = checked(await readFile(path.join(queueRoot, "state.json"), "utf8"), "queue state");
const packageIds = Array.from({ length: 9 }, (_, index) => `PKG-${String(index + 19).padStart(4, "0")}`);
const packages = packageIds.map((packageId) => state.packages.find((item) => item.package_id === packageId));
if (packages.some((pkg) => !pkg?.candidate || !pkg.review || !pkg.seam)) fail("PKG-0019 through PKG-0027 are not all reviewed");
if (packages.some((pkg) => pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v4.1" || pkg.versions.glm_review_prompt !== "m2-manual-glm-v3" || pkg.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill || pkg.versions.gemini_skill_sha256 !== NIGHTG_ANTIGRAVITY_RULES.skill_sha256)) fail("batch package identity mismatch");
if (packages.some((pkg) => pkg.attempts.length !== 2 || pkg.attempts.some((attempt) => !attempt.valid || (attempt.warnings ?? []).length))) fail("batch contains a failed or warning-bearing model attempt");
const expectedReviews = ["FLAGGED", "FLAGGED", "FLAGGED", "PASS", "PASS", "FLAGGED", "PASS", "FLAGGED", "FLAGGED"];
if (packages.map((pkg) => pkg.review.boundary_review).join(",") !== expectedReviews.join(",")) fail("unexpected PASS / FLAGGED distribution");
if (packages.some((pkg) => pkg.seam.decision !== "MERGE_ACROSS_BLOCK" || pkg.seam.review_basis.glm.signal_context.conflicts.length)) fail("unexpected seam result");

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

const reviewParts = [];
for (const part of parts) {
  const localPath = path.join(repo, ".local", "chat-v2-20260928", "sol-review", part.local);
  const raw = await readFile(localPath, "utf8"), manifest = JSON.parse(raw);
  if (manifest.source_object_id !== sourceId || manifest.packages.map((item) => item.package_id).join(",") !== part.packages.join(",") || manifest.mixture_entries.reduce((sum, entry) => sum + entry.cuts.length, 0) !== part.cuts || manifest.seam_entries.length) fail(`review part mismatch: ${part.local}`);
  await writeFile(path.join(repo, "docs", "memory", part.repo), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  reviewParts.push({ packages: part.packages, suggested_cut_count: part.cuts, repo_manifest: `docs/memory/${part.repo}`, bundle: manifest.bundle });
}

const laterPackages = state.packages.filter((pkg) => Number(pkg.package_id.slice(4)) > 27);
if (laterPackages.some((pkg) => pkg.attempts.length || Object.keys(pkg.raw_outputs).length)) fail("a package after PKG-0027 already contains model work");

const result = {
  format: "nightg-chat-pkg19-pkg27-batch-observation-v1",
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
    failed_attempt_count: 0,
    warning_count: 0,
    seam_conflict_count: 0,
  },
  review_parts: reviewParts,
  later_packages: laterPackages.map((pkg) => ({ package_id: pkg.package_id, model_attempt_count: pkg.attempts.length })),
  model_calls_performed_by_evidence_build: 0,
  raw_outputs_preserved: true,
  private_text_omitted: true,
};
await writeFile(resultPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "PKG0019_0027_BATCH_REVIEW_READY", result_manifest: resultPath, batch_summary: result.batch_summary, review_parts: reviewParts, later_packages: result.later_packages }, null, 2)}\n`);
