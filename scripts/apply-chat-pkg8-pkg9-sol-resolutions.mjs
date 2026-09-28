import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const manifestPath = path.join(repo, "docs", "memory", "Chat_PKG0008-0009_FLAGGED_review_manifest_20260928.json");
const decisionPath = "docs/memory/Sol_Chat_PKG0008_0009稀疏FLAGGED裁决与Gemini_v3最小修正_20260928.md";

const rulings = new Map([
  ["PKG-0008", {
    reason: `sol-pkg0008-sparse-flagged-ruling-20260928 | ${decisionPath}`,
    acceptedCuts: ["chat:69fc2574-806c-83e8-ab9f-c7c06af65169:a0cb6d25-0f31-4968-9b79-61c080768c62"],
    rejectedCuts: [],
    mergeAfter: [
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:64e97bff-2cf7-4896-a232-c2a9cefacb10",
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:0db7208d-a993-4439-a38c-d67f3950706d",
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:666b0ef4-9f40-423e-8f11-7edca7a43962",
    ],
    expectedSegments: 7,
  }],
  ["PKG-0009", {
    reason: `sol-pkg0009-sparse-flagged-ruling-20260928 | ${decisionPath}`,
    acceptedCuts: ["chat:69fc2574-806c-83e8-ab9f-c7c06af65169:b1f2852b-5fd9-4143-bb50-1038b9ddbd26"],
    rejectedCuts: ["chat:69fc2574-806c-83e8-ab9f-c7c06af65169:e3f3599b-f9fd-4641-8da8-cd1cb06dab1e"],
    mergeAfter: ["chat:69fc2574-806c-83e8-ab9f-c7c06af65169:db1ac258-515f-48b2-a86a-e4f69a2ca484"],
    expectedSegments: 11,
  }],
]);

function fail(message) { throw new Error(message); }
function assertEqual(actual, expected, message) { if (actual !== expected) fail(`${message}: expected ${expected}, got ${actual}`); }

function replacement(pkg, ruling, manifestEntries) {
  const coreIds = pkg.block.core.message_ids;
  const positions = new Map(coreIds.map((id, index) => [id, index]));
  const candidateBoundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
  const suggestedCuts = new Set(pkg.review.navigation_slices.flatMap((slice) => slice.suggested_cuts).map((cut) => cut.after_id));
  const continuationBoundaries = new Set(manifestEntries.filter((entry) => entry.kind === "internal_slice_continuation").map((entry) => entry.after_id));

  for (const id of ruling.acceptedCuts) {
    if (!suggestedCuts.has(id) || !positions.has(id)) fail(`${pkg.package_id} accepted cut is absent from frozen GLM evidence: ${id}`);
  }
  for (const id of ruling.rejectedCuts) {
    if (!suggestedCuts.has(id) || !positions.has(id)) fail(`${pkg.package_id} rejected cut is absent from frozen GLM evidence: ${id}`);
  }
  for (const id of ruling.mergeAfter) {
    if (!candidateBoundaries.has(id) || !continuationBoundaries.has(id)) fail(`${pkg.package_id} merge boundary is absent from frozen continuation evidence: ${id}`);
  }

  const boundaries = new Set(candidateBoundaries);
  for (const id of ruling.mergeAfter) boundaries.delete(id);
  for (const id of ruling.acceptedCuts) boundaries.add(id);
  for (const id of ruling.rejectedCuts) boundaries.delete(id);
  const orderedEnds = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b));
  const segments = [], labels = [];
  let start = 0;
  for (const end of [...orderedEnds.map((id) => positions.get(id)), coreIds.length - 1]) {
    const startId = coreIds[start], endId = coreIds[end];
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
    if (parentIndex < 0) fail(`${pkg.package_id} replacement start is outside every frozen candidate`);
    const label = pkg.review.labels[parentIndex]?.label;
    if (!label) fail(`${pkg.package_id} leftmost parent label is missing`);
    segments.push({ start_id: startId, end_id: endId, reason: "sol-approved-sparse-boundary-ruling-20260928" });
    labels.push({ start_id: startId, end_id: endId, label });
    start = end + 1;
  }
  assertEqual(start, coreIds.length, `${pkg.package_id} replacement coverage`);
  assertEqual(segments.length, ruling.expectedSegments, `${pkg.package_id} resolved segment count`);
  return { reviewer: "Sol", reason: ruling.reason, decision: "REPLACE_SEGMENTS", segments, labels };
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
if (manifest.source_object_id !== sourceId || manifest.packages.length !== rulings.size) fail("review manifest identity is unexpected");
const queue = await M2ProvisionalQueue.open(queueRoot);
for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  const expected = manifest.packages.find((item) => item.package_id === packageId);
  if (!pkg || !expected || pkg.input_fingerprint !== expected.input_fingerprint || pkg.candidate?.revision_id !== expected.candidate_revision_id || pkg.review?.review_id !== expected.review_id) fail(`${packageId} no longer matches the frozen review manifest`);
  if (pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v2" || pkg.versions.glm_review_prompt !== "m2-manual-glm-v3") fail(`${packageId} frozen prompt versions are unexpected`);
  const input = replacement(pkg, ruling, manifest.flagged_entries.filter((entry) => entry.package_id === packageId));
  if (!pkg.resolutions.boundary) pkg = await queue.resolve(packageId, input);
  const resolution = pkg.resolutions.boundary;
  if (resolution.decision !== "REPLACE_SEGMENTS" || resolution.reason !== ruling.reason) fail(`${packageId} has a different boundary resolution`);
  assertEqual(resolution.segments.length, ruling.expectedSegments, `${packageId} stored segment count`);
  if (JSON.stringify(resolution.segments) !== JSON.stringify(input.segments) || JSON.stringify(resolution.labels) !== JSON.stringify(input.labels)) fail(`${packageId} stored resolution differs from Sol ruling`);
  if (pkg.status !== "provisional-complete") fail(`${packageId} did not close after resolution`);
}

const state = await queue.state();
const packages = [...rulings].map(([packageId, ruling]) => {
  const pkg = state.packages.find((item) => item.package_id === packageId);
  return { package_id: packageId, status: pkg.status, decision: pkg.resolutions.boundary.decision, resolved_segment_count: pkg.resolutions.boundary.segments.length, expected_segment_count: ruling.expectedSegments, valid_attempt_count: pkg.attempts.filter((attempt) => attempt.valid).length, warning_count: pkg.attempts.flatMap((attempt) => attempt.warnings ?? []).length };
});
process.stdout.write(`${JSON.stringify({ status: "PKG0008_0009_SOL_RESOLUTIONS_APPLIED", decision_path: decisionPath, packages }, null, 2)}\n`);
