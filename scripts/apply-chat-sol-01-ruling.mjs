import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_CHAT_SOL_01集中语义裁决_20260930.md";
const manifestPath = path.join(repo, "docs", "memory", "Chat_SOL_01_resolution_manifest_20260930.json");
const reason = `sol-chat-sol-01-concentrated-ruling-20260930 | ${decisionPath}`;
const seamReason = `sol-chat-sol-01-seam-ruling-20260930 | ${decisionPath}`;

const rulings = new Map([
  ["PKG-0019", { decision: "REPLACE_SEGMENTS", accept: ["970f8058-29d2-4f70-a17c-e6af8220195d"], reject: ["e68ec3aa-3c01-420c-b3b8-5d5125b78e29", "8f3ed01b-9549-490b-8e87-6cb958c1e766"], expected: 7 }],
  ["PKG-0020", { decision: "REPLACE_SEGMENTS", accept: ["038199be-7c21-4193-bbb8-a171d36afe87", "19133f5f-8e19-475c-9547-34f6c0075b6c"], reject: ["355b91d6-9290-4f2f-b9c0-f74e9828dea3"], expected: 11 }],
  ["PKG-0021", { decision: "REPLACE_SEGMENTS", accept: ["d7e74e39-8926-4257-92e4-167d58786d59"], reject: ["82c6d6b6-1114-4c7d-8d60-404d995efca0"], expected: 8 }],
  ["PKG-0025", { decision: "REPLACE_SEGMENTS", accept: ["439e5ebc-22d3-4c08-816f-253aece741b7"], reject: ["efc72f9d-22b9-49b9-bd9d-633324c0d750"], expected: 8 }],
  ["PKG-0026", {
    decision: "REPLACE_SEGMENTS",
    accept: ["3d320600-6f81-4fee-b1bb-a5866b8b40a2", "1cd3d23c-e1ce-49c4-8116-b69ac3fb08ef", "a90e3027-d984-4c65-bbf8-60507e060d6d", "16eba5a5-0749-4027-b3a5-586746fc6893"],
    acceptExact: ["1f8fc73f-cb56-433c-a685-01ecf0ee2d9f", "a03d0c96-403b-4d6f-b28b-1c64381b32a4", "ef2021c8-e9dd-45d6-ae9d-b4d51c2aef33", "a8dbe885-2014-433d-8710-1c7e52169d90", "61f78bfb-7ce8-48e3-992d-d300ea4298b9", "a378f5b2-77b8-434f-a059-213dac3bf72a"],
    reject: ["228f26dd-56b7-4a78-8d7a-d4e5f178e33b", "f3831fbf-e403-4618-91a4-64424b3d3b57"],
  }],
  ["PKG-0027", { decision: "REPLACE_SEGMENTS", accept: ["45c6924b-88c9-419e-b6d8-795a9eee5c79", "f106bc9a-e887-466a-9e33-ead86394efa8", "4bde903f-7bce-4005-8e6d-3efca22ca2b4"], reject: ["e8d571cf-6d3c-4d0d-a3cc-31305c4c209c", "36e37f74-284d-41a5-a3f8-c589f77c777c", "c0f56d8a-dd45-4e25-b1ad-aad8f9900751", "b6df1deb-7ddd-43c1-8781-2bce05b88755", "0564014d-eeba-45d4-9944-cdc2d8f6b61d"] }],
  ["PKG-0028", { decision: "ACCEPT_SEGMENTS", accept: [], reject: [], expected: 7 }],
  ["PKG-0029", { decision: "REPLACE_SEGMENTS", accept: ["b7a72ff5-fcc8-40ca-999e-7711604b442f", "c0e7e9b9-33ef-43ea-9389-9b7926c99150", "09efc45d-e7a7-40bb-b967-e408f7e73cb6"], reject: ["73f6bd29-55f9-4587-a374-177df1f50afb", "c2ad6390-3f36-42bd-a074-fadd93010808"], expected: 15 }],
]);

function fail(message) { throw new Error(message); }
function unique(values) { return [...new Set(values)]; }
function exactId(pkg, suffix) {
  const matches = pkg.block.core.message_ids.filter((id) => id.endsWith(`:${suffix}`));
  if (matches.length !== 1) fail(`${pkg.package_id} expected one CORE ID for ${suffix}, got ${matches.length}`);
  return matches[0];
}
function currentCutIds(pkg) { return new Set(pkg.review.navigation_slices.flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id)); }
function supersededCutIds(pkg) { return new Set((pkg.superseded_runs ?? []).flatMap((run) => run.review?.navigation_slices ?? []).flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id)); }

function buildReplacement(pkg, ruling) {
  const coreIds = pkg.block.core.message_ids;
  const positions = new Map(coreIds.map((id, index) => [id, index]));
  const currentEvidence = currentCutIds(pkg);
  const oldEvidence = supersededCutIds(pkg);
  const currentSuffixes = new Set(pkg.review.navigation_slices.flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id.split(":").at(-1)));
  const oldSuffixes = new Set((pkg.superseded_runs ?? []).flatMap((run) => run.review?.navigation_slices ?? []).flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id.split(":").at(-1)));
  const acceptedSuffixes = unique([...(ruling.accept ?? []), ...(ruling.acceptExact ?? [])]);
  const rejectedSuffixes = unique(ruling.reject ?? []);
  if (acceptedSuffixes.some((id) => rejectedSuffixes.includes(id))) fail(`${pkg.package_id} has conflicting Sol decisions`);
  const approved = acceptedSuffixes.map((suffix) => exactId(pkg, suffix));
  const rejected = rejectedSuffixes.map((suffix) => exactId(pkg, suffix));
  for (const [suffix, id] of [...acceptedSuffixes.map((suffix, index) => [suffix, approved[index]]), ...rejectedSuffixes.map((suffix, index) => [suffix, rejected[index]])]) {
    if (!currentEvidence.has(id) && !oldEvidence.has(id) && !currentSuffixes.has(suffix) && !oldSuffixes.has(suffix)) fail(`${pkg.package_id} ruling ID is absent from current and superseded evidence: ${id}`);
  }
  const candidateBoundaries = new Set(pkg.candidate.segments.slice(0, -1).map((segment) => segment.end_id));
  const membership = [];
  const boundaries = new Set(candidateBoundaries);
  for (const id of approved) {
    membership.push({ after_id: id, ruling: "ACCEPT", action: candidateBoundaries.has(id) ? "already_boundary" : "added" });
    boundaries.add(id);
  }
  for (const id of rejected) {
    membership.push({ after_id: id, ruling: "REJECT", action: candidateBoundaries.has(id) ? "removed" : "absent_noop" });
    boundaries.delete(id);
  }
  const orderedEnds = [...boundaries].sort((a, b) => positions.get(a) - positions.get(b));
  if (orderedEnds.some((id) => !positions.has(id) || positions.get(id) >= coreIds.length - 1)) fail(`${pkg.package_id} final boundary is invalid`);
  const segments = [], labels = [];
  let start = 0;
  for (const end of [...orderedEnds.map((id) => positions.get(id)), coreIds.length - 1]) {
    const parentIndex = pkg.candidate.segments.findIndex((segment) => positions.get(segment.start_id) <= start && start <= positions.get(segment.end_id));
    const label = pkg.review.labels[parentIndex]?.label;
    if (parentIndex < 0 || !label) fail(`${pkg.package_id} leftmost parent label is missing`);
    const segment = { start_id: coreIds[start], end_id: coreIds[end], reason: "sol-approved-chat-sol-01-ruling-20260930" };
    segments.push(segment);
    labels.push({ start_id: segment.start_id, end_id: segment.end_id, label });
    start = end + 1;
  }
  if (start !== coreIds.length) fail(`${pkg.package_id} final coverage is incomplete`);
  if (ruling.expected !== undefined && segments.length !== ruling.expected) fail(`${pkg.package_id} expected ${ruling.expected} segments, got ${segments.length}`);
  return { input: { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels }, membership, candidateBoundaries: [...candidateBoundaries], finalBoundaries: orderedEnds };
}

const queue = await M2ProvisionalQueue.open(queueRoot);
const results = [];
const membershipEvidence = [];
for (const [packageId, ruling] of rulings) {
  let pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (!pkg?.candidate || !pkg.review || pkg.review.boundary_review !== "FLAGGED") fail(`${packageId} is not the expected FLAGGED current evidence`);
  let prepared = null;
  const input = ruling.decision === "ACCEPT_SEGMENTS"
    ? { reviewer: "Sol", reason, decision: "ACCEPT_SEGMENTS" }
    : (prepared = buildReplacement(pkg, ruling)).input;
  if (!pkg.resolutions.boundary) pkg = await queue.resolve(packageId, input);
  const resolution = pkg.resolutions.boundary;
  if (resolution.decision !== ruling.decision || resolution.reason !== reason) fail(`${packageId} stored boundary resolution differs from Sol ruling`);
  if (ruling.expected !== undefined && resolution.segments.length !== ruling.expected) fail(`${packageId} stored segment count differs from Sol ruling`);
  if (prepared && (JSON.stringify(resolution.segments) !== JSON.stringify(prepared.input.segments) || JSON.stringify(resolution.labels) !== JSON.stringify(prepared.input.labels))) fail(`${packageId} stored replacement differs from mechanical result`);
  if (["PKG-0026", "PKG-0027"].includes(packageId)) membershipEvidence.push({ package_id: packageId, current_candidate_boundary_after_ids: prepared.candidateBoundaries, decisions: prepared.membership, final_boundary_after_ids: prepared.finalBoundaries, final_resolved_segment_count: resolution.segments.length });
  if (["PKG-0026", "PKG-0027"].includes(packageId)) {
    if (!pkg.resolutions.seam) pkg = await queue.resolve(packageId, { reviewer: "Sol", reason: seamReason, decision: "MERGE_ACROSS_BLOCK" });
    if (pkg.resolutions.seam?.decision !== "MERGE_ACROSS_BLOCK" || pkg.resolutions.seam.reason !== seamReason) fail(`${packageId} seam resolution differs from Sol ruling`);
  }
  pkg = (await queue.state()).packages.find((item) => item.package_id === packageId);
  if (pkg.status !== "provisional-complete") fail(`${packageId} did not mechanically close`);
  results.push({ package_id: packageId, input_fingerprint: pkg.input_fingerprint, block_id: pkg.block.block_id, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, boundary_resolution_id: pkg.resolutions.boundary.resolution_id, boundary_decision: pkg.resolutions.boundary.decision, resolved_segment_count: pkg.resolutions.boundary.segments.length, seam_resolution_id: pkg.resolutions.seam?.resolution_id ?? null, seam_decision: pkg.resolutions.seam?.decision ?? pkg.seam?.decision ?? null, status: pkg.status });
}

const finalState = await queue.state();
for (const result of results) {
  const pkg = finalState.packages.find((item) => item.package_id === result.package_id);
  const core = pkg.block.core.message_ids;
  const positions = new Map(core.map((id, index) => [id, index]));
  let next = 0;
  for (const segment of pkg.resolutions.boundary.segments) {
    const start = positions.get(segment.start_id), end = positions.get(segment.end_id);
    if (start !== next || end === undefined || end < start) fail(`${pkg.package_id} stored resolution has omission, overlap or unknown ID`);
    next = end + 1;
  }
  if (next !== core.length) fail(`${pkg.package_id} stored resolution does not cover CORE`);
}

const manifest = {
  format: "nightg-chat-sol-01-resolution-manifest-v1",
  source_object_id: sourceId,
  decision_path: decisionPath,
  packages: results,
  membership_reconcile: membershipEvidence,
  sanity: { package_count: results.length, continuous_coverage: true, omissions: 0, overlaps: 0, unknown_ids: 0, current_cut_accept_count: 11, current_cut_reject_count: 8, flagged_seams_resolved_merge_count: 2 },
  model_calls_performed: 0,
  packages_rerun: 0,
  raw_outputs_preserved: true,
  superseded_evidence_preserved: true,
  private_text_omitted: true,
};
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CHAT_SOL_01_RESOLVED", manifest_path: manifestPath, packages: results, membership_reconcile: membershipEvidence, sanity: manifest.sanity }, null, 2)}\n`);
