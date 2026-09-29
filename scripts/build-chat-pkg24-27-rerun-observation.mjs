import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional");
const freezeRoot = path.join(repo, ".local", "chat-v2-20260928", "reruns", "PKG-0024-0027_before-rerun_2026-09-29T03-39-42-678Z");
const localReviewPath = path.join(repo, ".local", "chat-v2-20260928", "sol-review-rerun-pkg24-27", "Sol_Chat_PKG-0024-0027_FLAGGED_review_manifest.json");
const repoReviewPath = path.join(repo, "docs", "memory", "Chat_PKG0024-0027_rerun_FLAGGED_review_manifest_20260929.json");
const resultPath = path.join(repo, "docs", "memory", "Chat_PKG0024-0027_rerun_observation_manifest_20260929.json");
const packageIds = ["PKG-0024", "PKG-0025", "PKG-0026", "PKG-0027"];

function fail(message) { throw new Error(message); }
function checked(raw, name) {
  const record = JSON.parse(raw), { integrity, ...body } = record;
  if (integrity !== integrityHash(body)) fail(`${name} integrity check failed`);
  return record;
}
function find(state, packageId) {
  return state.packages.find((pkg) => pkg.package_id === packageId) ?? fail(`${packageId} is missing`);
}
function cuts(review) {
  return review?.navigation_slices?.reduce((sum, slice) => sum + slice.suggested_cuts.length, 0) ?? 0;
}
function mixtures(review) {
  return review?.navigation_slices?.filter((slice) => slice.boundary_issue === "internal_topic_mixture").length ?? 0;
}
function stage(pkg) {
  if (!pkg.candidate) return "gemini_split";
  if (!pkg.review) return "glm_review";
  if (pkg.review.boundary_review === "FLAGGED" && !pkg.resolutions?.boundary) return "needs_sol_boundary_resolution";
  if (!pkg.seam) return "waiting_previous_review";
  return "provisional-complete";
}

const state = checked(await readFile(path.join(queueRoot, "state.json"), "utf8"), "queue state");
const freeze = JSON.parse(await readFile(path.join(freezeRoot, "freeze_manifest.json"), "utf8"));
const localReview = JSON.parse(await readFile(localReviewPath, "utf8"));
const packages = packageIds.map((packageId) => find(state, packageId));

for (const pkg of packages) {
  if ((pkg.superseded_runs?.length ?? 0) !== 1) fail(`${pkg.package_id} does not contain exactly one frozen prior run`);
  const prior = pkg.superseded_runs[0];
  if (prior.attempts.length !== 2 || !prior.candidate || !prior.review) fail(`${pkg.package_id} prior run is incomplete`);
}
for (const pkg of packages.filter((pkg) => pkg.package_id !== "PKG-0026")) {
  if (pkg.attempts.length !== 2 || pkg.attempts.some((attempt) => !attempt.valid) || !pkg.candidate || !pkg.review) fail(`${pkg.package_id} rerun result is incomplete`);
}
const pkg26 = find(state, "PKG-0026");
if (pkg26.attempts.length !== 1 || pkg26.attempts[0].kind !== "gemini_split" || !pkg26.attempts[0].valid || !pkg26.candidate || pkg26.review || pkg26.raw_outputs.glm_review) fail("PKG-0026 is not at the expected GLM-pending state");
if (localReview.packages.map((pkg) => pkg.package_id).join(",") !== "PKG-0024,PKG-0025,PKG-0027") fail("local rerun review manifest package mismatch");

const records = packages.map((pkg) => {
  const prior = pkg.superseded_runs[0];
  return {
    package_id: pkg.package_id,
    input_fingerprint: pkg.input_fingerprint,
    block_id: pkg.block.block_id,
    current: {
      stage: stage(pkg), status: pkg.status,
      valid_attempt_count: pkg.attempts.filter((attempt) => attempt.valid).length,
      recorded_failed_attempt_count: pkg.attempts.filter((attempt) => !attempt.valid).length,
      attempt_kinds: pkg.attempts.map((attempt) => attempt.kind),
      candidate_revision_id: pkg.candidate?.revision_id ?? null,
      candidate_segment_count: pkg.candidate?.segments.length ?? null,
      review_id: pkg.review?.review_id ?? null,
      boundary_review: pkg.review?.boundary_review ?? null,
      internal_topic_mixture_count: mixtures(pkg.review),
      suggested_cut_count: cuts(pkg.review),
      seam_id: pkg.seam?.seam_id ?? null,
      seam_decision: pkg.seam?.decision ?? null,
    },
    frozen_prior_run: {
      boundary_review: prior.review.boundary_review,
      candidate_segment_count: prior.candidate.segments.length,
      internal_topic_mixture_count: mixtures(prior.review),
      suggested_cut_count: cuts(prior.review),
      valid_attempt_count: prior.attempts.filter((attempt) => attempt.valid).length,
    },
    external_observation: pkg.package_id === "PKG-0026" ? {
      reporter: "qingling",
      route: "bigmodel-web",
      reported_attempt_count: 3,
      outcome: "web_error_before_usable_answer",
      exact_error_text_available: false,
      submitted_to_panel: false,
      evidence_class: "user_observation",
    } : null,
  };
});

const result = {
  format: "nightg-chat-pkg24-pkg27-rerun-observation-v1",
  source_object_id: "nightg-chat-era-visible-v2",
  purpose: "distinguish one-off model behavior from package-content effects",
  frozen_prior_state: {
    local_path: path.relative(repo, freezeRoot),
    state_sha256: freeze.state_sha256,
    packages: freeze.packages.map((pkg) => pkg.package_id),
  },
  rerun_packages: records,
  completed_rerun_results: ["PKG-0024", "PKG-0025", "PKG-0027"],
  incomplete_rerun_results: ["PKG-0026"],
  completed_rerun_summary: { package_count: 3, flagged_count: 3, suggested_cut_count: 6 },
  pkg0026_state: "valid Gemini result saved; GLM result absent after three user-reported BigModel web errors",
  review_bundle: localReview.bundle,
  review_bundle_packages: localReview.packages.map((pkg) => pkg.package_id),
  raw_outputs_preserved_locally: true,
  private_text_omitted: true,
  interpretation_deferred: true,
};

await writeFile(repoReviewPath, `${JSON.stringify(localReview, null, 2)}\n`, "utf8");
await writeFile(resultPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({
  status: "PKG0024_0027_RERUN_OBSERVATION_READY",
  result_manifest: resultPath,
  review_manifest: repoReviewPath,
  completed_rerun_summary: result.completed_rerun_summary,
  pkg0026_state: result.pkg0026_state,
}, null, 2)}\n`);
