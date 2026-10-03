import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { enumerateM5ReviewUnits } from "../src/memory/m5-incidental.mjs";
import { modelM5RealUnit, packM5RealPacketsV2, prepareM5RealUnits } from "../src/memory/m5-real.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const testRoot = path.resolve(repo, ".local", "m7-precutover", "test-stores", "m7.build.20261003.first.005");
const statePath = path.resolve(arg("state", path.join(repo, ".local", "m5-real-semantic-regression", "state.json")));
const privateBundlePath = path.resolve(arg("private-bundle", path.join(repo, ".local", "m5-real-semantic-regression", "Sol_M5_SEMANTIC_REGRESSION_PRIMARY_ALLOW_复审包.json")));
const sha = (value) => createHash("sha256").update(value).digest("hex");
const sourceSpecs = [
  { logical_source_id: "nightg-chat-era-visible-v2", object_id: "provisional.nightg-chat-era-visible-v2", handoff_id: "m2.handoff.formal.7d8e1171227ae001c281df5d48cbb109", prefix: "M5-REGRESSION-CHAT" },
  { logical_source_id: "nightg-codex-era-visible-v1", object_id: "provisional.nightg-codex-era-visible-v1", handoff_id: "m2.handoff.formal.d214fe8037163c67c3c17d28833e4b2e", prefix: "M5-REGRESSION-CODEX" },
];

const state = JSON.parse(await readFile(statePath, "utf8"));
if (state.schema_version !== "m5-real-semantic-regression-state-v1" || state.packets?.length !== 11 || state.packets.some((item) => item.status !== "complete")) throw new Error("completed M5 semantic regression state is required");

const store = await M1MemoryStore.create({ allowedRoot: testRoot, dataRoot: path.join(testRoot, "runtime", "memory") });
const packetMap = new Map();
for (const spec of sourceSpecs) {
  const enumeration = await enumerateM5ReviewUnits({ store, archiveObjectId: spec.object_id, sealedHandoffId: spec.handoff_id, enumeratorVersion: state.runtime_identity.enumerator_version, neighborPolicy: state.runtime_identity.neighbor_policy });
  const allUnits = prepareM5RealUnits({ logicalSourceId: spec.logical_source_id, enumeration });
  const sample = state.runtime_identity.sample_manifest.find((item) => item.logical_source_id === spec.logical_source_id);
  if (!sample) throw new Error(`sample manifest is missing ${spec.logical_source_id}`);
  const byId = new Map(allUnits.map((unit) => [unit.review_unit_id, unit]));
  const sampleUnits = sample.sample_unit_ids.map((id) => byId.get(id) ?? (() => { throw new Error(`sample unit is missing: ${id}`); })());
  const packed = packM5RealPacketsV2(sampleUnits, { softTargetCodepoints: 30000, hardCeilingCodepoints: 45000, maxModeledUnits: 50, packetPrefix: spec.prefix });
  for (const packet of packed.packets) packetMap.set(packet.packet_id, packet);
}
for (const expected of state.runtime_identity.packets) {
  const actual = packetMap.get(expected.packet_id);
  if (!actual || actual.packet_fingerprint !== expected.packet_fingerprint) throw new Error(`regression packet reconstruction mismatch: ${expected.packet_id}`);
}

const targets = [], packetResults = [], cohorts = new Map();
for (const record of state.packets) {
  const packet = packetMap.get(record.packet_id);
  if (!packet || !record.primary?.normalized || !record.second?.normalized || !record.final) throw new Error(`packet evidence is incomplete: ${record.packet_id}`);
  const byId = new Map(packet.units.map((unit) => [unit.review_unit_id, unit]));
  const secondById = new Map(record.second.normalized.map((item) => [item.review_unit_id, item]));
  const primaryAllow = record.primary.normalized.filter((item) => item.decision === "ALLOW_CANDIDATE");
  const confirm = record.second.normalized.filter((item) => item.decision === "CONFIRM_ALLOW").length;
  const reject = record.second.normalized.filter((item) => item.decision === "REJECT_ALLOW").length;
  const primaryVersion = record.primary.execution_identity?.versions?.primary_prompt;
  const plannedSecondVersion = record.primary.execution_identity?.versions?.second_prompt;
  const actualSecondVersion = record.second.execution_identity?.prompt_version ?? null;
  if (!primaryVersion || !plannedSecondVersion) throw new Error(`packet execution identity is incomplete: ${record.packet_id}`);
  const packetResult = { packet_id: record.packet_id, unit_count: packet.units.length, primary_prompt: primaryVersion, planned_second_prompt: plannedSecondVersion, actual_second_prompt: actualSecondVersion, primary_allow: primaryAllow.length, primary_exclude: record.primary.normalized.length - primaryAllow.length, grok_confirm: confirm, grok_reject: reject, final_allow: record.final.filter((item) => item.decision === "ALLOW_CANDIDATE").length };
  packetResults.push(packetResult);
  const cohortId = `${primaryVersion}+${plannedSecondVersion}`, cohort = cohorts.get(cohortId) ?? { cohort_id: cohortId, primary_prompt: primaryVersion, planned_second_prompt: plannedSecondVersion, packet_count: 0, modeled_units: 0, primary_allow: 0, primary_exclude: 0, grok_confirm: 0, grok_reject: 0, final_allow: 0 };
  cohort.packet_count += 1; cohort.modeled_units += packetResult.unit_count; cohort.primary_allow += packetResult.primary_allow; cohort.primary_exclude += packetResult.primary_exclude; cohort.grok_confirm += confirm; cohort.grok_reject += reject; cohort.final_allow += packetResult.final_allow; cohorts.set(cohortId, cohort);
  for (const primary of primaryAllow) {
    const unit = byId.get(primary.review_unit_id), review = secondById.get(primary.review_unit_id);
    if (!unit || !review) throw new Error(`ALLOW evidence is incomplete: ${primary.review_unit_id}`);
    targets.push({ review_unit_id: unit.review_unit_id, logical_source_id: unit.logical_source_id, packet_id: packet.packet_id, execution_cohort: cohortId, frozen_execution_identity: { primary: record.primary.execution_identity, second: record.second.execution_identity }, raw_hashes: { primary: record.primary.raw_hash, second: record.second.raw_hash }, bounded_unit: modelM5RealUnit(unit), gemini: { decision: primary.decision, gate_code: primary.gate_code, selected_primary_range_id: primary.primary_range_id, selected_context_range_ids: primary.context_range_ids }, grok: review });
  }
}

const totals = { sample_units: 200, mechanical_excludes: state.runtime_identity.mechanical_exclude_count, modeled_units: packetResults.reduce((sum, item) => sum + item.unit_count, 0), packet_count: packetResults.length, primary_allow: targets.length, primary_exclude: packetResults.reduce((sum, item) => sum + item.primary_exclude, 0), grok_confirm: packetResults.reduce((sum, item) => sum + item.grok_confirm, 0), grok_reject: packetResults.reduce((sum, item) => sum + item.grok_reject, 0), final_allow: packetResults.reduce((sum, item) => sum + item.final_allow, 0) };
if (totals.mechanical_excludes !== 56 || totals.modeled_units !== 144 || totals.primary_allow + totals.primary_exclude !== 144 || totals.grok_confirm + totals.grok_reject !== totals.primary_allow || totals.final_allow !== totals.grok_confirm) throw new Error("regression totals do not reconcile");

const privateBundle = `${JSON.stringify({ schema_version: "m5-real-semantic-regression-private-review-v1", purpose: "Sol spot review of every Gemini primary ALLOW across preserved execution cohorts", state_runtime_identity_hash: state.runtime_identity_hash, totals, cohorts: [...cohorts.values()], packet_results: packetResults, target_count: targets.length, targets }, null, 2)}\n`;
await mkdir(path.dirname(privateBundlePath), { recursive: true });
await writeFile(privateBundlePath, privateBundle, "utf8");
process.stdout.write(`${JSON.stringify({ private_bundle: { path: privateBundlePath, filename: path.basename(privateBundlePath), bytes: Buffer.byteLength(privateBundle), sha256: sha(privateBundle), target_count: targets.length }, totals, cohorts: [...cohorts.values()], packet_results: packetResults }, null, 2)}\n`);
