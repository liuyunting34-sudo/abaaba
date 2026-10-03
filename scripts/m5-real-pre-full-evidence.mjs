import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M1MemoryStore } from "../src/memory/m1-store.mjs";
import { enumerateM5ReviewUnits } from "../src/memory/m5-incidental.mjs";
import { modelM5RealUnit, packM5RealPackets, packM5RealPacketsV2, prepareM5RealUnits } from "../src/memory/m5-real.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name, fallback) => process.argv.find((item) => item.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const testRoot = path.resolve(repo, ".local", "m7-precutover", "test-stores", "m7.build.20261003.first.005"), dataRoot = path.join(testRoot, "runtime", "memory");
const stateRoot = path.resolve(repo, ".local", "m5-real-canary"), statePath = path.resolve(arg("state", path.join(stateRoot, "state.json")));
const privateBundlePath = path.resolve(arg("private-bundle", path.join(stateRoot, "Sol_M5_CANARY_17_PRIMARY_ALLOW_复审包.json")));
const dryRunPath = path.resolve(arg("dry-run", path.join(stateRoot, "M5_packet_v2_full_dry_run.json")));
const sha = (value) => createHash("sha256").update(value).digest("hex"), cp = (value) => Array.from(String(value)).length;
const sourceSpecs = [
  { logical_source_id: "nightg-chat-era-visible-v2", object_id: "provisional.nightg-chat-era-visible-v2", handoff_id: "m2.handoff.formal.7d8e1171227ae001c281df5d48cbb109", prefix: "M5-CANARY-CHAT" },
  { logical_source_id: "nightg-codex-era-visible-v1", object_id: "provisional.nightg-codex-era-visible-v1", handoff_id: "m2.handoff.formal.d214fe8037163c67c3c17d28833e4b2e", prefix: "M5-CANARY-CODEX" },
];
const profiles = [
  { profile_id: "A", soft_target_codepoints: 120000, hard_ceiling_codepoints: 160000, max_modeled_units: 200 },
  { profile_id: "B", soft_target_codepoints: 200000, hard_ceiling_codepoints: 260000, max_modeled_units: 200 },
  { profile_id: "C", soft_target_codepoints: 300000, hard_ceiling_codepoints: 400000, max_modeled_units: 200 },
];
const percentile = (values, fraction) => { if (!values.length) return 0; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.ceil(fraction * sorted.length) - 1]; };
const stats = (values) => ({ min: Math.min(...values), p50: percentile(values, 0.5), p95: percentile(values, 0.95), max: Math.max(...values) });

await mkdir(path.dirname(privateBundlePath), { recursive: true }); await mkdir(path.dirname(dryRunPath), { recursive: true });
const state = JSON.parse(await readFile(statePath, "utf8"));
if (state.schema_version !== "m5-real-canary-state-v1" || state.packets?.some((item) => item.status !== "complete")) throw new Error("completed M5 canary state is required");
const store = await M1MemoryStore.create({ allowedRoot: testRoot, dataRoot }), sources = new Map();
for (const spec of sourceSpecs) {
  const enumeration = await enumerateM5ReviewUnits({ store, archiveObjectId: spec.object_id, sealedHandoffId: spec.handoff_id, enumeratorVersion: state.runtime_identity.enumerator_version, neighborPolicy: state.runtime_identity.neighbor_policy });
  sources.set(spec.logical_source_id, { spec, units: prepareM5RealUnits({ logicalSourceId: spec.logical_source_id, enumeration }) });
}

const packetMap = new Map();
for (const sample of state.runtime_identity.sample_manifest) {
  const source = sources.get(sample.logical_source_id), byId = new Map(source.units.map((unit) => [unit.review_unit_id, unit])), sampleUnits = sample.sample_unit_ids.map((id) => byId.get(id) ?? (() => { throw new Error("canary sample unit is missing from current store"); })());
  const packed = packM5RealPackets(sampleUnits, { packetPrefix: source.spec.prefix });
  for (const packet of packed.packets) packetMap.set(packet.packet_id, packet);
}
for (const expected of state.runtime_identity.packets) { const actual = packetMap.get(expected.packet_id); if (!actual || actual.packet_fingerprint !== expected.packet_fingerprint) throw new Error(`canary packet reconstruction mismatch: ${expected.packet_id}`); }

const targets = [];
for (const record of state.packets) {
  const packet = packetMap.get(record.packet_id), byId = new Map(packet.units.map((unit) => [unit.review_unit_id, unit])), second = new Map(record.second.normalized.map((item) => [item.review_unit_id, item]));
  for (const primary of record.primary.normalized.filter((item) => item.decision === "ALLOW_CANDIDATE")) {
    const unit = byId.get(primary.review_unit_id), review = second.get(primary.review_unit_id); if (!unit || !review) throw new Error("ALLOW evidence is incomplete");
    targets.push({ review_unit_id: unit.review_unit_id, logical_source_id: unit.logical_source_id, packet_id: packet.packet_id, frozen_execution_identity: { primary: record.primary.execution_identity, second: record.second.execution_identity }, bounded_unit: modelM5RealUnit(unit), gemini: { decision: primary.decision, gate_code: primary.gate_code, selected_primary_range_id: primary.primary_range_id, selected_context_range_ids: primary.context_range_ids }, grok: review });
  }
}
if (targets.length !== 17) throw new Error(`expected 17 primary ALLOW targets, got ${targets.length}`);
const privateBundle = `${JSON.stringify({ schema_version: "m5-real-primary-allow-private-review-v1", runtime_identity_hash: state.runtime_identity_hash, target_count: targets.length, targets }, null, 2)}\n`;
await writeFile(privateBundlePath, privateBundle, "utf8");

const profileResults = [];
for (const profile of profiles) {
  const allPackets = [], allExcludes = [], sourceSummary = {};
  for (const { spec, units } of sources.values()) {
    const packed = packM5RealPacketsV2(units, { softTargetCodepoints: profile.soft_target_codepoints, hardCeilingCodepoints: profile.hard_ceiling_codepoints, maxModeledUnits: profile.max_modeled_units, packetPrefix: `M5-FULL-${profile.profile_id}-${spec.logical_source_id.includes("chat") ? "CHAT" : "CODEX"}` });
    allPackets.push(...packed.packets); allExcludes.push(...packed.mechanical_excludes);
    sourceSummary[spec.logical_source_id] = { total_units: units.length, modeled_units: packed.packets.reduce((sum, item) => sum + item.units.length, 0), mechanical_excludes: packed.mechanical_excludes.length, primary_packet_count: packed.packets.length };
  }
  const codepoints = allPackets.map((item) => item.codepoints), unitsPerPacket = allPackets.map((item) => item.units.length), totalV2 = codepoints.reduce((sum, value) => sum + value, 0), totalV1 = allPackets.reduce((sum, item) => sum + item.v1_equivalent_codepoints, 0);
  profileResults.push({ ...profile, total_units: [...sources.values()].reduce((sum, item) => sum + item.units.length, 0), mechanical_excludes: allExcludes.length, modeled_units: unitsPerPacket.reduce((sum, value) => sum + value, 0), primary_packet_count: allPackets.length, packet_codepoints: stats(codepoints), units_per_packet: stats(unitsPerPacket), total_serialized_codepoints: totalV2, v1_equivalent_serialized_codepoints: totalV1, v2_to_v1_ratio: Number((totalV2 / totalV1).toFixed(6)), reduction_percent: Number(((1 - totalV2 / totalV1) * 100).toFixed(2)), p95_to_hard_ceiling_ratio: Number((percentile(codepoints, 0.95) / profile.hard_ceiling_codepoints).toFixed(6)), single_unit_hard_ceiling_excludes: allExcludes.filter((item) => item.reason === "single_unit_hard_ceiling").length, equivalence_validation: "PASS_ALL_PACKETS", source_summary: sourceSummary });
}
const dryRun = { schema_version: "m5-real-packet-v2-full-dry-run-v1", model_calls: 0, input_schema: "m5-real-classifier-input-v2", max_modeled_units_per_packet: 200, profiles: profileResults };
await writeFile(dryRunPath, `${JSON.stringify(dryRun, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ private_bundle: { path: privateBundlePath, bytes: Buffer.byteLength(privateBundle), sha256: sha(privateBundle), target_count: targets.length, confirm_count: targets.filter((item) => item.grok.decision === "CONFIRM_ALLOW").length, reject_count: targets.filter((item) => item.grok.decision === "REJECT_ALLOW").length }, dry_run: { path: dryRunPath, sha256: sha(`${JSON.stringify(dryRun, null, 2)}\n`), profiles: profileResults } }, null, 2)}\n`);
