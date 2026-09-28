import path from "node:path";
import { fileURLToPath } from "node:url";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional");
const packageIds = ["PKG-0016", "PKG-0017"];
const reason = "qingling-approved-three-package-granularity-observation-20260928";

function fail(message) { throw new Error(message); }
function untouched(pkg) {
  return pkg && pkg.status === "in-progress" && pkg.attempts.length === 0 && !Object.keys(pkg.raw_outputs).length && !pkg.candidate && !pkg.review;
}
function current(pkg) {
  return pkg.versions.gemini_split_prompt === PROVISIONAL_VERSIONS.gemini_split_prompt
    && pkg.versions.glm_review_prompt === PROVISIONAL_VERSIONS.glm_review_prompt
    && pkg.versions.gemini_skill === NIGHTG_ANTIGRAVITY_RULES.skill
    && pkg.versions.gemini_skill_sha256 === NIGHTG_ANTIGRAVITY_RULES.skill_sha256;
}

if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4.1") fail("Gemini v4.1 is not active");
if (NIGHTG_ANTIGRAVITY_RULES.skill !== "nightg-archive-semantic-split-granularity-v2-20260928") fail("granularity Skill is not active");

const queue = await M2ProvisionalQueue.open(queueRoot);
let state = await queue.state();
const pkg15 = state.packages.find((item) => item.package_id === "PKG-0015");
if (pkg15?.status !== "provisional-complete" || pkg15.review?.boundary_review !== "PASS" || pkg15.attempts.filter((item) => item.valid).length !== 2) fail("PKG-0015 is not the clean PASS canary");

for (const packageId of packageIds) {
  state = await queue.state();
  let pkg = state.packages.find((item) => item.package_id === packageId);
  if (!untouched(pkg)) fail(`${packageId} is not untouched`);
  if (!current(pkg)) pkg = await queue.restartPackage(packageId, reason);
  if (!untouched(pkg) || pkg.stage !== "gemini_split" || !current(pkg)) fail(`${packageId} was not released under current identities`);
}

await queue.syncIncremental();
state = await queue.state();
const released = ["PKG-0016", "PKG-0017", "PKG-0018"].map((packageId) => state.packages.find((item) => item.package_id === packageId));
if (released.some((pkg) => !untouched(pkg) || !current(pkg))) fail("the three-package batch is not clean and current");

const presented = [];
for (const pkg of released) {
  const view = await queue.package(pkg.package_id);
  if (view.stage !== "gemini_split") fail(`${pkg.package_id} is not at Gemini stage`);
  presented.push({ package_id: pkg.package_id, stage: view.stage, model_attempt_count: view.attempts.length });
}

process.stdout.write(`${JSON.stringify({
  status: "PKG0016_0018_THREE_PACK_READY",
  gemini_prompt: PROVISIONAL_VERSIONS.gemini_split_prompt,
  gemini_skill: NIGHTG_ANTIGRAVITY_RULES.skill,
  packages: presented,
}, null, 2)}\n`);
