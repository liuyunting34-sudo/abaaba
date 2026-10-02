import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { integrityHash } from "../src/memory/contracts.mjs";
import { validateRealDiaryEvidence } from "../src/memory/diary-real.mjs";

const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const requiredPath = name => { const value = arg(name); if (!value) throw new Error(`--${name}=<path> is required`); return path.resolve(value); };
const statePath = requiredPath("state"), prepPath = requiredPath("prep"), privateOutput = requiredPath("private-output"), manifestOutput = requiredPath("manifest-output");
const stateBytes = await readFile(statePath), state = JSON.parse(stateBytes.toString("utf8")), prep = JSON.parse(await readFile(prepPath, "utf8"));
const pkg = state.package;
if (pkg?.status !== "dual_pass" || pkg.consensus !== "DUAL_PASS") throw new Error("revision 2 delta is not a frozen DUAL_PASS");
const evidence = validateRealDiaryEvidence(pkg.evidence);
if (evidence.batch_id !== prep.batch_id || evidence.first_level_unit_ids.length !== 1 || evidence.first_level_unit_ids[0] !== prep.current.first_level_unit.unit_id) throw new Error("revision 2 delta evidence differs from frozen prep");
if (!pkg.primary?.raw || !pkg.reviewers?.glm?.raw || !pkg.reviewers?.grok?.raw || pkg.formal_review?.status !== "PASS" || pkg.formal_review.flags?.length) throw new Error("revision 2 delta result is incomplete");

const sha256 = value => createHash("sha256").update(value).digest("hex");
const metadata = { schema_version: "real-diary-source-revision2-private-result-v1", display_id: prep.display_id, batch_id: prep.batch_id, runtime_identity: state.runtime_identity, runtime_identity_hash: state.runtime_identity_hash, source_advance_proof: prep.source_advance_proof, preflight: pkg.preflight, final_evidence: evidence };
const sections = [
  ["METADATA", JSON.stringify(metadata, null, 2)],
  ["ORIGINAL_RENDERED_UNIT", prep.original_input.trimEnd()],
  ["GEMINI_RAW", pkg.primary.raw],
  ["GEMINI_NORMALIZED", JSON.stringify(pkg.primary.normalized, null, 2)],
  ["GLM_RAW", pkg.reviewers.glm.raw],
  ["GLM_NORMALIZED", JSON.stringify(pkg.reviewers.glm.normalized, null, 2)],
  ["GROK_RAW", pkg.reviewers.grok.raw],
  ["GROK_NORMALIZED", JSON.stringify(pkg.reviewers.grok.normalized, null, 2)],
  ["FORMAL_REVIEW", JSON.stringify(pkg.formal_review, null, 2)],
];
const privateBody = `${sections.map(([name, body]) => `===== ${name} =====\n${body}`).join("\n\n")}\n`;
await mkdir(path.dirname(privateOutput), { recursive: true });
await writeFile(privateOutput, privateBody, "utf8");

const manifest = {
  schema_version: "real-diary-source-revision-supersession-v1",
  contains_private_body: false,
  logical_source_key: "daily:v0.4:2026-10-01",
  diary_object_id: prep.current.canonical_input.objectId,
  change_class: "source_advance",
  change_detail: "append_after_mechanically_verified_line_ending_normalization",
  previous: {
    canonical_revision: 1,
    source_hash: prep.previous.source_document_hash,
    unit_id: prep.previous.first_level_unit.unit_id,
    historical_package_id: "DIARY-FULL-05",
    final_evidence_ref: "docs/memory/Diary_full_review_result_manifest_20261002.json",
    resolution_ref: "docs/memory/Diary_full_02_05_manual_resolution_manifest_20261002.json",
    resolution_id: "diary.manual.full.05.2026-10-02.v1",
    resolution_hash: "aef21c29fa9e734252202edc06c27dd2e276707b5e9e12cf629799ed70251592",
  },
  current: {
    canonical_revision: 2,
    source_hash: prep.current.source_document_hash,
    unit_id: prep.current.first_level_unit.unit_id,
    source_range: prep.current.first_level_unit.source_range,
    delta_package_id: prep.display_id,
    batch_id: prep.batch_id,
    canonical_input_fingerprint: evidence.canonical_input_fingerprint,
    final_evidence_kind: evidence.kind,
    final_evidence_hash: integrityHash(evidence),
    consensus_status: evidence.consensus_status,
    final_status: evidence.final_status,
  },
  prefix_proof: prep.source_advance_proof,
  private_result: { filename: path.basename(privateOutput), bytes: Buffer.byteLength(privateBody, "utf8"), sha256: sha256(privateBody) },
  execution_state: { filename: path.basename(statePath), bytes: stateBytes.length, sha256: sha256(stateBytes) },
  current_selection_revision: 2,
  supersedes_for_current_selection_revision: 1,
  historical_revision_retained: true,
  old_package_mutated: false,
  other_90_units_mutated: false,
  store_import_started: false,
  m7_started: false,
};
manifest.manifest_hash = integrityHash(manifest);
await mkdir(path.dirname(manifestOutput), { recursive: true });
await writeFile(manifestOutput, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ private_output: privateOutput, manifest_output: manifestOutput, consensus_status: evidence.consensus_status, final_status: evidence.final_status, span_count: pkg.formal_review.units[0].spans.length, manifest_hash: manifest.manifest_hash }, null, 2)}\n`);
