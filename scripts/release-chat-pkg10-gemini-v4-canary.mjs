import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const releaseReason = "nightg-pkg0010-gemini-v4-simplified-contract-retest-20260928";

function fail(message) { throw new Error(message); }
if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4") fail("Gemini v4 is not active");
if (PROVISIONAL_VERSIONS.glm_review_prompt !== "m2-manual-glm-v3") fail("GLM v3 changed unexpectedly");
if (PROVISIONAL_VERSIONS.gemini_seam_prompt !== "derived-from-two-step-output-v2" || PROVISIONAL_VERSIONS.glm_seam_prompt !== "derived-from-two-step-output-v2") fail("seam-derived v2 changed unexpectedly");

const queue = await M2ProvisionalQueue.open(queueRoot);
let pkg10 = await queue.package("PKG-0010");
if (pkg10.versions.gemini_split_prompt !== PROVISIONAL_VERSIONS.gemini_split_prompt || pkg10.candidate || pkg10.attempts.length || Object.keys(pkg10.raw_outputs).length) {
  pkg10 = await queue.restartPackage("PKG-0010", releaseReason);
}
if (pkg10.stage !== "gemini_split" || pkg10.status !== "in-progress") fail("PKG-0010 was not released to Gemini");
if (pkg10.versions.gemini_split_prompt !== "m2-manual-gemini-v4" || pkg10.versions.glm_review_prompt !== "m2-manual-glm-v3") fail("PKG-0010 prompt versions are unexpected");
if (pkg10.attempts.length || Object.keys(pkg10.raw_outputs).length || pkg10.candidate || pkg10.review || pkg10.seam) fail("PKG-0010 release is not clean");
if (!pkg10.superseded_runs?.some((run) => run.reason === releaseReason && run.versions?.gemini_split_prompt === "m2-manual-gemini-v3")) fail("Gemini v3 evidence was not preserved as a superseded run");

const state = await queue.list();
for (const pkg of state.packages.filter((item) => item.ordinal > pkg10.ordinal)) {
  if (pkg.stage !== "awaiting_canary_release") fail(`${pkg.package_id} was released beyond the single-package canary`);
}
process.stdout.write(`${JSON.stringify({
  status: "PKG0010_GEMINI_V4_CANARY_RELEASED",
  package_id: pkg10.package_id,
  stage: pkg10.stage,
  gemini_prompt_version: pkg10.versions.gemini_split_prompt,
  glm_prompt_version: pkg10.versions.glm_review_prompt,
  preserved_superseded_runs: pkg10.superseded_runs.length,
  later_packages: state.packages.filter((item) => item.ordinal > pkg10.ordinal).map((item) => ({ package_id: item.package_id, stage: item.stage })),
}, null, 2)}\n`);
