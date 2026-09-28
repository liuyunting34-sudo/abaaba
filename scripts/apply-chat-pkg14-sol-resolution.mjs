import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const packageId = "PKG-0014";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const reviewManifestPath = path.join(repo, "docs", "memory", "Chat_PKG0014_FLAGGED_review_manifest_20260928.json");
const resolutionManifestPath = path.join(repo, "docs", "memory", "Chat_PKG0014_resolution_manifest_20260928.json");
const decisionPath = "docs/memory/Sol_Chat_PKG0014集中裁决与Gemini偏粗停线_20260928.md";
const reason = `sol-pkg0014-concentrated-boundary-ruling-20260928 | ${decisionPath}`;
const acceptedCuts = [
  "chat:6a02c2cd-f9f0-83e8-86bb-4483e90c5f43:9049cb04-5479-4f32-8dfb-5353debdacbc",
  "chat:6a02c2cd-f9f0-83e8-86bb-4483e90c5f43:e6464789-c078-45e2-9490-4dd93644836a",
  "chat:6a02c2cd-f9f0-83e8-86bb-4483e90c5f43:574454fc-2c8f-413b-9b47-a6a459241033",
];

function fail(message) { throw new Error(message); }

if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4.1") fail("Gemini v4.1 is not the current prompt");
if (PROVISIONAL_VERSIONS.glm_review_prompt !== "m2-manual-glm-v3") fail("GLM v3 is not active");
if (NIGHTG_ANTIGRAVITY_RULES.skill !== "nightg-archive-semantic-split-granularity-v2-20260928") fail("approved granularity Skill is not active");

const reviewManifest = JSON.parse(await readFile(reviewManifestPath, "utf8"));
const expected = reviewManifest.packages.find((item) => item.package_id === packageId);
if (reviewManifest.source_object_id !== sourceId || reviewManifest.packages.length !== 1 || !expected) fail("review manifest identity is unexpected");

const queue = await M2ProvisionalQueue.open(queueRoot);
let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
if (!pkg || pkg.input_fingerprint !== expected.input_fingerprint || pkg.candidate?.revision_id !== expected.candidate_revision_id || pkg.review?.review_id !== expected.review_id) fail("PKG-0014 no longer matches frozen review evidence");
if (pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v4" || pkg.versions.glm_review_prompt !== "m2-manual-glm-v3" || pkg.versions.gemini_skill !== "nightg-archive-semantic-split-20260928") fail("PKG-0014 frozen processing identity is unexpected");
if (pkg.review.boundary_review !== "FLAGGED" || pkg.candidate.segments.length !== 4) fail("PKG-0014 is not the expected four-slice FLAGGED candidate");

const suggestedCuts = reviewManifest.mixture_entries.flatMap((entry) => entry.cuts).map((cut) => cut.after_id);
if (suggestedCuts.length !== 4 || acceptedCuts.some((id) => !suggestedCuts.includes(id))) fail("Sol cuts do not match frozen review evidence");

const coreIds = pkg.block.core.message_ids;
const positions = new Map(coreIds.map((id, index) => [id, index]));
const boundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
for (const id of acceptedCuts) {
  if (!positions.has(id)) fail(`accepted cut is outside CORE: ${id}`);
  boundaries.add(id);
}
const orderedEnds = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b));
const segments = [], labels = [];
let start = 0;
for (const end of [...orderedEnds.map((id) => positions.get(id)), coreIds.length - 1]) {
  const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
  const label = pkg.review.labels[parentIndex]?.label;
  if (parentIndex < 0 || !label) fail("replacement child cannot inherit its parent label");
  const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-pkg0014-ruling-20260928" };
  segments.push(segment);
  labels.push({ start_id: segment.start_id, end_id: segment.end_id, label });
  start = end + 1;
}
if (start !== coreIds.length || segments.length !== 7) fail("replacement coverage or segment count is wrong");

if (!pkg.resolutions.boundary) {
  pkg = await queue.resolve(packageId, { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels });
}
const resolution = pkg.resolutions.boundary;
if (resolution.decision !== "REPLACE_SEGMENTS" || resolution.reason !== reason || resolution.segments.length !== 7 || pkg.status !== "provisional-complete") fail("stored PKG-0014 resolution differs from Sol ruling");

const state = await queue.state();
const later = state.packages.filter((item) => ["PKG-0015", "PKG-0016"].includes(item.package_id));
if (later.length !== 2 || later.some((item) => item.attempts.length !== 0)) fail("PKG-0015 or PKG-0016 contains model work");

const manifest = {
  format: "nightg-chat-pkg14-resolution-manifest-v1",
  source_object_id: sourceId,
  decision_path: decisionPath,
  package: {
    package_id: packageId,
    input_fingerprint: pkg.input_fingerprint,
    block_id: pkg.block.block_id,
    frozen_gemini_prompt: pkg.versions.gemini_split_prompt,
    frozen_glm_prompt: pkg.versions.glm_review_prompt,
    candidate_revision_id: pkg.candidate.revision_id,
    review_id: pkg.review.review_id,
    resolution_id: resolution.resolution_id,
    resolution_decision: resolution.decision,
    resolved_segment_count: resolution.segments.length,
    status: pkg.status,
  },
  accepted_suggested_cut_count: 3,
  rejected_suggested_cut_count: 1,
  later_packages: later.map((item) => ({ package_id: item.package_id, model_attempt_count: item.attempts.length })),
  model_calls_performed_by_resolution: 0,
  raw_outputs_preserved: true,
  navigation_content_omitted: true,
  private_text_omitted: true,
};
await writeFile(resolutionManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "PKG0014_RESOLVED", manifest_path: resolutionManifestPath, package: manifest.package, later_packages: manifest.later_packages }, null, 2)}\n`);
