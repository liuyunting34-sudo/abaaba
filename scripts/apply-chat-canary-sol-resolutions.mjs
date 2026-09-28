import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const manifestPath = path.join(repo, "docs", "memory", "Chat_PK0001-0006_FLAGGED_review_manifest_20260928.json");
const decisionPath = "docs/memory/Sol_Chat前六包A_B_C_D集中语义裁决_20260928.md";
const reason = `sol-approved-cut-set-20260928 | ${decisionPath}`;
const approvedCuts = new Map([
  ["PKG-0001", ["chat:69fc2574-806c-83e8-ab9f-c7c06af65169:bbb2169a-6480-4f90-a4d5-b647a7d2fe22"]],
  ["PKG-0002", [
    "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:3a93d98b-90b1-4be3-b82d-d53625fb0d55",
    "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:bee711c3-4723-460f-ad0f-c70a78c9a857",
    "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:0893f428-5c63-4d8a-b315-0f68822f2b16",
    "chat:69fc2574-806c-83e8-ab9f-c7c06af65169:3c02f6bd-c19c-4b76-a8ff-875542f5bc79",
  ]],
  ["PKG-0005", ["chat:69fc2574-806c-83e8-ab9f-c7c06af65169:470632c9-02d4-45d6-890e-882cfd9b686a"]],
]);

function fail(message) { throw new Error(message); }
function replacement(pkg, cuts) {
  const positions = new Map(pkg.block.core.message_ids.map((id, index) => [id, index]));
  const approved = new Set(cuts);
  const suggested = new Set((pkg.review.navigation_slices ?? []).flatMap((slice) => slice.suggested_cuts ?? []).map((cut) => cut.after_id));
  for (const cut of cuts) if (!positions.has(cut) || !suggested.has(cut)) fail(`${pkg.package_id} approved cut is absent from the frozen GLM evidence: ${cut}`);
  const segments = [], labels = [];
  for (let index = 0; index < pkg.candidate.segments.length; index++) {
    const parent = pkg.candidate.segments[index], parentLabel = pkg.review.labels[index]?.label;
    if (!parentLabel) fail(`${pkg.package_id} parent navigation label is missing`);
    const first = positions.get(parent.start_id), last = positions.get(parent.end_id);
    const localCuts = cuts.map((id) => positions.get(id)).filter((position) => position >= first && position < last).sort((a, b) => a - b);
    let start = first;
    for (const end of [...localCuts, last]) {
      const segment = localCuts.length ? { start_id: pkg.block.core.message_ids[start], end_id: pkg.block.core.message_ids[end], reason: "sol-approved-cut-set-20260928" } : structuredClone(parent);
      segments.push(segment);
      labels.push({ start_id: segment.start_id, end_id: segment.end_id, label: parentLabel });
      start = end + 1;
    }
  }
  const used = new Set(segments.slice(0, -1).map((segment) => segment.end_id).filter((id) => approved.has(id)));
  if (used.size !== approved.size) fail(`${pkg.package_id} did not apply every approved cut`);
  return { reviewer: "Sol", reason, decision: "REPLACE_SEGMENTS", segments, labels };
}

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const queue = await M2ProvisionalQueue.open(queueRoot);
let state = await queue.state();
for (const expected of manifest.packages) {
  const pkg = state.packages.find((item) => item.package_id === expected.package_id);
  if (!pkg || pkg.input_fingerprint !== expected.input_fingerprint || pkg.candidate?.revision_id !== expected.candidate_revision_id || pkg.review?.review_id !== expected.review_id) fail(`${expected.package_id} no longer matches the frozen review manifest`);
}

for (const packageId of ["PKG-0002", "PKG-0003", "PKG-0004", "PKG-0005", "PKG-0006"]) {
  state = await queue.state();
  const pkg = state.packages.find((item) => item.package_id === packageId);
  if (pkg.seam?.processing?.gemini_prompt_version !== "derived-from-two-step-output-v2" || pkg.seam?.processing?.glm_prompt_version !== "derived-from-two-step-output-v2") await queue.rederiveManualSeam(packageId, reason);
}

for (const [packageId, cuts] of approvedCuts) {
  state = await queue.state();
  const pkg = state.packages.find((item) => item.package_id === packageId);
  if (!pkg.resolutions.boundary) await queue.resolve(packageId, replacement(pkg, cuts));
  else if (pkg.resolutions.boundary.reason !== reason || pkg.resolutions.boundary.decision !== "REPLACE_SEGMENTS") fail(`${packageId} already has a different boundary resolution`);
}
state = await queue.state();
const pkg3 = state.packages.find((item) => item.package_id === "PKG-0003");
if (!pkg3.resolutions.boundary) await queue.resolve("PKG-0003", { reviewer: "Sol", reason, decision: "ACCEPT_SEGMENTS" });
else if (pkg3.resolutions.boundary.reason !== reason || pkg3.resolutions.boundary.decision !== "ACCEPT_SEGMENTS") fail("PKG-0003 already has a different boundary resolution");

state = await queue.state();
const summary = state.packages.slice(0, 6).map((pkg) => ({
  package_id: pkg.package_id,
  status: pkg.status,
  boundary_resolution: pkg.resolutions.boundary?.decision ?? null,
  seam_decision: pkg.seam?.decision ?? null,
  seam_prompt_version: pkg.seam?.processing?.glm_prompt_version ?? null,
  superseded_seam_count: pkg.superseded_seams?.length ?? 0,
}));
const expectedSeams = new Map([["PKG-0002", "MERGE_ACROSS_BLOCK"], ["PKG-0003", "MERGE_ACROSS_BLOCK"], ["PKG-0004", "FLAGGED"], ["PKG-0005", "MERGE_ACROSS_BLOCK"], ["PKG-0006", "MERGE_ACROSS_BLOCK"]]);
for (const [packageId, decision] of expectedSeams) if (summary.find((item) => item.package_id === packageId)?.seam_decision !== decision) fail(`${packageId} seam v2 result is unexpected`);
if (summary.find((item) => item.package_id === "PKG-0004")?.status !== "in-progress") fail("PKG-0004 must remain paused for the sole D seam");
process.stdout.write(`${JSON.stringify({ status: "SOL_CHAT_CANARY_RESOLUTIONS_APPLIED", decision_path: decisionPath, packages: summary }, null, 2)}\n`);
