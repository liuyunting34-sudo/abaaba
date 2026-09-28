import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const decisionPath = "docs/memory/Sol_Chat_SEAM003最终裁决与PKG0007单包canary放行_20260928.md";
const reason = `sol-seam003-direct-response-continuation-20260928 | ${decisionPath}`;
const expectedSeamId = "m2.seam.e4fd6a7c956604bb531f1230a5a87b78";
const fail = (message) => { throw new Error(message); };

const queue = await M2ProvisionalQueue.open(queueRoot);
let state = await queue.state();
let pkg4 = state.packages.find((pkg) => pkg.package_id === "PKG-0004");
if (pkg4?.seam?.seam_id !== expectedSeamId || pkg4.seam.decision !== "FLAGGED") fail("PKG-0004 does not match the frozen SEAM-003 v2 evidence");
if (!pkg4.resolutions.seam) {
  await queue.resolve("PKG-0004", { reviewer: "Sol", reason, decision: "MERGE_ACROSS_BLOCK" });
} else if (pkg4.resolutions.seam.seam_id !== expectedSeamId || pkg4.resolutions.seam.reviewer !== "Sol" || pkg4.resolutions.seam.reason !== reason || pkg4.resolutions.seam.decision !== "MERGE_ACROSS_BLOCK") {
  fail("PKG-0004 already has a different seam resolution");
}

state = await queue.state();
for (const pkg of state.packages.slice(0, 6)) {
  const current = await queue.package(pkg.package_id);
  if (current.stage !== "provisional-complete" || current.status !== "provisional-complete") fail(`${pkg.package_id} still has an unresolved item`);
}

let pkg7 = state.packages.find((pkg) => pkg.package_id === "PKG-0007");
if (!pkg7 || pkg7.attempts.length || Object.keys(pkg7.raw_outputs).length || pkg7.candidate || pkg7.review || pkg7.seam) fail("PKG-0007 is not an untouched canary package");
if (pkg7.versions.gemini_split_prompt !== PROVISIONAL_VERSIONS.gemini_split_prompt || pkg7.versions.glm_review_prompt !== PROVISIONAL_VERSIONS.glm_review_prompt) {
  pkg7 = await queue.restartPackage("PKG-0007", reason);
}
if (pkg7.stage !== "gemini_split" || pkg7.versions.gemini_split_prompt !== "m2-manual-gemini-v2" || pkg7.versions.glm_review_prompt !== "m2-manual-glm-v3") fail("PKG-0007 was not released with the accepted prompt versions");

state = await queue.state();
for (const packageId of ["PKG-0008", "PKG-0009"]) {
  const pkg = state.packages.find((item) => item.package_id === packageId);
  if (!pkg || pkg.attempts.length || Object.keys(pkg.raw_outputs).length || pkg.candidate || pkg.review || pkg.seam) fail(`${packageId} is no longer untouched`);
}
pkg4 = state.packages.find((pkg) => pkg.package_id === "PKG-0004");
process.stdout.write(`${JSON.stringify({
  status: "SEAM003_RESOLVED_PKG0007_RELEASED",
  decision_path: decisionPath,
  package_0004: { status: pkg4.status, seam_id: pkg4.seam.seam_id, resolution_id: pkg4.resolutions.seam.resolution_id, decision: pkg4.resolutions.seam.decision },
  package_0007: { stage: pkg7.stage, gemini_prompt: pkg7.versions.gemini_split_prompt, glm_prompt: pkg7.versions.glm_review_prompt, attempts: pkg7.attempts.length },
  held_untouched: ["PKG-0008", "PKG-0009"],
}, null, 2)}\n`);
