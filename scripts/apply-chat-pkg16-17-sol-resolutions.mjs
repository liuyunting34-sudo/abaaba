import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const reviewManifestPath = path.join(repo, "docs", "memory", "Chat_PKG0016-0017_FLAGGED_review_manifest_20260929.json");
const resolutionManifestPath = path.join(repo, "docs", "memory", "Chat_PKG0016-0017_resolution_manifest_20260929.json");
const decisionPath = "docs/memory/Sol_Chat_PKG0015_0018集中复核与批量审核恢复_20260929.md";
const reason = `sol-pkg0015-0018-batch-review-20260929 | ${decisionPath}`;
const rulings = new Map([
  ["PKG-0016", { acceptedCuts: ["chat:6a02c2cd-f9f0-83e8-86bb-4483e90c5f43:dcb8eca4-ed97-48e5-886a-0a850a55dafc"], expectedSegments: 7 }],
  ["PKG-0017", { acceptedCuts: ["chat:6a02c2cd-f9f0-83e8-86bb-4483e90c5f43:da3296cc-1875-490d-ac88-4a8b95b55f9e"], expectedSegments: 14 }],
]);

function fail(message) { throw new Error(message); }
function replacement(pkg, ruling, entries) {
  const coreIds = pkg.block.core.message_ids;
  const positions = new Map(coreIds.map((id, index) => [id, index]));
  const suggestedCuts = new Set(entries.flatMap((entry) => entry.cuts).map((cut) => cut.after_id));
  if (ruling.acceptedCuts.some((id) => !positions.has(id) || !suggestedCuts.has(id))) fail(`${pkg.package_id} accepted cut is absent from frozen evidence`);
  const boundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
  for (const id of ruling.acceptedCuts) boundaries.add(id);
  const orderedEnds = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b));
  const segments = [], labels = [];
  let start = 0;
  for (const end of [...orderedEnds.map((id) => positions.get(id)), coreIds.length - 1]) {
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
    const label = pkg.review.labels[parentIndex]?.label;
    if (parentIndex < 0 || !label) fail(`${pkg.package_id} replacement child cannot inherit its parent label`);
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-pkg0015-0018-batch-review-20260929" };
    segments.push(segment);
    labels.push({ start_id: segment.start_id, end_id: segment.end_id, label });
    start = end + 1;
  }
  if (start !== coreIds.length || segments.length !== ruling.expectedSegments) fail(`${pkg.package_id} replacement coverage or count is wrong`);
  return { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels };
}

if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4.1" || PROVISIONAL_VERSIONS.glm_review_prompt !== "m2-manual-glm-v3") fail("current prompt identity changed");
if (NIGHTG_ANTIGRAVITY_RULES.skill !== "nightg-archive-semantic-split-granularity-v2-20260928") fail("accepted granularity Skill is not active");

const reviewManifest = JSON.parse(await readFile(reviewManifestPath, "utf8"));
if (reviewManifest.source_object_id !== sourceId || reviewManifest.packages.length !== rulings.size) fail("review manifest identity is unexpected");
const queue = await M2ProvisionalQueue.open(queueRoot);
const resolvedPackages = [];

for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  const expected = reviewManifest.packages.find((item) => item.package_id === packageId);
  if (!pkg || !expected || pkg.input_fingerprint !== expected.input_fingerprint || pkg.candidate?.revision_id !== expected.candidate_revision_id || pkg.review?.review_id !== expected.review_id) fail(`${packageId} no longer matches frozen review evidence`);
  if (pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v4.1" || pkg.versions.glm_review_prompt !== "m2-manual-glm-v3" || pkg.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill) fail(`${packageId} processing identity is unexpected`);
  if (!pkg.resolutions.boundary) pkg = await queue.resolve(packageId, replacement(pkg, ruling, reviewManifest.mixture_entries.filter((entry) => entry.package_id === packageId)));
  const resolution = pkg.resolutions.boundary;
  if (resolution.decision !== "REPLACE_SEGMENTS" || resolution.reason !== reason || resolution.segments.length !== ruling.expectedSegments || pkg.status !== "provisional-complete") fail(`${packageId} stored resolution differs from Sol ruling`);
  resolvedPackages.push({
    package_id: packageId,
    input_fingerprint: pkg.input_fingerprint,
    block_id: pkg.block.block_id,
    candidate_revision_id: pkg.candidate.revision_id,
    review_id: pkg.review.review_id,
    resolution_id: resolution.resolution_id,
    decision: resolution.decision,
    resolved_segment_count: resolution.segments.length,
    status: pkg.status,
  });
}

const state = await queue.state();
const nextBatch = ["PKG-0019", "PKG-0020", "PKG-0021"].map((packageId) => state.packages.find((item) => item.package_id === packageId));
if (nextBatch.some((pkg) => !pkg || pkg.status !== "in-progress" || pkg.attempts.length || pkg.candidate || pkg.review || pkg.versions.gemini_split_prompt !== PROVISIONAL_VERSIONS.gemini_split_prompt || pkg.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill)) fail("next three-package batch is not clean and current");

const manifest = {
  format: "nightg-chat-pkg16-pkg17-resolution-manifest-v1",
  source_object_id: sourceId,
  decision_path: decisionPath,
  resolved_packages: resolvedPackages,
  next_batch: nextBatch.map((pkg) => ({ package_id: pkg.package_id, model_attempt_count: pkg.attempts.length })),
  review_cadence: { ordinary_batch_target_packages: 6, ordinary_flagged_stops_batch: false },
  model_calls_performed_by_resolution: 0,
  raw_outputs_preserved: true,
  private_text_omitted: true,
};
await writeFile(resolutionManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "PKG0016_0017_RESOLVED", resolution_manifest: resolutionManifestPath, resolved_packages: resolvedPackages, next_batch: manifest.next_batch }, null, 2)}\n`);
