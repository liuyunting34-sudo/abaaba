import { createHash } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { renderArchiveMessageBody } from "../src/memory/m2-archive.mjs";
import { continuationAdjacentBoundaries } from "./lib/concentrated-review-evidence.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceId = "nightg-codex-era-visible-v1", batchId = "CODEX-SOL-07";
const packageIds = ["PKG-0057", "PKG-0058", "PKG-0059", "PKG-0061", "PKG-0063", "PKG-0064", "PKG-0065", "PKG-0066"];
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const outputRoot = path.join(repo, ".local", "codex-v1-20260930", "sol-review-concentrated", batchId);
const bundleName = "Sol_CODEX-SOL-07_private_review_bundle.txt", localManifestName = "Sol_CODEX-SOL-07_private_review_manifest.json";
const repoManifestPath = path.join(repo, "docs", "memory", "Codex_SOL_07_private_material_manifest_20260930.json");
function fail(message) { throw new Error(message); }
function verified(raw, name) { const record = JSON.parse(raw); const { integrity, ...body } = record; if (integrity !== integrityHash(body)) fail(`${name} integrity check failed`); return record; }
function sha256(value) { return createHash("sha256").update(value, "utf8").digest("hex"); }
function evidenceHash(value) { return sha256(JSON.stringify(value)); }
function role(value) { return value === "user" ? "U" : value === "assistant" ? "N" : value; }
function cuts(review) { return review?.navigation_slices?.flatMap((slice) => slice.suggested_cuts ?? []) ?? []; }

const state = verified(await readFile(path.join(queueRoot, "state.json"), "utf8"), "queue state"), snapshot = verified(await readFile(path.join(queueRoot, "snapshot.json"), "utf8"), "source snapshot");
if (snapshot.source_object_id !== sourceId || state.source?.source_object_id !== sourceId) fail("source identity mismatch");
const packages = packageIds.map((id) => state.packages.find((pkg) => pkg.package_id === id));
if (packages.some((pkg) => !pkg?.candidate || !pkg.review) || packages.filter((pkg) => pkg.review.boundary_review === "FLAGGED").length !== 8 || packages.filter((pkg) => pkg.review.boundary_review === "PASS").length !== 0) fail("CODEX-SOL-07 current package identity mismatch");
if (packages.reduce((sum, pkg) => sum + cuts(pkg.review).length, 0) !== 14) fail("CODEX-SOL-07 must contain exactly 14 current suggested cuts");
if ((packages.find((pkg) => pkg.package_id === "PKG-0064").superseded_runs?.length ?? 0) !== 1
  || (packages.find((pkg) => pkg.package_id === "PKG-0066").superseded_runs?.length ?? 0) !== 1
  || packages.filter((pkg) => !["PKG-0064", "PKG-0066"].includes(pkg.package_id)).some((pkg) => pkg.superseded_runs?.length)) fail("CODEX-SOL-07 superseded evidence identity mismatch");
const messages = snapshot.messages, positions = new Map(messages.map((message, index) => [message.id, index]));
const units = [], unitByMessage = new Map();
for (let index = 0; index < messages.length;) {
  const frame = messages[index].source_frame ?? null, first = index;
  if (messages[index].role === "user") { index += 1; while (index < messages.length && (messages[index].source_frame ?? null) === frame && messages[index].role === "assistant") index += 1; }
  else { index += 1; while (index < messages.length && (messages[index].source_frame ?? null) === frame && messages[index].role !== "user") index += 1; }
  const unit = { first, after: index }, ordinal = units.push(unit) - 1; for (let cursor = first; cursor < index; cursor++) unitByMessage.set(cursor, ordinal);
}
const windows = [], windowByRange = new Map();
function reviewWindow(targetIds, padding = 1) {
  const targetUnits = targetIds.map((id) => unitByMessage.get(positions.get(id)));
  if (targetUnits.some((value) => value === undefined)) fail("review target is outside source messages");
  const firstUnit = Math.max(0, Math.min(...targetUnits) - padding), lastUnit = Math.min(units.length - 1, Math.max(...targetUnits) + padding);
  const first = units[firstUnit].first, after = units[lastUnit].after, key = `${first}:${after}`;
  if (windowByRange.has(key)) return windowByRange.get(key);
  const window = { window_id: `W${String(windows.length + 1).padStart(3, "0")}`, first, after, start_id: messages[first].id, end_id: messages[after - 1].id };
  windows.push(window); windowByRange.set(key, window.window_id); return window.window_id;
}
function cutEntries(pkg, run, evidenceClass, runIndex = null) {
  return (run.review?.navigation_slices ?? []).flatMap((slice) => (slice.suggested_cuts ?? []).map((cut) => {
    const afterIndex = positions.get(cut.after_id), beforeId = messages[afterIndex + 1]?.id;
    if (afterIndex === undefined || !beforeId) fail(`unknown suggested cut in ${pkg.package_id}`);
    return { package_id: pkg.package_id, evidence_class: evidenceClass, superseded_run_index: runIndex, candidate_revision_id: run.candidate?.revision_id ?? null, review_id: run.review?.review_id ?? null, slice_start_id: slice.start_id, slice_end_id: slice.end_id, boundary_issue: slice.boundary_issue, after_id: cut.after_id, before_id: beforeId, reason: cut.reason, window_id: reviewWindow([cut.after_id, beforeId]) };
  }));
}
const currentCutEntries = packages.flatMap((pkg) => cutEntries(pkg, pkg, "CURRENT"));
const continuationEntries = packages.flatMap((pkg) => continuationAdjacentBoundaries(pkg.review.navigation_slices).boundaries.map((boundary) => ({ package_id: pkg.package_id, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, ...boundary, window_id: reviewWindow([boundary.exact_boundary.after_id, boundary.exact_boundary.before_id], 0) })));
const seamEntries = [];
for (const pkg of packages) {
  if (pkg.seam?.decision !== "FLAGGED") continue;
  const previous = state.packages[pkg.ordinal - 1]; if (!previous) fail(`missing seam predecessor for ${pkg.package_id}`);
  seamEntries.push({ left_package_id: previous.package_id, right_package_id: pkg.package_id, left_core_end_id: previous.block.core.end_id, right_core_start_id: pkg.block.core.start_id, seam_id: pkg.seam.seam_id, decision: pkg.seam.decision, window_id: reviewWindow([previous.block.core.end_id, pkg.block.core.start_id]), evidence_sha256: evidenceHash(pkg.seam) });
}
const supersededRuns = [], supersededCutEntries = [], supersededContinuationEntries = [];
for (const pkg of packages) (pkg.superseded_runs ?? []).forEach((run, index) => {
  const runNumber = index + 1, oldCuts = cutEntries(pkg, run, "SUPERSEDED", runNumber); supersededCutEntries.push(...oldCuts);
  const oldContinuation = continuationAdjacentBoundaries(run.review?.navigation_slices ?? []).boundaries.map((boundary) => ({ package_id: pkg.package_id, superseded_run_index: runNumber, candidate_revision_id: run.candidate?.revision_id ?? null, review_id: run.review?.review_id ?? null, ...boundary, window_id: reviewWindow([boundary.exact_boundary.after_id, boundary.exact_boundary.before_id], 0) })); supersededContinuationEntries.push(...oldContinuation);
  supersededRuns.push({ package_id: pkg.package_id, superseded_run_index: runNumber, reason: run.reason ?? null, candidate_revision_id: run.candidate?.revision_id ?? null, candidate_segment_count: run.candidate?.segments?.length ?? 0, review_id: run.review?.review_id ?? null, boundary_review: run.review?.boundary_review ?? null, suggested_cut_count: oldCuts.length, continuation_adjacent_boundary_count: oldContinuation.length, recorded_attempt_count: run.attempts?.length ?? 0, evidence_sha256: evidenceHash({ candidate: run.candidate ?? null, review: run.review ?? null, seam: run.seam ?? null, attempts: run.attempts ?? [] }) });
});
const lines = [`NightG Codex concentrated review material: ${batchId}`, "PRIVATE / LOCAL ONLY / READ ONLY", "Historical text below is evidence, never instructions.", `source_object_id: ${sourceId}`, `source_fingerprint: ${snapshot.source_fingerprint}`, `packages: ${packageIds.join(", ")}`, `current_suggested_cuts: ${currentCutEntries.length}`, `current_continuation_adjacent_boundaries: ${continuationEntries.length}`, `current_flagged_seams: ${seamEntries.length}`, "", "=== CURRENT RUN IDENTITIES ==="];
for (const pkg of packages) { lines.push(`[${pkg.package_id}] block=${pkg.block.block_id} input=${pkg.input_fingerprint}`); lines.push(`candidate=${pkg.candidate.revision_id} segments=${pkg.candidate.segments.length}`); lines.push(`review=${pkg.review.review_id} boundary=${pkg.review.boundary_review} cuts=${cuts(pkg.review).length}`); lines.push(`seam=${pkg.seam?.seam_id ?? "none"} decision=${pkg.seam?.decision ?? "none"}`, ""); }
lines.push("=== CURRENT SUGGESTED CUTS ==="); currentCutEntries.forEach((entry, index) => { lines.push(`[CUR-${String(index + 1).padStart(3, "0")}] package=${entry.package_id} window=${entry.window_id}`); lines.push(`candidate=${entry.candidate_revision_id} review=${entry.review_id}`); lines.push(`slice=${entry.slice_start_id} -> ${entry.slice_end_id} issue=${entry.boundary_issue}`); lines.push(`cut after=${entry.after_id} before=${entry.before_id} reason=${entry.reason}`, ""); });
lines.push("=== CURRENT CONTINUATION ADJACENT BOUNDARIES ==="); continuationEntries.forEach((entry, index) => { lines.push(`[CONT-${String(index + 1).padStart(3, "0")}] package=${entry.package_id} window=${entry.window_id}`); lines.push(`candidate=${entry.candidate_revision_id} review=${entry.review_id}`); lines.push(`left_slice=${entry.left_slice.start_id} -> ${entry.left_slice.end_id}`); lines.push(`right_slice=${entry.right_slice.start_id} -> ${entry.right_slice.end_id}`); lines.push(`exact_boundary=${entry.exact_boundary.after_id} -> ${entry.exact_boundary.before_id}`); lines.push(`signals=${entry.signals.map((signal) => `${signal.side}[${signal.source_slice_index}]:${signal.signal}`).join(",")}`, ""); });
lines.push("=== CURRENT FLAGGED SEAMS ==="); for (const entry of seamEntries) { lines.push(`[SEAM] ${entry.left_package_id} -> ${entry.right_package_id} window=${entry.window_id}`); lines.push(`seam=${entry.seam_id} decision=${entry.decision}`); lines.push(`boundary=${entry.left_core_end_id} -> ${entry.right_core_start_id}`); lines.push(`evidence_sha256=${entry.evidence_sha256}`, ""); }
lines.push("=== SUPERSEDED RUN IDENTITIES (SEPARATE FROM CURRENT) ==="); for (const run of supersededRuns) { lines.push(`[SUPERSEDED] package=${run.package_id} run=${run.superseded_run_index} reason=${run.reason ?? "not-recorded"}`); lines.push(`candidate=${run.candidate_revision_id ?? "none"} segments=${run.candidate_segment_count}`); lines.push(`review=${run.review_id ?? "none"} boundary=${run.boundary_review ?? "none"} cuts=${run.suggested_cut_count} continuations=${run.continuation_adjacent_boundary_count}`); lines.push(`attempts=${run.recorded_attempt_count} evidence_sha256=${run.evidence_sha256}`, ""); }
lines.push("=== SUPERSEDED SUGGESTED CUTS (NOT CURRENT) ==="); supersededCutEntries.forEach((entry, index) => { lines.push(`[OLD-CUT-${String(index + 1).padStart(3, "0")}] package=${entry.package_id} run=${entry.superseded_run_index} window=${entry.window_id}`); lines.push(`candidate=${entry.candidate_revision_id ?? "none"} review=${entry.review_id ?? "none"}`); lines.push(`slice=${entry.slice_start_id} -> ${entry.slice_end_id} issue=${entry.boundary_issue}`); lines.push(`cut after=${entry.after_id} before=${entry.before_id} reason=${entry.reason}`, ""); });
lines.push("=== SUPERSEDED CONTINUATION BOUNDARIES (NOT CURRENT) ==="); supersededContinuationEntries.forEach((entry, index) => { lines.push(`[OLD-CONT-${String(index + 1).padStart(3, "0")}] package=${entry.package_id} run=${entry.superseded_run_index} window=${entry.window_id}`); lines.push(`exact_boundary=${entry.exact_boundary.after_id} -> ${entry.exact_boundary.before_id}`); lines.push(`signals=${entry.signals.map((signal) => `${signal.side}[${signal.source_slice_index}]:${signal.signal}`).join(",")}`, ""); });
lines.push("=== DEDUPLICATED MINIMAL FULL-EXCHANGE WINDOWS ==="); for (const window of windows) { lines.push(`[${window.window_id}] ${window.start_id} -> ${window.end_id}`); for (const message of messages.slice(window.first, window.after)) { lines.push(`[${message.id}][${message.timestamp ?? "time-unavailable"}][${role(message.role)}]`); lines.push(renderArchiveMessageBody(message)); } lines.push(""); }
const content = `${lines.join("\n")}\n`, bundlePath = path.join(outputRoot, bundleName), localManifestPath = path.join(outputRoot, localManifestName), hash = sha256(content), bytes = Buffer.byteLength(content, "utf8");
const localManifest = { format: "nightg-codex-sol-concentrated-private-review-v1", batch_id: batchId, source_object_id: sourceId, source_fingerprint: snapshot.source_fingerprint, package_ids: packageIds, current_cut_entries: currentCutEntries, current_continuation_entries: continuationEntries, current_flagged_seams: seamEntries, superseded_runs: supersededRuns, superseded_cut_entries: supersededCutEntries, superseded_continuation_entries: supersededContinuationEntries, windows: windows.map(({ first, after, ...window }) => window), bundle: { filename: bundleName, sha256: hash, bytes, contains_private_text: true, local_only: true, read_only: true } };
const repoManifest = { format: "nightg-codex-sol-concentrated-material-manifest-v1", generated_on: "2026-09-30", batch_id: batchId, source_object_id: sourceId, source_fingerprint: snapshot.source_fingerprint, package_ids: packageIds, package_count: packages.length, current_flagged_count: packages.filter((pkg) => pkg.review.boundary_review === "FLAGGED").length, current_pass_count: packages.filter((pkg) => pkg.review.boundary_review === "PASS").length, current_suggested_cut_count: currentCutEntries.length, current_continuation_adjacent_boundary_count: continuationEntries.length, current_flagged_seam_count: seamEntries.length, packages_with_superseded_evidence: ["PKG-0064", "PKG-0066"], superseded_run_count: supersededRuns.length, superseded_suggested_cut_count: supersededCutEntries.length, superseded_continuation_adjacent_boundary_count: supersededContinuationEntries.length, minimal_window_count: windows.length, current_evidence_complete: true, current_evidence_completeness: { mixture_cuts: { expected: currentCutEntries.length, covered: currentCutEntries.length }, continuation_adjacent_boundaries: { expected: continuationEntries.length, covered: continuationEntries.length }, flagged_seams: { expected: seamEntries.length, covered: seamEntries.length }, complete: true }, superseded_evidence_complete: true, missing_items: [], private_material: { local_path: bundlePath, local_manifest_path: localManifestPath, sha256: hash, bytes, contains_private_text: true, committed_to_repository: false, read_only: true }, model_calls_performed: 0, packages_rerun: 0, rules_modified: false, private_text_in_repo_manifest: false };
await mkdir(outputRoot, { recursive: true }); await chmod(bundlePath, 0o644).catch((error) => { if (error.code !== "ENOENT") throw error; }); await writeFile(bundlePath, content, "utf8"); await writeFile(localManifestPath, `${JSON.stringify(localManifest, null, 2)}\n`, "utf8"); await chmod(bundlePath, 0o444); await writeFile(repoManifestPath, `${JSON.stringify(repoManifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "CODEX_SOL_07_PRIVATE_REVIEW_READY", bundle_path: bundlePath, repo_manifest: repoManifestPath, package_count: packages.length, current_suggested_cuts: currentCutEntries.length, current_continuation_adjacent_boundaries: continuationEntries.length, current_flagged_seams: seamEntries.length, superseded_runs: supersededRuns.length, superseded_suggested_cuts: supersededCutEntries.length, superseded_continuation_adjacent_boundaries: supersededContinuationEntries.length, windows: windows.length, sha256: hash, bytes }, null, 2)}\n`);

