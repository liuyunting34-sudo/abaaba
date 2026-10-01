import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildRealDiaryIngressManifest, preparePublicDiaryMarkdown } from "../src/memory/diary-real.mjs";
import { renderDiaryUnitForModel } from "../src/memory/diary-real-canary.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (name) => process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const requiredPath = (name) => { const value = arg(name); if (!value) throw new Error(`--${name}=<path> is required`); return path.resolve(value); };
const legacyPath = requiredPath("legacy"), dailyRoot = requiredPath("daily-root");
const outputRoot = path.resolve(arg("output") ?? path.join(repo, ".local", "diary-real-prep"));
const dateFromName = (name) => /^((?:20)\d{2}-\d{2}-\d{2})_日记\.md$/u.exec(name)?.[1] ?? null;

const legacyContent = await readFile(legacyPath, "utf8");
const prepared = [preparePublicDiaryMarkdown({ logical_source_key: "legacy-continuous:2026-05-19..2026-06-24", source_name: path.basename(legacyPath), source_kind: "legacy_continuous", source_era: "pre-v0.4", date_range: { start: "2026-05-19", end: "2026-06-24" }, content: legacyContent })];
const dailyNames = (await readdir(dailyRoot)).filter(dateFromName).sort(), dates = dailyNames.map(dateFromName);
if (new Set(dates).size !== dates.length) throw new Error("multiple daily documents share a generation/date; provide an explicit stable lineage contract before import");
for (const name of dailyNames) {
  const date = dateFromName(name), content = await readFile(path.join(dailyRoot, name), "utf8");
  prepared.push(preparePublicDiaryMarkdown({ logical_source_key: `daily:v0.4:${date}`, source_name: name, source_kind: "daily_document", source_era: "v0.4", date, date_basis: date === "2026-06-25" ? "filename_only" : "body_and_filename", content }));
}
const manifest = buildRealDiaryIngressManifest(prepared);
if (manifest.canonical_document_count !== 69 || manifest.first_level_unit_count !== 91) throw new Error(`real Diary inventory drift: expected 69 documents / 91 units, got ${manifest.canonical_document_count} / ${manifest.first_level_unit_count}`);
const legacy = prepared[0], singleUnit = legacy.first_level_units.find((unit) => unit.date_scope.kind === "single_date"), rangeUnit = legacy.first_level_units.find((unit) => unit.date_scope.kind === "source_date_range"), daily = prepared.find((item) => item.repo_safe_manifest_entry.provenance.date === "2026-06-25");
if (!singleUnit || !rangeUnit || !daily) throw new Error("three-class real Diary canary selection failed");
const selections = [
  { canary_id: "DIARY-CANARY-SINGLE", prepared: legacy, unit: singleUnit },
  { canary_id: "DIARY-CANARY-RANGE", prepared: legacy, unit: rangeUnit },
  { canary_id: "DIARY-CANARY-DAILY", prepared: daily, unit: daily.first_level_units[0] },
];
const privatePayload = {
  schema_version: "real-diary-private-prep-v1",
  documents: prepared.map((item) => ({ canonical_input: item.canonical_input, source_document_hash: item.source_document_hash, rebuild_identity: item.rebuild_identity, first_level_units: item.first_level_units })),
  canaries: selections.map(({ canary_id, prepared: item, unit }) => ({ canary_id, rendered_unit: renderDiaryUnitForModel({ canonicalContent: item.canonical_input.content, unit }), canonical_input_fingerprint: item.source_document_hash })),
};
await mkdir(outputRoot, { recursive: true });
await writeFile(path.join(outputRoot, "repo-safe-ingress-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
await writeFile(path.join(outputRoot, "private-prepared-diary.json"), `${JSON.stringify(privatePayload)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ output_root: outputRoot, canonical_documents: manifest.canonical_document_count, first_level_units: manifest.first_level_unit_count, canaries: selections.map((item) => ({ canary_id: item.canary_id, unit_id: item.unit.unit_id, date_scope: item.unit.date_scope })), manifest_hash: manifest.manifest_hash }, null, 2)}\n`);
