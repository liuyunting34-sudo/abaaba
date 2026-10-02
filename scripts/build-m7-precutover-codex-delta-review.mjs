import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { integrityHash } from "../src/memory/contracts.mjs";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const privateOutput = path.resolve(arg("private-output") ?? "E:\\11223344\\NightG_Codex_M2临时包\\M7_PRE_CUTOVER_CODEX_DELTA_0070_0071审查包.txt");
const manifestOutput = path.resolve(arg("manifest-output") ?? path.join(repo, "docs", "memory", "M7_pre_cutover_Codex_delta_result_manifest_20261002.json"));
const sourceId = "nightg-codex-era-visible-v1", packageIds = ["PKG-0070", "PKG-0071"];
const queueRoot = path.join(repo, ".local", "m2-provisional", "sources", sourceId, "m2-provisional");
const statePath = path.join(queueRoot, "state.json"), snapshotPath = path.join(queueRoot, "snapshot.json");
const grokPath = path.join(repo, ".local", "m7-precutover", "codex-grok-supplement", "manifest-private.json");
const stateBytes = await readFile(statePath), snapshotBytes = await readFile(snapshotPath), state = JSON.parse(stateBytes), snapshot = JSON.parse(snapshotBytes), grok = JSON.parse(await readFile(grokPath, "utf8"));
const queue = await M2ProvisionalQueue.open(queueRoot, { maxInFlight: 4 });
const sha256 = value => createHash("sha256").update(value).digest("hex");
const oldHead = "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abb694f1e888191bd8ab28dc9fc1880";
const currentHead = "codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abf404ad3d88191b030af3adc7aca83";
if (snapshot.messages.length !== 17047 || state.high_water?.canonical !== currentHead || state.high_water?.extracted !== currentHead || state.pending_delta?.message_count !== 0) throw new Error("Codex delta snapshot/high-water differs from the accepted discovery result");

const results = [];
const privateSections = [];
for (const packageId of packageIds) {
  const pkg = state.packages.find(item => item.package_id === packageId);
  if (!pkg) throw new Error(`${packageId} is missing`);
  const gemini = pkg.attempts.filter(item => item.kind === "gemini_split");
  const glm = pkg.attempts.filter(item => item.kind === "glm_review");
  const grokReview = grok.packages.find(item => item.package_id === packageId);
  if (gemini.length !== 1 || !gemini[0].valid || !grokReview) throw new Error(`${packageId} evidence is incomplete`);
  const original = await queue.file(packageId, "original"), geminiInstruction = await queue.file(packageId, "gemini_instruction"), glmInstruction = await queue.file(packageId, "glm_instruction"), geminiResult = await queue.file(packageId, "gemini_result");
  privateSections.push([`${packageId}_ORIGINAL`, original.content], [`${packageId}_GEMINI_INSTRUCTION`, geminiInstruction.content], [`${packageId}_GEMINI_RAW`, gemini[0].raw], [`${packageId}_GEMINI_NORMALIZED_FILE`, geminiResult.content], [`${packageId}_GLM_INSTRUCTION`, glmInstruction.content]);
  for (let index = 0; index < glm.length; index += 1) privateSections.push([`${packageId}_GLM_ATTEMPT_${index + 1}_${glm[index].valid ? "VALID" : "INVALID"}`, glm[index].raw]);
  privateSections.push([`${packageId}_GROK_SUPPLEMENT_RAW`, JSON.stringify(grokReview.raw)]);
  const geminiParsed = JSON.parse(gemini[0].raw), grokParsed = grokReview.raw;
  const validGlm = glm.filter(item => item.valid);
  const invalidGlm = glm.filter(item => !item.valid);
  const internalGrok = grokParsed.slices.flatMap(slice => slice.suggested_cuts ?? []);
  const validGlmParsed = validGlm[0] ? JSON.parse(validGlm[0].raw) : null;
  const internalGlm = validGlmParsed?.slices.flatMap(slice => slice.suggested_cuts ?? []) ?? [];
  results.push({
    package_id: packageId,
    input_fingerprint: pkg.input_fingerprint,
    source_range: { start_id: pkg.source_range.start_id, end_id: pkg.source_range.end_id, message_count: pkg.source_range.message_ids.length },
    gemini: { valid: true, output_hash: sha256(gemini[0].raw), slice_count: geminiParsed.slices.length },
    glm: packageId === "PKG-0070"
      ? { execution_status: "FAILED_BEFORE_RESULT", evidence_basis: "qingling_report", valid_result_count: 0, invalid_result_count: 0 }
      : { execution_status: "VALID_AFTER_ONE_CONTRACT_INVALID_ATTEMPT", valid_result_count: validGlm.length, invalid_result_count: invalidGlm.length, valid_output_hash: sha256(validGlm[0].raw), invalid_output_hashes: invalidGlm.map(item => sha256(item.raw)), suggested_cuts: internalGlm },
    grok_supplement: { reviewer_model: "Grok", output_hash: grokReview.raw_output_hash, slice_count: grokReview.slice_count, boundary_issue_counts: grokReview.boundary_issue_counts, suggested_cuts: internalGrok },
    cross_reviewer_agreement: packageId === "PKG-0071" ? JSON.stringify(internalGlm) === JSON.stringify(internalGrok) : null,
    routing: packageId === "PKG-0070" ? "REVIEWER_SUBSTITUTION_DECISION_REQUIRED" : "MANUAL_BOUNDARY_REVIEW_REQUIRED",
  });
}

const privateBody = `${privateSections.map(([name, body]) => `===== ${name} =====\n${body}`).join("\n\n")}\n`;
await mkdir(path.dirname(privateOutput), { recursive: true });
await writeFile(privateOutput, privateBody, "utf8");
const manifest = {
  schema_version: "m7-precutover-archive-delta-result-manifest-v1",
  contains_private_body: false,
  generated_on: "2026-10-02",
  chat: {
    source_object_id: "nightg-chat-era-visible-v2",
    verified_baseline_message_count: 6720,
    verified_baseline_package_count: 35,
    activity_status: "QINGLING_CONFIRMED_NO_NEW_CHAT_CONVERSATION",
    current_export_compared: false,
    new_package_count: 0,
  },
  codex: {
    source_object_id: sourceId,
    verified_baseline_message_count: 16717,
    verified_baseline_package_count: 69,
    current_message_count: 17047,
    delta_message_count: 330,
    current_package_count: 71,
    delta_package_count: 2,
    old_verified_head: oldHead,
    canonical_head: currentHead,
    extracted_head: currentHead,
    processed_head: state.high_water.processed,
    pending_delta: state.pending_delta,
    identity_mutation_detected: false,
    omission_count: 0,
    overlap_count: 0,
    unknown_identity_count: 0,
    unresolved_tail: false,
    packages: results,
  },
  private_review_bundle: { filename: path.basename(privateOutput), bytes: Buffer.byteLength(privateBody, "utf8"), sha256: sha256(privateBody) },
  private_state_evidence: { state_sha256: sha256(stateBytes), snapshot_sha256: sha256(snapshotBytes) },
  preprocessing_status: "SOL_REVIEW_REQUIRED",
  test_store_build_ready: false,
  store_import_started: false,
  m7_started: false,
};
manifest.manifest_hash = integrityHash(manifest);
await mkdir(path.dirname(manifestOutput), { recursive: true });
await writeFile(manifestOutput, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ private_output: privateOutput, manifest_output: manifestOutput, codex_delta_messages: 330, packages: results.map(item => ({ package_id: item.package_id, routing: item.routing })), manifest_hash: manifest.manifest_hash }, null, 2)}\n`);
