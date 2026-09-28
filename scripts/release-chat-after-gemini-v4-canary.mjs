import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue, PROVISIONAL_VERSIONS } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const releaseReason = "sol-gemini-v4-canary-throttle-release-20260928";

function fail(message) { throw new Error(message); }
if (PROVISIONAL_VERSIONS.gemini_split_prompt !== "m2-manual-gemini-v4") fail("Gemini v4 is not active");
if (PROVISIONAL_VERSIONS.glm_review_prompt !== "m2-manual-glm-v3") fail("GLM v3 changed unexpectedly");

const queue = await M2ProvisionalQueue.open(queueRoot);
let state = await queue.state();
const pkg10 = state.packages.find((pkg) => pkg.package_id === "PKG-0010");
if (pkg10?.status !== "provisional-complete") fail("PKG-0010 is not complete");
if (pkg10.versions?.gemini_split_prompt !== "m2-manual-gemini-v4") fail("PKG-0010 is not the Gemini v4 canary");
if (pkg10.review?.boundary_review !== "PASS") fail("PKG-0010 boundary review is not PASS");
if (pkg10.review.navigation_slices.some((slice) => slice.boundary_issue === "internal_topic_mixture" || slice.suggested_cuts?.length)) fail("PKG-0010 still has an internal mixture signal");
if (pkg10.seam?.decision !== "MERGE_ACROSS_BLOCK" || pkg10.seam.review_basis?.glm?.signal_context?.conflicts?.length) fail("PKG-0010 seam is not a clean merge");

const restarted = [];
for (const pkg of state.packages.filter((item) => item.ordinal > pkg10.ordinal)) {
  const presented = await queue.package(pkg.package_id);
  if (presented.stage !== "awaiting_canary_release") continue;
  const released = await queue.restartPackage(pkg.package_id, releaseReason);
  if (released.stage !== "gemini_split" || released.versions.gemini_split_prompt !== "m2-manual-gemini-v4") fail(`${pkg.package_id} did not restart under Gemini v4`);
  restarted.push(pkg.package_id);
}

await queue.syncIncremental();
state = await queue.list();
const active = state.packages.filter((pkg) => pkg.status === "in-progress" && !pkg.stage.startsWith("needs_sol_"));
if (!active.length || active.length > 3) fail("ordinary production did not reopen within the three-package limit");
if (active.some((pkg) => pkg.stage !== "gemini_split")) fail("released packages are not ready for Gemini");

process.stdout.write(`${JSON.stringify({
  status: "CHAT_GEMINI_V4_ORDINARY_PRODUCTION_RELEASED",
  restarted_packages: restarted,
  active_packages: active.map((pkg) => pkg.package_id),
  in_flight: state.in_flight,
  tail: state.tail,
}, null, 2)}\n`);
