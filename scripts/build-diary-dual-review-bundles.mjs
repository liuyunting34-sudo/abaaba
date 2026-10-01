import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateDiaryReviewOutput } from "../src/memory/diary-real-canary.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const required = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<value> is required`); return value; };
const statePath = path.resolve(required("state")), prepPath = path.resolve(required("prep")), grokRoot = path.resolve(required("grok-root")), outputRoot = path.resolve(required("output-root"));
const grokModel = required("grok-model"), sha = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const state = JSON.parse(await readFile(statePath, "utf8")), prep = JSON.parse(await readFile(prepPath, "utf8"));
const packages = new Map(state.packages.map((item) => [item.package_id, item])), canaries = new Map(prep.canaries.map((item) => [item.canary_id, item]));
const results = [];
await mkdir(outputRoot, { recursive: true });

for (const packageId of ["DIARY-CANARY-SINGLE", "DIARY-CANARY-RANGE", "DIARY-CANARY-DAILY"]) {
  const pkg = packages.get(packageId), canary = canaries.get(packageId);
  if (!pkg?.primary?.normalized || !pkg?.review?.normalized || !canary?.rendered_unit) throw new Error(`${packageId} frozen canary material is incomplete`);
  const grokRaw = (await readFile(path.join(grokRoot, `${packageId}.json`), "utf8")).trim();
  const grokNormalized = validateDiaryReviewOutput(JSON.parse(grokRaw), pkg.primary.normalized, packageId);
  const original = JSON.stringify({ schema_version: "real-diary-canary-input-v1", batch_id: packageId, units: [canary.rendered_unit] }, null, 2);
  const metadata = {
    schema_version: "real-diary-external-dual-review-bundle-v1",
    package_id: packageId,
    canonical_input_fingerprint: canary.canonical_input_fingerprint,
    primary_model: pkg.evidence?.primary_model ?? "Gemini 3.8 Flash High",
    glm_model: pkg.evidence?.reviewer_model ?? "GLM 5.3 extreme",
    grok_model: grokModel,
    primary_raw_sha256: sha(pkg.primary.raw),
    glm_raw_sha256: sha(pkg.review.raw),
    grok_raw_sha256: sha(grokRaw),
    glm_status: pkg.review.normalized.status,
    grok_status: grokNormalized.status,
    evidence_class: "external_parallel_observation",
    retroactive_formal_evidence: false,
  };
  const sections = [
    ["METADATA", JSON.stringify(metadata, null, 2)],
    ["ORIGINAL_RENDERED_UNIT", original],
    ["GEMINI_RAW", pkg.primary.raw],
    ["GEMINI_NORMALIZED", JSON.stringify(pkg.primary.normalized, null, 2)],
    ["GLM_RAW", pkg.review.raw],
    ["GLM_NORMALIZED", JSON.stringify(pkg.review.normalized, null, 2)],
    ["GROK_RAW", grokRaw],
    ["GROK_NORMALIZED", JSON.stringify(grokNormalized, null, 2)],
  ];
  const body = sections.map(([name, value]) => `===== ${name} =====\n${value}`).join("\n\n") + "\n";
  const suffix = packageId.slice("DIARY-CANARY-".length), filename = `Sol_DIARY_CANARY_${suffix}_GLM_GROK审查包.txt`, outputPath = path.join(outputRoot, filename);
  await writeFile(outputPath, body, "utf8");
  results.push({ package_id: packageId, filename, bytes: Buffer.byteLength(body, "utf8"), sha256: sha(body), glm_status: metadata.glm_status, grok_status: metadata.grok_status, evidence_class: metadata.evidence_class });
}

process.stdout.write(`${JSON.stringify({ schema_version: "diary-private-dual-review-material-manifest-v1", contains_private_body: false, grok_model: grokModel, bundles: results }, null, 2)}\n`);
