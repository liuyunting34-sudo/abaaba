import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const date = "20260930";
const routingPath = path.join(repo, "docs", "memory", `Chat_Codex全量处理与最终分流清单_${date}.json`);
const outputPath = path.join(repo, "docs", "memory", `Chat_Codex最终异常包事实矩阵_${date}.json`);
const configs = [
  { source: "chat", source_object_id: "nightg-chat-era-visible-v2", package_ids: ["PKG-0024"] },
  { source: "codex", source_object_id: "nightg-codex-era-visible-v1", package_ids: ["PKG-0012", "PKG-0015", "PKG-0019", "PKG-0022", "PKG-0031", "PKG-0035", "PKG-0062", "PKG-0040"] },
];

function fail(message) { throw new Error(message); }
function sha256(value) { return createHash("sha256").update(JSON.stringify(value)).digest("hex"); }
function checked(raw, name) {
  const record = JSON.parse(raw), { integrity, ...body } = record;
  if (integrity !== integrityHash(body)) fail(`${name} integrity check failed`);
  return record;
}
function attemptSummary(attempts = []) {
  return {
    recorded_count: attempts.length,
    valid_count: attempts.filter((attempt) => attempt.valid).length,
    by_kind: Object.fromEntries([...new Set(attempts.map((attempt) => attempt.kind))].map((kind) => [kind, {
      recorded: attempts.filter((attempt) => attempt.kind === kind).length,
      valid: attempts.filter((attempt) => attempt.kind === kind && attempt.valid).length,
    }])),
  };
}
function evidenceSummary(run) {
  return {
    candidate_exists: Boolean(run?.candidate),
    candidate_revision_id: run?.candidate?.revision_id ?? null,
    candidate_segment_count: run?.candidate?.segments?.length ?? null,
    review_exists: Boolean(run?.review),
    review_id: run?.review?.review_id ?? null,
    boundary_review: run?.review?.boundary_review ?? null,
    suggested_cut_count: run?.review?.navigation_slices?.flatMap((slice) => slice.suggested_cuts ?? []).length ?? null,
    seam_exists: Boolean(run?.seam),
    seam_id: run?.seam?.seam_id ?? null,
    seam_decision: run?.seam?.decision ?? null,
    attempts: attemptSummary(run?.attempts),
    evidence_sha256: sha256({ candidate: run?.candidate ?? null, review: run?.review ?? null, seam: run?.seam ?? null, attempts: run?.attempts ?? [] }),
  };
}

const routing = JSON.parse(await readFile(routingPath, "utf8"));
const records = [];
for (const config of configs) {
  const statePath = path.join(repo, ".local", "m2-provisional", "sources", config.source_object_id, "m2-provisional", "state.json");
  const state = checked(await readFile(statePath, "utf8"), `${config.source} state`);
  const routedSource = routing.sources.find((item) => item.source === config.source);
  if (!routedSource) fail(`missing ${config.source} routing source`);
  for (const packageId of config.package_ids) {
    const pkg = state.packages.find((item) => item.package_id === packageId), routed = routedSource.packages.find((item) => item.package_id === packageId);
    if (!pkg || !routed) fail(`${config.source} ${packageId} identity missing`);
    if (!['hard_deferred', 'execution_failed'].includes(routed.route)) fail(`${config.source} ${packageId} is not an anomaly route`);
    const next = state.packages[pkg.ordinal + 1];
    const blocked = [];
    if (config.source === "codex" && packageId === "PKG-0062") blocked.push({ package_id: "PKG-0063", dependency: "predecessor_review_and_existing_flagged_seam", status: "OPEN" });
    if (config.source === "codex" && packageId === "PKG-0040") blocked.push({ package_id: "PKG-0041", dependency: "deferred_left_seam", status: next?.left_seam_deferral?.status ?? "UNKNOWN" });
    let missing_capability = "whole_package_semantic_split";
    if (!pkg.review) missing_capability = "review";
    if (routed.route === "execution_failed") missing_capability = "execution";
    else if (pkg.seam?.decision === "FLAGGED" && !pkg.resolutions?.seam) missing_capability = "whole_package_semantic_split_and_seam";
    records.push({
      source: config.source,
      source_object_id: config.source_object_id,
      package_id: packageId,
      ordinal: pkg.ordinal,
      input_fingerprint: pkg.input_fingerprint,
      block_id: pkg.block.block_id,
      current_route: routed.route,
      reason_code: routed.reason_code,
      status: pkg.status,
      current: evidenceSummary(pkg),
      boundary_resolution_exists: Boolean(pkg.resolutions?.boundary),
      seam_resolution_exists: Boolean(pkg.resolutions?.seam),
      superseded_evidence_exists: Boolean(pkg.superseded_runs?.length),
      superseded_run_count: pkg.superseded_runs?.length ?? 0,
      superseded_runs: (pkg.superseded_runs ?? []).map((run, index) => ({ superseded_run_index: index + 1, reason: run.reason ?? null, ...evidenceSummary(run) })),
      diagnostic_rerun_allowance: routed.route === "hard_deferred" ? { allowed: 1, used: pkg.superseded_runs?.length ?? 0, exhausted: (pkg.superseded_runs?.length ?? 0) >= 1 } : { allowed: null, used: 0, exhausted: null, note: "execution_failed route had no pre-authorized diagnostic rerun" },
      blocked_successors_or_seams: blocked,
      missing_capability,
    });
  }
}

if (records.length !== 9 || records.filter((record) => record.current_route === "hard_deferred").length !== 8 || records.filter((record) => record.current_route === "execution_failed").length !== 1) fail("final anomaly matrix coverage mismatch");
const manifest = {
  format: "nightg-chat-codex-final-anomaly-fact-matrix-v1",
  generated_on: "2026-09-30",
  decision_basis: "docs/memory/Sol_CODEX_SOL_08集中语义裁决_20260930.md",
  package_count: records.length,
  route_counts: { hard_deferred: 8, execution_failed: 1 },
  dependency_count: records.reduce((sum, record) => sum + record.blocked_successors_or_seams.length, 0),
  packages: records,
  facts_only: true,
  model_calls_performed: 0,
  packages_rerun: 0,
  raw_model_outputs_included: false,
  private_conversation_text_included: false,
};
await writeFile(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ status: "FINAL_ANOMALY_FACT_MATRIX_READY", output_path: outputPath, package_count: records.length, route_counts: manifest.route_counts, dependency_count: manifest.dependency_count }, null, 2)}\n`);
