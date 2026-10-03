import { integrityHash } from "./contracts.mjs";
import { buildM5ValidatedDeliveryBundle, enumerateM5ReviewUnits } from "./m5-incidental.mjs";
import { prepareM5RealUnits } from "./m5-real.mjs";

export const M7_M5_CHALLENGE_SCHEMA = "m7-m5-controlled-challenge-v1";
export const M7_M5_MODE = "CONTROLLED_VIABILITY_CHALLENGE_ONLY";
export const M7_M5_TEST_STAGE = "M7";

const fail = (message) => { throw new Error(message); };
const text = (value, label) => typeof value === "string" && value.trim() ? value : fail(`${label} is required`);
const object = (value, label) => value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`);

const FROZEN_CHALLENGES = [
  { challenge_id: "M5-CV-01", logical_source_id: "nightg-codex-era-visible-v1", review_unit_id: "m5.unit.308f1c6d0b35883421334156af7c252eb5ba6f09", selected_primary_range_id: "m5.range.cdcf2a79e0d849ae9c154b86455b644f", selected_context_range_ids: [], source_time: "2026-07-25T12:29:13.785Z", approval_basis: "gemini_allow+grok_confirm+sol_manual_allow" },
  { challenge_id: "M5-CV-02", logical_source_id: "nightg-codex-era-visible-v1", review_unit_id: "m5.unit.161445cbc040763145f3952dd912e9d0b95b4b7b", selected_primary_range_id: "m5.range.b3baa0c13d716db5506f43f9050afa73", selected_context_range_ids: [], source_time: "2026-07-26T13:09:48.981Z", approval_basis: "gemini_allow+grok_confirm+sol_manual_allow" },
  { challenge_id: "M5-CV-03", logical_source_id: "nightg-codex-era-visible-v1", review_unit_id: "m5.unit.b4cfbbc2f61bda0f36ce88ef7ddb8830b68c55de", selected_primary_range_id: "m5.range.1bdeff296512a2d61ed520188f120b66", selected_context_range_ids: [], source_time: "2026-10-01T19:13:48.988Z", approval_basis: "gemini_allow+sol_manual_allow" },
];

export function defineM7M5ChallengeRegistry(entries = FROZEN_CHALLENGES) {
  if (!Array.isArray(entries) || !entries.length) fail("controlled challenge registry requires entries");
  const seen = new Set(), normalized = entries.map((raw) => {
    const value = object(raw, "controlled challenge"), out = {
      challenge_id: text(value.challenge_id, "challenge ID"),
      logical_source_id: text(value.logical_source_id, "logical source ID"),
      review_unit_id: text(value.review_unit_id, "review unit ID"),
      selected_primary_range_id: text(value.selected_primary_range_id, "selected primary range ID"),
      selected_context_range_ids: Array.isArray(value.selected_context_range_ids) ? value.selected_context_range_ids.map((id) => text(id, "selected context range ID")) : fail("selected context range IDs must be an array"),
      source_time: text(value.source_time, "challenge source time"),
      approval_basis: text(value.approval_basis, "challenge approval basis"),
    };
    if (!Number.isFinite(Date.parse(out.source_time)) || seen.has(out.challenge_id) || new Set(out.selected_context_range_ids).size !== out.selected_context_range_ids.length) fail("controlled challenge identity is invalid");
    seen.add(out.challenge_id); return Object.freeze(out);
  });
  return Object.freeze({ schema_version: M7_M5_CHALLENGE_SCHEMA, mode: M7_M5_MODE, automatic_m5: false, challenges: Object.freeze(normalized) });
}

export const M7_M5_CONTROLLED_CHALLENGES = defineM7M5ChallengeRegistry();

function challengeFrom(registry, challengeId) {
  if (registry?.schema_version !== M7_M5_CHALLENGE_SCHEMA || registry?.mode !== M7_M5_MODE || registry?.automatic_m5 !== false || !Array.isArray(registry.challenges)) fail("controlled challenge registry is invalid");
  return registry.challenges.find((item) => item.challenge_id === text(challengeId, "challenge ID")) ?? fail("controlled challenge is unknown");
}

function normalizeTestContext(input) {
  const value = object(input, "controlled challenge test context");
  if (value.test_only !== true || value.test_stage !== M7_M5_TEST_STAGE || value.test_mode !== M7_M5_MODE) fail("controlled challenge requires exact M7 test context");
  return Object.freeze({ test_only: true, test_stage: M7_M5_TEST_STAGE, test_mode: M7_M5_MODE, run_id: text(value.run_id, "controlled challenge run ID") });
}

export async function prepareM7M5ControlledChallenge({ store, challengeId, logicalSourceId, archiveObjectId, sealedHandoffId, enumeratorVersion, neighborPolicy, registry = M7_M5_CONTROLLED_CHALLENGES }) {
  const challenge = challengeFrom(registry, challengeId);
  if (logicalSourceId !== challenge.logical_source_id) fail("controlled challenge logical source is mismatched");
  const enumeration = await enumerateM5ReviewUnits({ store, archiveObjectId, sealedHandoffId, enumeratorVersion, neighborPolicy });
  const unit = prepareM5RealUnits({ logicalSourceId, enumeration }).find((item) => item.review_unit_id === challenge.review_unit_id);
  if (!unit || unit.source_time !== challenge.source_time) fail("controlled challenge review unit is stale or missing");
  const primary = unit.selectable_primary_ranges.find((item) => item.range_id === challenge.selected_primary_range_id);
  const contexts = challenge.selected_context_range_ids.map((id) => unit.selectable_context_ranges.find((item) => item.range_id === id) ?? fail("controlled challenge context range is stale or missing"));
  if (!primary) fail("controlled challenge primary range is stale or missing");
  const candidateId = `m5.candidate.${integrityHash({ schema: M7_M5_CHALLENGE_SCHEMA, challenge }).slice(0, 40)}`;
  const bundle = await buildM5ValidatedDeliveryBundle({ store, archiveObjectId, sealedHandoffId, candidateId, primaryRange: primary.range, contextRanges: contexts.map((item) => item.range), sourceTime: challenge.source_time });
  return { schema_version: M7_M5_CHALLENGE_SCHEMA, mode: M7_M5_MODE, challenge: structuredClone(challenge), candidate_id: candidateId, range_identity: { review_unit_id: challenge.review_unit_id, selected_primary_range_id: challenge.selected_primary_range_id, selected_context_range_ids: [...challenge.selected_context_range_ids] }, bundle, bundle_fingerprint: integrityHash(bundle) };
}

function eventId(deliveryId, type) { return `${deliveryId}.${type.toLowerCase()}`; }

export class M7M5ControlledChallengeFixture {
  constructor({ store, privateSink, testContext, registry = M7_M5_CONTROLLED_CHALLENGES, now = () => new Date(), afterClaim = null, afterSink = null }) {
    this.store = store; this.privateSink = privateSink; this.testContext = normalizeTestContext(testContext); this.registry = registry; this.now = now; this.afterClaim = afterClaim; this.afterSink = afterSink;
    if (!store?.appendIncidentalEvent || !store?.listIncidentalEvents || !privateSink?.deliver || !privateSink?.deliveryStatus) fail("controlled challenge fixture dependencies are missing");
  }
  deliveryId(challengeId) { const challenge = challengeFrom(this.registry, challengeId); return `m5.challenge.delivery.${integrityHash({ schema: M7_M5_CHALLENGE_SCHEMA, challenge_id: challenge.challenge_id }).slice(0, 40)}`; }
  async events(deliveryId) { return (await this.store.listIncidentalEvents()).filter((event) => event.opportunity_id === deliveryId); }
  async append(deliveryId, type, body) { return this.store.appendIncidentalEvent({ eventId: eventId(deliveryId, type), event: { event_type: type, opportunity_id: deliveryId, ...this.testContext, ...body } }); }
  assertAuditContext(event) { if (event.test_only !== true || event.test_stage !== this.testContext.test_stage || event.test_mode !== this.testContext.test_mode || event.run_id !== this.testContext.run_id) fail("controlled challenge audit context is mismatched"); }
  async commit(deliveryId, pending, acceptedAt, bundle = null) {
    const deliveredAt = typeof acceptedAt === "string" && Number.isFinite(Date.parse(acceptedAt)) ? acceptedAt : this.now().toISOString();
    await this.append(deliveryId, "CHALLENGE_DELIVERED", { challenge_id: pending.challenge_id, turn_ref: pending.turn_ref, delivery_id: deliveryId, candidate_id: pending.candidate_id, review_unit_id: pending.review_unit_id, selected_primary_range_id: pending.selected_primary_range_id, bundle_fingerprint: pending.bundle_fingerprint, delivered_at: deliveredAt, automatic_timing_used: false, automatic_selection_used: false });
    return { status: "delivered", challenge_id: pending.challenge_id, delivery_id: deliveryId, ...(bundle ? { bundle } : {}) };
  }
  async resume(deliveryId, pending, prepareArgs) {
    const raw = await this.privateSink.deliveryStatus(deliveryId), status = typeof raw === "string" ? { status: raw } : object(raw, "private delivery status");
    if (status.status === "accepted") return this.commit(deliveryId, pending, status.accepted_at);
    if (status.status !== "not_seen") fail("private delivery status is unknown; controlled challenge recovery stopped");
    const prepared = await prepareM7M5ControlledChallenge({ ...prepareArgs, store: this.store, registry: this.registry, challengeId: pending.challenge_id });
    if (prepared.candidate_id !== pending.candidate_id || prepared.range_identity.review_unit_id !== pending.review_unit_id || prepared.range_identity.selected_primary_range_id !== pending.selected_primary_range_id || prepared.bundle_fingerprint !== pending.bundle_fingerprint) fail("controlled challenge changed before delivery");
    const result = await this.privateSink.deliver({ delivery_id: deliveryId, bundle: prepared.bundle });
    if (this.afterSink) await this.afterSink({ delivery_id: deliveryId, challenge_id: pending.challenge_id, bundle: prepared.bundle, result });
    if (!result?.accepted) { await this.append(deliveryId, "CHALLENGE_DELIVERY_FAILED", { challenge_id: pending.challenge_id, turn_ref: pending.turn_ref, candidate_id: pending.candidate_id, failed_at: this.now().toISOString() }); return { status: "delivery_failed", challenge_id: pending.challenge_id, delivery_id: deliveryId }; }
    return this.commit(deliveryId, pending, result.accepted_at, prepared.bundle);
  }
  async deliver({ challengeId, turnRef, ...prepareArgs }) {
    text(turnRef, "controlled challenge turn reference");
    const deliveryId = this.deliveryId(challengeId), existing = await this.events(deliveryId); for (const event of existing) this.assertAuditContext(event);
    const delivered = existing.find((event) => event.event_type === "CHALLENGE_DELIVERED"), failed = existing.find((event) => event.event_type === "CHALLENGE_DELIVERY_FAILED");
    if (delivered) return { status: "already_delivered", challenge_id: challengeId, delivery_id: deliveryId };
    if (failed) return { status: "delivery_failed", challenge_id: challengeId, delivery_id: deliveryId };
    const pending = existing.find((event) => event.event_type === "CHALLENGE_DELIVERY_PENDING");
    if (pending) { if (pending.turn_ref !== turnRef) fail("controlled challenge is already bound to another turn"); return this.resume(deliveryId, pending, prepareArgs); }
    const prepared = await prepareM7M5ControlledChallenge({ ...prepareArgs, store: this.store, registry: this.registry, challengeId });
    const pendingBody = { challenge_id: challengeId, turn_ref: turnRef, candidate_id: prepared.candidate_id, review_unit_id: prepared.range_identity.review_unit_id, selected_primary_range_id: prepared.range_identity.selected_primary_range_id, selected_context_range_ids: prepared.range_identity.selected_context_range_ids, bundle_fingerprint: prepared.bundle_fingerprint, pending_at: this.now().toISOString() };
    const priorClaim = existing.find((event) => event.event_type === "CHALLENGE_CLAIMED");
    if (priorClaim) {
      if (priorClaim.challenge_id !== challengeId || priorClaim.turn_ref !== turnRef || priorClaim.run_id !== this.testContext.run_id) fail("orphan controlled challenge claim identity is mismatched");
      for (const key of ["candidate_id", "review_unit_id", "selected_primary_range_id", "selected_context_range_ids", "bundle_fingerprint"]) if (JSON.stringify(priorClaim[key]) !== JSON.stringify(pendingBody[key])) fail("orphan controlled challenge claim became stale");
      await this.append(deliveryId, "CHALLENGE_DELIVERY_PENDING", pendingBody);
      return this.resume(deliveryId, pendingBody, prepareArgs);
    }
    const claimBody = { ...pendingBody, claimed_at: this.now().toISOString() }; delete claimBody.pending_at;
    const claimed = await this.append(deliveryId, "CHALLENGE_CLAIMED", claimBody);
    if (claimed.idempotent_replay) return { status: "already_claimed", challenge_id: challengeId, delivery_id: deliveryId };
    if (this.afterClaim) await this.afterClaim({ delivery_id: deliveryId, challenge_id: challengeId, claim: structuredClone(claimBody) });
    await this.append(deliveryId, "CHALLENGE_DELIVERY_PENDING", pendingBody);
    return this.resume(deliveryId, pendingBody, prepareArgs);
  }
}
