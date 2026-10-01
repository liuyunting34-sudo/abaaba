import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { validateRealDiaryEvidence } from "../src/memory/diary-real.mjs";

const arg = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const required = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return value; };
const statePath = path.resolve(required("state")), prepPath = path.resolve(required("prep")), outputRoot = path.resolve(required("output-root"));
const state = JSON.parse(await readFile(statePath, "utf8")), prep = JSON.parse(await readFile(prepPath, "utf8"));
if (state.status !== "dual_pass" || state.consensus !== "DUAL_PASS") throw new Error("Diary dual canary is not a frozen DUAL_PASS");
const evidence = validateRealDiaryEvidence(state.evidence);
if (evidence.batch_id !== state.package_id || !state.primary?.raw || !state.reviewers?.glm?.raw || !state.reviewers?.grok?.raw) throw new Error("Diary dual canary state is incomplete");
const sourceId = state.package_id.replace(/-GRAPHEME-V2$/, ""), canary = prep.canaries.find((item) => item.canary_id === sourceId);
if (!canary?.rendered_unit || canary.canonical_input_fingerprint !== evidence.canonical_input_fingerprint) throw new Error("Diary dual canary source identity differs from frozen prep");
const sha = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const metadata = { schema_version: "real-diary-dual-canary-private-bundle-v1", package_id: state.package_id, runtime_identity: state.runtime_identity, runtime_identity_hash: state.runtime_identity_hash, preflight: state.preflight, evidence };
const sections = [
  ["METADATA", JSON.stringify(metadata, null, 2)],
  ["ORIGINAL_RENDERED_UNIT", JSON.stringify({ schema_version: "real-diary-canary-input-v2", batch_id: state.package_id, units: [canary.rendered_unit] }, null, 2)],
  ["GEMINI_RAW", state.primary.raw],
  ["GEMINI_NORMALIZED", JSON.stringify(state.primary.normalized, null, 2)],
  ["GLM_RAW", state.reviewers.glm.raw],
  ["GLM_NORMALIZED", JSON.stringify(state.reviewers.glm.normalized, null, 2)],
  ["GROK_RAW", state.reviewers.grok.raw],
  ["GROK_NORMALIZED", JSON.stringify(state.reviewers.grok.normalized, null, 2)],
  ["FORMAL_REVIEW_GLM", JSON.stringify(state.formal_review, null, 2)],
];
const body = sections.map(([name, value]) => `===== ${name} =====\n${value}`).join("\n\n") + "\n";
const filename = "Sol_DIARY_CANARY_SINGLE_GRAPHEME_V2_DUAL_PASS审查包.txt", outputPath = path.join(outputRoot, filename);
await mkdir(outputRoot, { recursive: true }); await writeFile(outputPath, body, "utf8");
process.stdout.write(`${JSON.stringify({ schema_version: "real-diary-dual-canary-result-manifest-v1", contains_private_body: false, package_id: state.package_id, consensus_status: evidence.consensus_status, final_status: evidence.final_status, navigation_labels_source: evidence.navigation_labels_source, runtime_identity_hash: state.runtime_identity_hash, primary_output_hash: evidence.primary_output_hash, reviewers: evidence.reviewers, filename, bytes: Buffer.byteLength(body, "utf8"), sha256: sha(body) }, null, 2)}\n`);
