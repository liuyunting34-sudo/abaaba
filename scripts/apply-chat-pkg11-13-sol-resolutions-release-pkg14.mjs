import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const manifestPath = path.join(repo, "docs", "memory", "Chat_PKG0011-0013_FLAGGED_review_manifest_20260928.json");
const decisionPath = "docs/memory/Sol_Chat_PKG0011_0013集中边界裁决与0014单包观察_20260928.md";
const reason = `sol-pkg0011-0013-concentrated-boundary-ruling-20260928 | ${decisionPath}`;

const rulings = new Map([
  ["PKG-0011", {
    decision: "REPLACE_SEGMENTS",
    acceptedCuts: [
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:ed4dc1d0-40a9-4b15-84a3-26da4dc3cd66",
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:818cf69c-c94a-4585-b99b-466e67cb8036",
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:01efaa49-7697-49c8-bc1a-65b60d152296",
    ],
    expectedSegments: 4,
  }],
  ["PKG-0012", {
    decision: "REPLACE_SEGMENTS",
    acceptedCuts: [
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:148e68bf-6815-40d0-a4be-0c2fd353b1a6",
      "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:8a383a42-5b61-45be-8a2e-ebdab7322c4d",
    ],
    expectedSegments: 4,
  }],
  ["PKG-0013", { decision: "ACCEPT_SEGMENTS", acceptedCuts: [], expectedSegments: 4 }],
]);

function fail(message) { throw new Error(message); }
function replacement(pkg, ruling, manifestEntries) {
  const coreIds = pkg.block.core.message_ids;
  const positions = new Map(coreIds.map((id, index) => [id, index]));
  const suggestedCuts = new Set(manifestEntries.flatMap((entry) => entry.cuts).map((cut) => cut.after_id));
  for (const id of ruling.acceptedCuts) {
    if (!positions.has(id) || !suggestedCuts.has(id)) fail(`${pkg.package_id} accepted cut is absent from frozen evidence: ${id}`);
  }
  const boundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
  for (const id of ruling.acceptedCuts) boundaries.add(id);
  const orderedEnds = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b));
  const segments = [], labels = [];
  let start = 0;
  for (const end of [...orderedEnds.map((id) => positions.get(id)), coreIds.length - 1]) {
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
    if (parentIndex < 0) fail(`${pkg.package_id} replacement start is outside every frozen candidate`);
    const label = pkg.review.labels[parentIndex]?.label;
    if (!label) fail(`${pkg.package_id} parent label is missing`);
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-pkg0011-0013-ruling-20260928" };
    segments.push(segment);
    labels.push({ start_id: segment.start_id, end_id: segment.end_id, label });
    start = end + 1;
  }
  if (start !== coreIds.length || segments.length !== ruling.expectedSegments) fail(`${pkg.package_id} replacement coverage or count is wrong`);
  return { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels };
}

if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4" || PROVISIONAL_VERSIONS.glm_review_prompt !== "m2-manual-glm-v3") fail("model prompt versions changed unexpectedly");
if (NIGHTG_ANTIGRAVITY_RULES.skill !== "nightg-archive-semantic-split-20260928") fail("approved script-free Skill is not active");

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
if (manifest.source_object_id !== sourceId || manifest.packages.length !== rulings.size) fail("review manifest identity is unexpected");
const queue = await M2ProvisionalQueue.open(queueRoot);

for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  const expected = manifest.packages.find((item) => item.package_id === packageId);
  if (!pkg || !expected || pkg.input_fingerprint !== expected.input_fingerprint || pkg.candidate?.revision_id !== expected.candidate_revision_id || pkg.review?.review_id !== expected.review_id) fail(`${packageId} no longer matches the frozen review manifest`);
  if (pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v4" || pkg.versions.glm_review_prompt !== "m2-manual-glm-v3" || pkg.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill) fail(`${packageId} processing identity is unexpected`);
  const input = ruling.decision === "ACCEPT_SEGMENTS"
    ? { reviewer: "Sol", reason, decision: "ACCEPT_SEGMENTS" }
    : replacement(pkg, ruling, manifest.mixture_entries.filter((entry) => entry.package_id === packageId));
  if (!pkg.resolutions.boundary) pkg = await queue.resolve(packageId, input);
  const resolution = pkg.resolutions.boundary;
  if (resolution.decision !== ruling.decision || resolution.reason !== reason || resolution.segments.length !== ruling.expectedSegments) fail(`${packageId} stored resolution differs from Sol ruling`);
  if (pkg.status !== "provisional-complete") fail(`${packageId} did not close after resolution`);
}

const state = await queue.list();
const packages = [...rulings].map(([packageId, ruling]) => {
  const pkg = state.packages.find((item) => item.package_id === packageId);
  return { package_id: packageId, status: pkg.status, decision: ruling.decision, resolved_segment_count: ruling.expectedSegments };
});
const pkg14 = state.packages.find((item) => item.package_id === "PKG-0014");
if (!pkg14 || pkg14.stage !== "gemini_split" || pkg14.status !== "in-progress" || pkg14.attempts !== 0) fail("PKG-0014 is not the sole clean observation package");
const laterPackages = state.packages.filter((item) => Number(item.package_id.slice(4)) > 14);
if (laterPackages.some((item) => item.stage !== "gemini_split" || item.status !== "in-progress" || item.attempts !== 0)) fail("a later package already contains model work");

process.stdout.write(`${JSON.stringify({
  status: "PKG0011_0013_RESOLVED_PKG0014_OBSERVATION_READY",
  decision_path: decisionPath,
  packages,
  observation_package: { package_id: pkg14.package_id, stage: pkg14.stage, attempts: pkg14.attempts },
  operator_hold: laterPackages.map((item) => ({ package_id: item.package_id, instruction: "DO_NOT_PROCESS_BEFORE_PKG0014_RULING" })),
}, null, 2)}\n`);
