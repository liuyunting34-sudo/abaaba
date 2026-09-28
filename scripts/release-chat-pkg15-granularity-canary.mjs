import path from "node:path";
import { fileURLToPath } from "node:url";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional");
const reason = "qingling-approved-independent-conversation-center-skill-canary-20260928";

function fail(message) { throw new Error(message); }

if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4.1") fail("Gemini v4.1 is not active");
if (PROVISIONAL_VERSIONS.glm_review_prompt !== "m2-manual-glm-v3") fail("GLM v3 is not active");
if (NIGHTG_ANTIGRAVITY_RULES.skill !== "nightg-archive-semantic-split-granularity-v2-20260928") fail("granularity Skill identity is not active");
if (NIGHTG_ANTIGRAVITY_RULES.skill_sha256 !== "459bec2f6c9b9a86153c5143ae0505688643f739ca42b00b01807f878e46dc95") fail("granularity Skill hash is not active");

const queue = await M2ProvisionalQueue.open(queueRoot);
let state = await queue.state();
const pkg14 = state.packages.find((item) => item.package_id === "PKG-0014");
let pkg15 = state.packages.find((item) => item.package_id === "PKG-0015");
const pkg16 = state.packages.find((item) => item.package_id === "PKG-0016");
if (pkg14?.status !== "provisional-complete" || pkg14.resolutions.boundary?.decision !== "REPLACE_SEGMENTS" || pkg14.resolutions.boundary.segments.length !== 7) fail("PKG-0014 is not closed at seven segments");
if (!pkg15 || pkg15.attempts.length || Object.keys(pkg15.raw_outputs).length || pkg15.candidate || pkg15.review) fail("PKG-0015 is not an untouched canary package");
if (!pkg16 || pkg16.attempts.length || Object.keys(pkg16.raw_outputs).length || pkg16.candidate || pkg16.review) fail("PKG-0016 is not untouched");

if (pkg15.versions.gemini_split_prompt !== PROVISIONAL_VERSIONS.gemini_split_prompt || pkg15.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill || pkg15.versions.gemini_skill_sha256 !== NIGHTG_ANTIGRAVITY_RULES.skill_sha256) {
  pkg15 = await queue.restartPackage("PKG-0015", reason);
} else {
  pkg15 = await queue.package("PKG-0015");
}
if (pkg15.stage !== "gemini_split" || pkg15.status !== "in-progress" || pkg15.attempts.length) fail("PKG-0015 was not released as a clean Gemini canary");
if (pkg15.versions.gemini_split_prompt !== "m2-manual-gemini-v4.1" || pkg15.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill || pkg15.versions.gemini_skill_sha256 !== NIGHTG_ANTIGRAVITY_RULES.skill_sha256) fail("PKG-0015 did not adopt the approved identities");
if (/NightG 编写/.test(pkg15.instruction) || !/Antigravity Project 中的 AGENTS\.md/.test(pkg15.instruction)) fail("PKG-0015 task instruction is not Gemini v4.1");

state = await queue.state();
const held16 = state.packages.find((item) => item.package_id === "PKG-0016");
if (held16.attempts.length || Object.keys(held16.raw_outputs).length) fail("PKG-0016 was touched during release");

process.stdout.write(`${JSON.stringify({
  status: "PKG0015_GRANULARITY_CANARY_READY",
  package_id: pkg15.package_id,
  stage: pkg15.stage,
  gemini_prompt: pkg15.versions.gemini_split_prompt,
  gemini_skill: pkg15.versions.gemini_skill,
  gemini_skill_sha256: pkg15.versions.gemini_skill_sha256,
  held_package: { package_id: held16.package_id, model_attempt_count: held16.attempts.length },
}, null, 2)}\n`);
