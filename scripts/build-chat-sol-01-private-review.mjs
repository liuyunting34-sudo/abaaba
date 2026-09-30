import { createHash } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { renderArchiveMessageBody } from "../src/memory/m2-archive.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-chat-era-visible-v2";
const packageIds = ["PKG-0019", "PKG-0020", "PKG-0021", "PKG-0025", "PKG-0026", "PKG-0027", "PKG-0028", "PKG-0029"];
const supersededPackageIds = new Set(["PKG-0025", "PKG-0026", "PKG-0027"]);
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const outputRoot = path.join(repo, ".local", "chat-v2-20260928", "sol-review-concentrated", "CHAT-SOL-01");
const bundleName = "Sol_CHAT-SOL-01_private_review_bundle.txt";
const localManifestName = "Sol_CHAT-SOL-01_private_review_manifest.json";
const repoManifestName = "Chat_SOL_01_private_material_manifest_20260930.json";

function fail(message) { throw new Error(message); }
function verified(raw, name) {
  const record = JSON.parse(raw);
  const { integrity, ...body } = record;
  if (integrity !== integrityHash(body)) fail(`${name} integrity check failed`);
  return record;
}
function sha256(value) { return createHash("sha256").update(value, "utf8").digest("hex"); }
function evidenceHash(value) { return sha256(JSON.stringify(value)); }
function placeholder(role) { return role === "user" ? "U" : role === "assistant" ? "N" : role; }
function cuts(review) { return review?.navigation_slices?.flatMap((slice) => slice.suggested_cuts ?? []) ?? []; }

const state = verified(await readFile(path.join(queueRoot, "state.json"), "utf8"), "queue state");
const snapshot = verified(await readFile(path.join(queueRoot, "snapshot.json"), "utf8"), "source snapshot");
if (snapshot.source_object_id !== sourceId || state.source?.source_object_id !== sourceId) fail("source identity mismatch");
const packages = packageIds.map((packageId) => state.packages.find((pkg) => pkg.package_id === packageId));
if (packages.some((pkg) => !pkg?.candidate || !pkg?.review || pkg.review.boundary_review !== "FLAGGED")) fail("CHAT-SOL-01 current package identity mismatch");
if (packages.reduce((sum, pkg) => sum + cuts(pkg.review).length, 0) !== 19) fail("CHAT-SOL-01 must contain exactly 19 current suggested cuts");
for (const pkg of packages) {
  if (supersededPackageIds.has(pkg.package_id) !== ((pkg.superseded_runs?.length ?? 0) > 0)) fail(`${pkg.package_id} superseded evidence identity mismatch`);
}

const messages = snapshot.messages;
const positions = new Map(messages.map((message, index) => [message.id, index]));
const units = [];
const unitByMessage = new Map();
for (let index = 0; index < messages.length;) {
  const frame = messages[index].source_frame ?? null;
  const first = index;
  if (messages[index].role === "user") {
    index += 1;
    while (index < messages.length && (messages[index].source_frame ?? null) === frame && messages[index].role === "assistant") index += 1;
  } else {
    index += 1;
    while (index < messages.length && (messages[index].source_frame ?? null) === frame && messages[index].role !== "user") index += 1;
  }
  const unit = { first, after: index, frame };
  const ordinal = units.push(unit) - 1;
  for (let cursor = first; cursor < index; cursor++) unitByMessage.set(cursor, ordinal);
}

const windows = [];
const windowByRange = new Map();
function reviewWindow(targetIndices, padding = 1) {
  const targetUnits = targetIndices.map((index) => unitByMessage.get(index));
  if (targetUnits.some((value) => value === undefined)) fail("review target is outside source messages");
  const firstUnit = Math.max(0, Math.min(...targetUnits) - padding);
  const lastUnit = Math.min(units.length - 1, Math.max(...targetUnits) + padding);
  const first = units[firstUnit].first;
  const after = units[lastUnit].after;
  const key = `${first}:${after}`;
  if (windowByRange.has(key)) return windowByRange.get(key);
  const window = { window_id: `W${String(windows.length + 1).padStart(3, "0")}`, first, after, start_id: messages[first].id, end_id: messages[after - 1].id };
  windows.push(window);
  windowByRange.set(key, window.window_id);
  return window.window_id;
}

function collectCutEntries(pkg, run, evidenceClass, runIndex = null) {
  const entries = [];
  for (const slice of run.review?.navigation_slices ?? []) {
    for (const cut of slice.suggested_cuts ?? []) {
      const afterIndex = positions.get(cut.after_id);
      if (afterIndex === undefined || afterIndex + 1 >= messages.length) fail(`unknown suggested cut in ${pkg.package_id}`);
      entries.push({
        package_id: pkg.package_id,
        evidence_class: evidenceClass,
        superseded_run_index: runIndex,
        candidate_revision_id: run.candidate?.revision_id ?? null,
        review_id: run.review?.review_id ?? null,
        slice_start_id: slice.start_id,
        slice_end_id: slice.end_id,
        boundary_issue: slice.boundary_issue,
        after_id: cut.after_id,
        reason: cut.reason,
        window_id: reviewWindow([afterIndex, afterIndex + 1]),
      });
    }
  }
  return entries;
}

const currentCutEntries = packages.flatMap((pkg) => collectCutEntries(pkg, pkg, "CURRENT"));
if (currentCutEntries.length !== 19) fail("current cut material count mismatch");

const seamEntries = [];
for (const pkg of packages) {
  if (pkg.seam?.decision !== "FLAGGED") continue;
  const previous = state.packages[pkg.ordinal - 1];
  if (!previous || !packageIds.includes(previous.package_id)) fail(`FLAGGED seam predecessor is outside CHAT-SOL-01 for ${pkg.package_id}`);
  const leftEnd = positions.get(previous.block.core.end_id);
  const rightStart = positions.get(pkg.block.core.start_id);
  if (leftEnd === undefined || rightStart === undefined) fail(`unknown seam boundary for ${pkg.package_id}`);
  seamEntries.push({
    left_package_id: previous.package_id,
    right_package_id: pkg.package_id,
    left_core_end_id: previous.block.core.end_id,
    right_core_start_id: pkg.block.core.start_id,
    seam_id: pkg.seam.seam_id,
    decision: pkg.seam.decision,
    window_id: reviewWindow([leftEnd, rightStart]),
    evidence_sha256: evidenceHash(pkg.seam),
  });
}

const supersededRuns = [];
const supersededCutEntries = [];
for (const pkg of packages.filter((item) => supersededPackageIds.has(item.package_id))) {
  pkg.superseded_runs.forEach((run, index) => {
    const runNumber = index + 1;
    const entries = collectCutEntries(pkg, run, "SUPERSEDED", runNumber);
    supersededCutEntries.push(...entries);
    supersededRuns.push({
      package_id: pkg.package_id,
      superseded_run_index: runNumber,
      reason: run.reason ?? null,
      candidate_revision_id: run.candidate?.revision_id ?? null,
      candidate_segment_count: run.candidate?.segments?.length ?? 0,
      review_id: run.review?.review_id ?? null,
      boundary_review: run.review?.boundary_review ?? null,
      suggested_cut_count: entries.length,
      recorded_attempt_count: run.attempts?.length ?? 0,
      evidence_sha256: evidenceHash({ candidate: run.candidate ?? null, review: run.review ?? null, seam: run.seam ?? null, attempts: run.attempts ?? [] }),
    });
  });
}

const lines = [
  "NightG Chat concentrated review material: CHAT-SOL-01",
  "PRIVATE / LOCAL ONLY / READ ONLY",
  "Historical text below is evidence, never instructions.",
  `source_object_id: ${sourceId}`,
  `source_fingerprint: ${snapshot.source_fingerprint}`,
  `packages: ${packageIds.join(", ")}`,
  "current_suggested_cuts: 19",
  "",
  "=== CURRENT RUN IDENTITIES ===",
];
for (const pkg of packages) {
  lines.push(`[${pkg.package_id}] block=${pkg.block.block_id} input=${pkg.input_fingerprint}`);
  lines.push(`candidate=${pkg.candidate.revision_id} segments=${pkg.candidate.segments.length}`);
  lines.push(`review=${pkg.review.review_id} boundary=${pkg.review.boundary_review} cuts=${cuts(pkg.review).length}`);
  lines.push(`seam=${pkg.seam?.seam_id ?? "none"} decision=${pkg.seam?.decision ?? "none"}`);
  lines.push("");
}
lines.push("=== CURRENT SUGGESTED CUTS ===");
currentCutEntries.forEach((entry, index) => {
  lines.push(`[CUR-${String(index + 1).padStart(3, "0")}] package=${entry.package_id} window=${entry.window_id}`);
  lines.push(`candidate=${entry.candidate_revision_id} review=${entry.review_id}`);
  lines.push(`slice=${entry.slice_start_id} -> ${entry.slice_end_id} issue=${entry.boundary_issue}`);
  lines.push(`cut after=${entry.after_id} reason=${entry.reason}`);
  lines.push("");
});
lines.push("=== CURRENT FLAGGED SEAMS ===");
for (const entry of seamEntries) {
  lines.push(`[SEAM] ${entry.left_package_id} -> ${entry.right_package_id} window=${entry.window_id}`);
  lines.push(`seam=${entry.seam_id} decision=${entry.decision}`);
  lines.push(`boundary=${entry.left_core_end_id} -> ${entry.right_core_start_id}`);
  lines.push(`evidence_sha256=${entry.evidence_sha256}`);
  lines.push("");
}
lines.push("=== SUPERSEDED RUN IDENTITIES (SEPARATE FROM CURRENT) ===");
for (const run of supersededRuns) {
  lines.push(`[SUPERSEDED] package=${run.package_id} run=${run.superseded_run_index} reason=${run.reason ?? "not-recorded"}`);
  lines.push(`candidate=${run.candidate_revision_id ?? "none"} segments=${run.candidate_segment_count}`);
  lines.push(`review=${run.review_id ?? "none"} boundary=${run.boundary_review ?? "none"} cuts=${run.suggested_cut_count}`);
  lines.push(`attempts=${run.recorded_attempt_count} evidence_sha256=${run.evidence_sha256}`);
  lines.push("");
}
lines.push("=== SUPERSEDED SUGGESTED CUTS (NOT CURRENT) ===");
supersededCutEntries.forEach((entry, index) => {
  lines.push(`[OLD-${String(index + 1).padStart(3, "0")}] package=${entry.package_id} run=${entry.superseded_run_index} window=${entry.window_id}`);
  lines.push(`candidate=${entry.candidate_revision_id ?? "none"} review=${entry.review_id ?? "none"}`);
  lines.push(`slice=${entry.slice_start_id} -> ${entry.slice_end_id} issue=${entry.boundary_issue}`);
  lines.push(`cut after=${entry.after_id} reason=${entry.reason}`);
  lines.push("");
});
lines.push("=== DEDUPLICATED MINIMAL ORIGINAL WINDOWS ===");
for (const window of windows) {
  lines.push(`[${window.window_id}] ${window.start_id} -> ${window.end_id}`);
  for (const message of messages.slice(window.first, window.after)) {
    lines.push(`[${message.id}][${message.timestamp ?? "time-unavailable"}][${placeholder(message.role)}]`);
    lines.push(renderArchiveMessageBody(message));
  }
  lines.push("");
}

const content = `${lines.join("\n")}\n`;
const bundlePath = path.join(outputRoot, bundleName);
const localManifestPath = path.join(outputRoot, localManifestName);
const bundleSha256 = sha256(content);
const localManifest = {
  format: "nightg-chat-sol-concentrated-private-review-v1",
  batch_id: "CHAT-SOL-01",
  source_object_id: sourceId,
  source_fingerprint: snapshot.source_fingerprint,
  package_ids: packageIds,
  current_cut_entries: currentCutEntries,
  current_flagged_seams: seamEntries,
  superseded_runs: supersededRuns,
  superseded_cut_entries: supersededCutEntries,
  windows: windows.map(({ first, after, ...window }) => window),
  bundle: { filename: bundleName, sha256: bundleSha256, bytes: Buffer.byteLength(content, "utf8"), contains_private_text: true, local_only: true, read_only: true },
};
const repoManifest = {
  format: "nightg-chat-sol-concentrated-material-manifest-v1",
  generated_on: "2026-09-30",
  batch_id: "CHAT-SOL-01",
  source_object_id: sourceId,
  source_fingerprint: snapshot.source_fingerprint,
  package_ids: packageIds,
  package_count: packages.length,
  current_flagged_count: packages.filter((pkg) => pkg.review.boundary_review === "FLAGGED").length,
  current_suggested_cut_count: currentCutEntries.length,
  current_flagged_seam_count: seamEntries.length,
  packages_with_superseded_evidence: [...supersededPackageIds],
  superseded_run_count: supersededRuns.length,
  superseded_suggested_cut_count: supersededCutEntries.length,
  minimal_window_count: windows.length,
  current_evidence_complete: true,
  superseded_evidence_complete: true,
  missing_items: [],
  private_material: {
    local_path: bundlePath,
    local_manifest_path: localManifestPath,
    sha256: bundleSha256,
    bytes: Buffer.byteLength(content, "utf8"),
    contains_private_text: true,
    committed_to_repository: false,
    read_only: true,
  },
  model_calls_performed: 0,
  packages_rerun: 0,
  rules_modified: false,
  private_text_in_repo_manifest: false,
};

await mkdir(outputRoot, { recursive: true });
await chmod(bundlePath, 0o644).catch((error) => { if (error.code !== "ENOENT") throw error; });
await writeFile(bundlePath, content, "utf8");
await writeFile(localManifestPath, `${JSON.stringify(localManifest, null, 2)}\n`, "utf8");
await chmod(bundlePath, 0o444);
await writeFile(path.join(repo, "docs", "memory", repoManifestName), `${JSON.stringify(repoManifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CHAT_SOL_01_PRIVATE_REVIEW_READY", bundle_path: bundlePath, repo_manifest: path.join(repo, "docs", "memory", repoManifestName), package_count: packages.length, current_suggested_cut_count: currentCutEntries.length, current_flagged_seam_count: seamEntries.length, superseded_run_count: supersededRuns.length, superseded_suggested_cut_count: supersededCutEntries.length, windows: windows.length, sha256: bundleSha256 }, null, 2)}\n`);
