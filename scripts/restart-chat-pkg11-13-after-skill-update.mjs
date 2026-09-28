import path from "node:path";
import { fileURLToPath } from "node:url";
import { NIGHTG_ANTIGRAVITY_RULES } from "../src/memory/m2-manual-files.mjs";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", "nightg-chat-era-visible-v2", "m2-provisional");
const packageIds = ["PKG-0011", "PKG-0012", "PKG-0013"];
const reason = "qingling-approved-skill-tool-boundary-rerun-20260928";

function fail(message) { throw new Error(message); }

if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4") fail("Gemini v4 task prompt changed unexpectedly");
if (NIGHTG_ANTIGRAVITY_RULES.skill !== "nightg-archive-semantic-split-20260928") fail("approved Skill version is not active");
if (NIGHTG_ANTIGRAVITY_RULES.skill_sha256 !== "1060c516b9a212b816e35cebd9373f170b0af7138d0a46068f4610b455903a94") fail("approved Skill hash is not active");

const queue = await M2ProvisionalQueue.open(queueRoot);
const before = await queue.state();
for (const packageId of packageIds) {
  const pkg = before.packages.find((item) => item.package_id === packageId);
  if (!pkg) fail(`${packageId} is missing`);
  if (pkg.candidate || pkg.review || pkg.attempts.length || Object.keys(pkg.raw_outputs).length) fail(`${packageId} already contains submitted model work`);
}

const restarted = [];
for (const packageId of packageIds) {
  const pkg = await queue.restartPackage(packageId, reason);
  if (pkg.stage !== "gemini_split") fail(`${packageId} is not ready for Gemini`);
  if (pkg.versions.gemini_split_prompt !== "m2-manual-gemini-v4") fail(`${packageId} changed task prompt unexpectedly`);
  if (pkg.versions.gemini_skill !== NIGHTG_ANTIGRAVITY_RULES.skill || pkg.versions.gemini_skill_sha256 !== NIGHTG_ANTIGRAVITY_RULES.skill_sha256) fail(`${packageId} did not adopt the approved Skill`);
  restarted.push(packageId);
}

const after = await queue.list();
const active = after.packages.filter((pkg) => pkg.status === "in-progress" && !pkg.stage.startsWith("needs_sol_"));
if (active.length !== 3 || active.some((pkg) => !packageIds.includes(pkg.package_id) || pkg.stage !== "gemini_split")) fail("the rerun batch is not the expected three Gemini packages");

process.stdout.write(`${JSON.stringify({
  status: "CHAT_PKG0011_0013_SKILL_RERUN_READY",
  skill: NIGHTG_ANTIGRAVITY_RULES.skill,
  skill_sha256: NIGHTG_ANTIGRAVITY_RULES.skill_sha256,
  prompt: PROVISIONAL_VERSIONS.gemini_split_prompt,
  restarted_packages: restarted,
}, null, 2)}\n`);
