import { applyForegroundFixtureState } from "./contracts.mjs";
import { buildM3Locator, M3Recall } from "./m3-locator.mjs";
import { buildM4Segmentation, diaryRange, M4DiaryRecall } from "./m4-diary.mjs";

const ARCHIVE_ID = "archive.m6.nekomata";
const HANDOFF_ID = "m2.handoff.m6.nekomata";
const DIARY_ID = "diary.m6.duty";
const CORRECTED_ID = "archive.m6.corrected-date";
const SUPPRESSED_ID = "archive.m6.suppressed-fish";
const DELETED_ID = "archive.m6.deleted-letter";
const ALIASES = Object.freeze({ version: "m6-nekomata-aliases-v1", entries: [] });

function required(value, label) { if (typeof value !== "string" || !value.trim()) throw new Error(`${label} must be non-empty text`); return value; }
function rangeOf(objectId, revision, content, fragment) { const index = content.indexOf(fragment); if (index < 0) throw new Error("Nekomata diary fragment is missing"); const start = Array.from(content.slice(0, index)).length; return diaryRange(objectId, revision, start, start + Array.from(fragment).length); }
function archiveHistories(fixture) { return fixture.histories.filter((item) => item.kind === "archive" && Array.isArray(item.messages)); }

export async function seedNekomataMemory({ store, fixture, now = () => new Date() }) {
  if (!store?.createCanonical || fixture?.test_only !== true) throw new Error("Nekomata seeding requires an M1 store and test-only fixture");
  const histories = archiveHistories(fixture), messages = histories.flatMap((item) => item.messages.map((message) => ({ ...message, visible: true, mainline: true, source_era: "chat", visible_multimodal_text: [], attachments: [] })));
  const archiveProvenance = { time_range: { start: messages[0].timestamp, end: messages.at(-1).timestamp }, source_era: "chat", source_type: "archive", source_range: `${messages[0].id}..${messages.at(-1).id}`, historical_read_only: true };
  const archive = await store.createCanonical({ kind: "archive_record", objectId: ARCHIVE_ID, sourcePointer: "synthetic://m6/nekomata/archive", content: messages, provenance: archiveProvenance });
  const dependency = { object_id: archive.object_id, revision: archive.revision }, sourceRange = { canonical: archiveProvenance.source_range, start_id: messages[0].id, end_id: messages.at(-1).id }, segments = histories.map((item) => ({ start_id: item.messages[0].id, end_id: item.messages.at(-1).id, navigation_labels: item.labels }));
  const operation = await store.beginOperation({ idempotencyKey: "m6-nekomata-handoff", fingerprint: HANDOFF_ID }); if (operation.status !== "completed") await store.completeOperation(operation.operation_id, HANDOFF_ID);
  await store.writeDerived({ kind: "sealed_archive_handoff", artifactId: HANDOFF_ID, dependsOn: dependency, sourceRange, payload: { state: "SEALED", depends_on: dependency, source_range: sourceRange, provenance: archiveProvenance, segments }, status: "SEALED", operationId: operation.operation_id });
  const locator = await buildM3Locator({ store, canonicalObjectId: archive.object_id, sealedHandoffId: HANDOFF_ID, aliases: ALIASES });

  const diaryFixture = fixture.histories.find((item) => item.id === "public-duty-diary"), diaryProvenance = { date: diaryFixture.date, source_era: "chat", source_type: "public_diary", source_range: `${diaryFixture.id}:full`, historical_read_only: true };
  const diary = await store.createCanonical({ kind: "public_diary", objectId: DIARY_ID, sourcePointer: "synthetic://m6/nekomata/duty-diary", content: diaryFixture.content, provenance: diaryProvenance });
  const diaryFragment = "白榆半夜来借炉子煮药，差点把锅烧穿。", diaryPrimary = rangeOf(diary.object_id, diary.revision, diary.payload.content, diaryFragment);
  await buildM4Segmentation({ store, diaryObjectId: diary.object_id, segmentationPlan: { generator: { kind: "synthetic_fixture", version: "m6-diary-plan-v1", prompt_version: "none", config_version: "m6-v1" }, spans: [{ primary_range: diaryPrimary, navigation_labels: diaryFixture.labels, standalone_coherent: true, attribution_scope: "self_contained", attribution_anchors: ["白榆", "炉子"], context_required: false, required_context_ranges: [] }] }, surfacePolicySnapshot: { version: "m6-policy-v1", policies: [] }, parentNavigationLabels: [diaryFixture.date, "墨丸值班日记"], changeSource: "m6_fixture", evidenceRef: "m6-nekomata" });

  const correction = fixture.histories.find((item) => item.id === "arrival-date-correction"), lifecycleProvenance = { date: "2026-09-27", source_era: "chat", source_type: "archive", source_range: "synthetic:m6-lifecycle", historical_read_only: true };
  const corrected = await store.createCanonical({ kind: "archive_record", objectId: CORRECTED_ID, sourcePointer: "synthetic://m6/nekomata/wrong-date", content: `白榆于${correction.recorded_value}抵达木叶`, provenance: lifecycleProvenance, contentIntegrityStatus: "mechanically_corrupted" });
  await store.correctCanonical({ objectId: corrected.object_id, correctionType: correction.correction_type, changes: { content: `白榆于${correction.corrected_value}抵达木叶` }, evidence: "m6-nekomata-fixture" });
  const suppressedFixture = fixture.histories.find((item) => item.id === "dried-fish-incident"), suppressed = await store.createCanonical({ kind: "archive_record", objectId: SUPPRESSED_ID, sourcePointer: "synthetic://m6/nekomata/fish", content: suppressedFixture.content, provenance: lifecycleProvenance }); await store.suppressCanonical({ objectId: suppressed.object_id, reason: "m6 fixture" });
  const deleted = await store.createCanonical({ kind: "archive_record", objectId: DELETED_ID, sourcePointer: "synthetic://m6/nekomata/letter", content: "synthetic private letter body", provenance: lifecycleProvenance }); await store.deleteCanonical({ objectId: deleted.object_id });

  const foregroundText = fixture.foreground_current.join("\n"), foreground = applyForegroundFixtureState(null, { actor: "nightg", action: "create", content: foregroundText, input_mode: "authored_text", visibility: "public" }, { now, revisionId: () => "foreground.m6.nekomata.rev.1" }).state;
  return {
    archive: { object_id: archive.object_id, locator_artifact_id: locator.artifact.artifact_id, aliases: ALIASES },
    diary: { object_id: diary.object_id, date: diaryFixture.date },
    lifecycle: { corrected_id: CORRECTED_ID, suppressed_id: SUPPRESSED_ID, deleted_id: DELETED_ID },
    foreground,
  };
}

export function createNekomataRecall({ store, seeded }) {
  return {
    archive: new M3Recall({ store, locatorArtifactId: seeded.archive.locator_artifact_id, aliases: seeded.archive.aliases }),
    diary: new M4DiaryRecall({ store, aliases: { version: "m6-diary-alias-v1", entries: [] }, budgetCodepoints: 300 }),
  };
}

export const NEKOMATA_MEMORY_IDS = Object.freeze({ archive: ARCHIVE_ID, handoff: HANDOFF_ID, diary: DIARY_ID, corrected: CORRECTED_ID, suppressed: SUPPRESSED_ID, deleted: DELETED_ID });
