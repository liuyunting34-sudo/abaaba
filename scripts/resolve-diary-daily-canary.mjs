import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { buildDiaryManualResolution, buildFinalDiaryPlan, validateDiaryPrimaryOutput, validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const required = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return path.resolve(value); };
const sourcePath = required("source"), privateOutputPath = required("private-output"), manifestPath = required("manifest-output");
const sha256 = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const packageId = "DIARY-CANARY-DAILY", resolutionId = "diary.manual.daily.2026-06-25.v1";

const sourceText = await readFile(sourcePath, "utf8"), source = JSON.parse(sourceText);
if (source.package_id !== packageId || source.schema_version !== "real-diary-external-dual-review-result-v1") throw new Error("unexpected DAILY dual-review source artifact");
const prep = JSON.parse(await readFile(path.join(repo, ".local", "diary-real-prep", "private-prepared-diary.json"), "utf8"));
const canary = prep.canaries.find((item) => item.canary_id === packageId); if (!canary) throw new Error("missing prepared DAILY canary");
const rendered = canary.rendered_unit, document = prep.documents.find((item) => item.canonical_input.objectId === rendered.diary_object_id); if (!document) throw new Error("missing prepared DAILY canonical document");
const primary = validateDiaryPrimaryOutput(JSON.parse(source.GEMINI_RAW), [rendered], packageId);
const glm = validateDiaryReviewOutput(JSON.parse(source.GLM_RAW), primary, packageId), grok = validateDiaryReviewOutput(JSON.parse(source.GROK_RAW), primary, packageId);
for (const [label, actual, frozen] of [["Gemini", primary, source.GEMINI_NORMALIZED], ["GLM", glm, source.GLM_NORMALIZED], ["Grok", grok, source.GROK_NORMALIZED]]) if (integrityHash(actual) !== integrityHash(frozen)) throw new Error(`${label} normalized evidence differs from frozen source artifact`);
const rules = JSON.parse(await readFile(path.join(repo, "docs", "memory", "diary-rules", "rules-snapshot-manifest.json"), "utf8"));
const canaryManifest = JSON.parse(await readFile(path.join(repo, "docs", "memory", "Diary_real_canary_result_manifest_20261001.json"), "utf8")), original = canaryManifest.results.find((item) => item.package_id === packageId);
if (!original || original.canonical_input_fingerprint !== canary.canonical_input_fingerprint) throw new Error("DAILY canary identity differs from frozen manifest");
const sourceEvidence = {
  schema_version: "real-diary-manual-source-evidence-v1", source_schema_version: source.schema_version, source_artifact_hash: sha256(sourceText), evidence_class: source.evidence_class,
  retroactive_formal_evidence: source.retroactive_formal_evidence, canonical_input_fingerprint: original.canonical_input_fingerprint,
  models: { primary: source.model_identities.primary, glm: source.model_identities.glm, grok: source.model_identities.grok },
  prompt_versions: { primary: original.segmentation_prompt_version, review: original.review_prompt_version }, review_rules_hash: rules.second_read.thin_review_rules.sha256,
  raw_output_hashes: { primary: source.raw_output_hashes.gemini, glm: source.raw_output_hashes.glm, grok: source.raw_output_hashes.grok },
};
const decisions = [
  { reviewer: "grok", flag_index: 0, disposition: "REJECT_FLAG", reason_code: "source_heading_excluded_from_semantic_segmentation", action: null },
  { reviewer: "grok", flag_index: 1, disposition: "ACCEPT_FLAG", reason_code: "event_anchors_replace_incidental_person", action: { kind: "replace_attribution", unit_id: rendered.unit_id, span_index: 4, attribution_scope: "multi_anchor", attribution_anchors: ["556", "熊感"] } },
  { reviewer: "grok", flag_index: 2, disposition: "ACCEPT_FLAG", reason_code: "resolve_pronoun_with_minimal_context", action: { kind: "replace_context", unit_id: rendered.unit_id, span_index: 7, standalone_coherent: false, context_required: true, context_state: "resolved", required_context: [{ start: { marker: "L00020", offset: 6 }, end: { marker: "L00020", offset: 16 } }] } },
];
const built = buildDiaryManualResolution({ primary, glmReview: glm, grokReview: grok, renderedUnits: [rendered], sourceEvidence, resolution: { schema_version: "real-diary-manual-resolution-v1", resolution_id: resolutionId, decision_authority: "qingling", prepared_by: "qichi", decisions } });
const finalPlan = buildFinalDiaryPlan({ canonical: document.canonical_input, firstLevelUnits: document.first_level_units.filter((unit) => unit.unit_id === rendered.unit_id), review: built.formal_review, evidence: built.evidence });
const privateBody = { schema_version: "real-diary-manual-resolution-result-v1", created_on: "2026-10-02", package_id: packageId, source_evidence: sourceEvidence, resolution: built.resolution, final_evidence: built.evidence, formal_review: built.formal_review, final_plan: finalPlan };
const privateText = `${JSON.stringify(privateBody, null, 2)}\n`; await mkdir(path.dirname(privateOutputPath), { recursive: true }); await writeFile(privateOutputPath, privateText, "utf8");
const manifestBody = {
  schema_version: "real-diary-manual-resolution-manifest-v1", created_on: "2026-10-02", contains_private_body: false, contains_private_semantic_derivation: false,
  package_id: packageId, source_artifact: { filename: path.basename(sourcePath), sha256: sha256(sourceText), evidence_class: source.evidence_class, retroactive_formal_evidence: source.retroactive_formal_evidence },
  resolution: { resolution_id: resolutionId, decision_authority: "qingling", prepared_by: "qichi", resolution_hash: built.evidence.resolution.resolution_hash, rejected_flag_count: 1, accepted_flag_count: 2 },
  final_status: built.evidence.final_status, navigation_labels_source: built.evidence.navigation_labels_source,
  private_result: { filename: path.basename(privateOutputPath), bytes: Buffer.byteLength(privateText), sha256: sha256(privateText), committed_to_repository: false },
  stops: { full_91_unit_started: false, formal_store_imported: false, m7_started: false },
};
const manifest = { ...manifestBody, manifest_hash: integrityHash(manifestBody) }; await mkdir(path.dirname(manifestPath), { recursive: true }); await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ package_id: packageId, final_status: built.evidence.final_status, private_output: privateOutputPath, private_sha256: manifest.private_result.sha256, manifest: manifestPath }, null, 2)}\n`);
