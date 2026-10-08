import { integrityHash, normalizeVisibleMainlineRecord, validateProvenance } from "./contracts.mjs";

export const M3_VERSIONS = Object.freeze({
  schema: "m3-locator-v1",
  search: "m3-mechanical-search-v1",
  cursor: "m3-cursor-v1",
  range: "m3-r3-range-v1",
});

function fail(message) { throw new Error(message); }
function object(value, label) { return value && typeof value === "object" && !Array.isArray(value) ? value : fail(`${label} must be an object`); }
function text(value, label) { return typeof value === "string" && value.trim() ? value : fail(`${label} is required`); }
function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function iso(value) { return typeof value === "string" && Number.isFinite(Date.parse(value)); }
export function normalizeMechanicalText(value) { return String(value ?? "").normalize("NFKC").toLocaleLowerCase("und").replace(/[\p{P}\p{S}\s]+/gu, ""); }
function encode(value) { return Buffer.from(JSON.stringify(value), "utf8").toString("base64url"); }
function decode(value, label) { try { return JSON.parse(Buffer.from(text(value, label), "base64url").toString("utf8")); } catch { fail(`${label} is invalid`); } }
function token(body, version) { const value = { version, ...body }; return encode({ ...value, checksum: integrityHash(value) }); }
function untoken(raw, version, label) {
  const value = object(decode(raw, label), label); const { checksum, ...body } = value;
  if (body.version !== version || checksum !== integrityHash(body)) fail(`${label} integrity failed`);
  return body;
}

export function normalizeAliasConfig(input = { version: "aliases-empty-v1", entries: [] }) {
  const config = object(input, "alias config"), version = text(config.version, "alias version");
  if (!Array.isArray(config.entries)) fail("alias entries must be an array");
  const seen = new Set();
  const entries = config.entries.map((entry, index) => {
    const value = object(entry, `alias ${index + 1}`);
    const alias = text(value.alias, `alias ${index + 1} alias`), canonicalToken = text(value.canonical_token, `alias ${index + 1} canonical token`);
    const key = normalizeMechanicalText(alias); if (!key || seen.has(key)) fail(`duplicate or empty normalized alias: ${alias}`); seen.add(key);
    return { alias, canonical_token: canonicalToken, source: text(value.source, `alias ${index + 1} source`), change_ref: text(value.change_ref, `alias ${index + 1} change ref`) };
  });
  return { version, entries };
}

function sourceTime(provenance) {
  if (provenance.time_range && typeof provenance.time_range.start === "string" && typeof provenance.time_range.end === "string") {
    if (!Number.isFinite(Date.parse(provenance.time_range.start)) || !Number.isFinite(Date.parse(provenance.time_range.end)) || Date.parse(provenance.time_range.start) > Date.parse(provenance.time_range.end)) fail("canonical provenance has an invalid source time range");
    return structuredClone(provenance.time_range);
  }
  if (typeof provenance.date === "string") return { start: provenance.date, end: provenance.date };
  fail("canonical provenance has no usable source time");
}

function entryBody({ locatorId, dependency, handoffId, segment, ordinal, ids, provenance, timeRange, timePrecision, aliasVersion, previousId, nextId }) {
  return {
    locator_id: locatorId,
    depends_on: structuredClone(dependency),
    sealed_handoff_id: handoffId,
    segment_start_id: segment.start_id,
    segment_end_id: segment.end_id,
    navigation_labels: structuredClone(segment.navigation_labels),
    source_era: provenance.source_era,
    source_range: structuredClone(provenance.source_range),
    segment_time_range: structuredClone(timeRange),
    time_precision: timePrecision,
    previous_locator_id: previousId,
    next_locator_id: nextId,
    source_order: ordinal,
    message_ids: [...ids],
    schema_version: M3_VERSIONS.schema,
    alias_version: aliasVersion,
    provenance: structuredClone(provenance),
    historical_read_only: true,
  };
}

function indexFingerprint(payload) {
  return integrityHash({
    schema_version: payload.schema_version, search_version: payload.search_version,
    alias_version: payload.alias_version, alias_config_integrity: payload.alias_config_integrity, sealed_handoff_id: payload.sealed_handoff_id,
    depends_on: payload.depends_on, source_range: payload.source_range, navigation: payload.navigation,
  });
}

export async function buildM3Locator({ store, canonicalObjectId, sealedHandoffId, aliases, currentNavigation }) {
  if (!store?.readCanonical || !store?.readDerived || !store?.writeDerived) fail("M3 requires the M1 memory store");
  const aliasConfig = normalizeAliasConfig(aliases);
  const canonical = await store.readCanonical(text(canonicalObjectId, "canonical object ID"));
  if (!canonical) fail("M3 canonical archive is missing or deleted");
  const eligibility = await store.eligibility(canonical.object_id);
  if (!eligibility.r1_auto) fail("suppressed canonical cannot build an automatic locator");
  const provenance = validateProvenance(canonical.payload?.provenance);
  const messages = canonical.payload?.content;
  if (!Array.isArray(messages) || !messages.length) fail("canonical archive requires ordered visible messages");
  const ids = messages.map((message, index) => {
    const id = text(message?.id, `canonical message ${index + 1} ID`);
    normalizeVisibleMainlineRecord(message);
    if (message.source_era !== provenance.source_era) fail(`canonical message ${index + 1} source era differs from provenance`);
    return id;
  });
  if (new Set(ids).size !== ids.length) fail("canonical archive contains duplicate message IDs");
  const handoffArtifact = await store.readDerived("sealed_archive_handoff", text(sealedHandoffId, "SEALED handoff ID"));
  if (!handoffArtifact || handoffArtifact.status !== "SEALED" || handoffArtifact.kind !== "sealed_archive_handoff") fail("M3 accepts only a current SEALED archive handoff");
  const handoff = object(handoffArtifact.payload, "SEALED handoff payload");
  if (handoff.state !== "SEALED" || !equal(handoff.depends_on, { object_id: canonical.object_id, revision: canonical.revision }) || !equal(handoffArtifact.depends_on, handoff.depends_on)) fail("SEALED handoff dependency is stale or invalid");
  if (!Array.isArray(handoff.segments) || !handoff.segments.length) fail("SEALED handoff requires final segments");
  if (currentNavigation !== undefined && (!Array.isArray(currentNavigation) || currentNavigation.length !== handoff.segments.length)) fail("current navigation must cover every SEALED segment in order");
  const segmentData = []; let cursor = 0;
  for (let ordinal = 0; ordinal < handoff.segments.length; ordinal++) {
    const frozen = object(handoff.segments[ordinal], `SEALED segment ${ordinal + 1}`);
    const current = currentNavigation === undefined ? frozen : object(currentNavigation[ordinal], `current navigation ${ordinal + 1}`);
    if (current.start_id !== frozen.start_id || current.end_id !== frozen.end_id) fail("current navigation boundary or order differs from the SEALED handoff");
    const segment = { ...frozen, navigation_labels: current.navigation_labels };
    if (!Array.isArray(segment.navigation_labels) || !segment.navigation_labels.length || segment.navigation_labels.some((label) => typeof label !== "string" || !label.trim())) fail("SEALED segment requires navigation labels");
    const first = ids.indexOf(text(segment.start_id, "segment start ID")), last = ids.indexOf(text(segment.end_id, "segment end ID"));
    if (first !== cursor || last < first) fail("SEALED segments omit, overlap, or reorder canonical messages");
    const rangeMessages = messages.slice(first, last + 1); cursor = last + 1;
    const precise = iso(rangeMessages[0]?.timestamp) && iso(rangeMessages.at(-1)?.timestamp);
    if (precise && Date.parse(rangeMessages[0].timestamp) > Date.parse(rangeMessages.at(-1).timestamp)) fail("canonical message time range is reversed");
    segmentData.push({ segment, ordinal, ids: ids.slice(first, last + 1), timeRange: precise ? { start: rangeMessages[0].timestamp, end: rangeMessages.at(-1).timestamp } : sourceTime(provenance), timePrecision: precise ? "message_range" : "source_only" });
  }
  if (cursor !== messages.length) fail("SEALED segments do not cover the canonical source range");
  const locatorIds = segmentData.map(({ segment, ordinal }) => `m3.locator.${integrityHash({ object_id: canonical.object_id, revision: canonical.revision, handoff_id: sealedHandoffId, start_id: segment.start_id, end_id: segment.end_id, ordinal, schema: M3_VERSIONS.schema, alias_version: aliasConfig.version }).slice(0, 32)}`);
  const navigation = segmentData.map((item, ordinal) => {
    const body = entryBody({ locatorId: locatorIds[ordinal], dependency: handoff.depends_on, handoffId: sealedHandoffId, ...item, provenance, aliasVersion: aliasConfig.version, previousId: locatorIds[ordinal - 1] ?? null, nextId: locatorIds[ordinal + 1] ?? null });
    return { ...body, integrity: integrityHash(body) };
  });
  const payload = {
    schema_version: M3_VERSIONS.schema, search_version: M3_VERSIONS.search, alias_version: aliasConfig.version,
    alias_config_integrity: integrityHash(aliasConfig),
    sealed_handoff_id: sealedHandoffId, depends_on: structuredClone(handoff.depends_on), source_range: structuredClone(handoff.source_range),
    navigation,
  };
  payload.index_fingerprint = indexFingerprint(payload);
  const artifactId = `m3.index.${payload.index_fingerprint.slice(0, 32)}`;
  const existing = await store.readDerived("sealed_locator", artifactId);
  if (existing) {
    if (existing.status !== "SEALED" || !equal(existing.payload, payload)) fail("existing M3 locator differs from deterministic rebuild");
    return { artifact: existing, aliases: aliasConfig, idempotent_replay: true };
  }
  const runFingerprint = integrityHash({ artifact_id: artifactId, payload });
  const operation = await store.beginOperation({ idempotencyKey: `m3:${runFingerprint}`, fingerprint: runFingerprint });
  if (operation.status !== "completed") await store.completeOperation(operation.operation_id, artifactId);
  const artifact = await store.writeDerived({ kind: "sealed_locator", artifactId, dependsOn: handoff.depends_on, sourceRange: handoff.source_range, payload, status: "SEALED", processing: { schema_version: M3_VERSIONS.schema, search_version: M3_VERSIONS.search, alias_version: aliasConfig.version }, operationId: operation.operation_id });
  return { artifact, aliases: aliasConfig, idempotent_replay: false };
}

function verifyEntry(entry) { const { integrity, ...body } = object(entry, "locator entry"); if (integrity !== integrityHash(body)) fail("locator entry integrity failed"); return entry; }
function datesIn(value) {
  const out = new Set(); const source = String(value ?? "");
  for (const match of source.matchAll(/(?<!\d)(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?:日)?(?!\d)/g)) out.add(`${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`);
  return out;
}
function ngrams(value, size = 2) { const chars = [...value], out = new Set(); if (chars.length < size) return new Set(chars); for (let i = 0; i <= chars.length - size; i++) out.add(chars.slice(i, i + size).join("")); return out; }
function intersects(a, b) { let count = 0; for (const value of a) if (b.has(value)) count++; return count; }
function inDate(entry, date) { return String(entry.segment_time_range.start).slice(0, 10) <= date && String(entry.segment_time_range.end).slice(0, 10) >= date; }

export function validateHistoryTrigger(trigger, controlledFlows = new Set()) {
  if (trigger === undefined || trigger === null || trigger.kind === "none") return null;
  const value = object(trigger, "history trigger");
  if (["user_history_request", "nightg_history_request"].includes(value.kind)) return { kind: value.kind, request_ref: text(value.request_ref, "explicit history request ref") };
  if (value.kind !== "controlled_fact_check") fail("unknown history trigger");
  const flowId = text(value.flow_id, "controlled flow ID"), requestRef = text(value.request_ref, "controlled request ref");
  if (!controlledFlows.has(flowId)) fail(`controlled flow is not registered: ${flowId}`);
  return { kind: value.kind, flow_id: flowId, request_ref: requestRef };
}

export class M3Recall {
  constructor({ store, locatorArtifactId, aliases, controlledFlows = [], sourceOpenReceiptIssuer = null, now = () => new Date() }) {
    if (!store?.readDerived || !store?.readCanonical || !store?.eligibility) fail("M3 recall requires the M1 memory store");
    this.store = store; this.locatorArtifactId = text(locatorArtifactId, "locator artifact ID"); this.aliases = normalizeAliasConfig(aliases); this.controlledFlows = new Set(controlledFlows.map((flow) => text(flow, "controlled flow ID"))); this.sourceOpenReceiptIssuer = sourceOpenReceiptIssuer; this.now = now;
  }

  validateTrigger(trigger) {
    return validateHistoryTrigger(trigger, this.controlledFlows);
  }

  async load({ explicitR3 = false } = {}) {
    const artifact = await this.store.readDerived("sealed_locator", this.locatorArtifactId);
    if (!artifact) fail("locator is missing or deleted");
    const payload = object(artifact.payload, "locator payload");
    if (payload.schema_version !== M3_VERSIONS.schema || payload.search_version !== M3_VERSIONS.search) fail("locator version is unsupported");
    if (payload.index_fingerprint !== indexFingerprint(payload)) fail("locator index integrity failed");
    if (payload.alias_version !== this.aliases.version) fail("locator alias version differs from active alias config");
    if (payload.alias_config_integrity !== integrityHash(this.aliases)) fail("alias config changed without a new version");
    if (!Array.isArray(payload.navigation) || !payload.navigation.length) fail("locator navigation is missing");
    payload.navigation.forEach(verifyEntry);
    const canonical = await this.store.readCanonical(payload.depends_on.object_id);
    if (!canonical) fail("canonical archive is missing or deleted");
    if (canonical.revision !== payload.depends_on.revision) fail("locator dependency revision is stale");
    const handoff = await this.store.readDerived("sealed_archive_handoff", payload.sealed_handoff_id);
    if (!equal(artifact.depends_on, payload.depends_on) || !equal(artifact.source_range, payload.source_range)) fail("locator wrapper identity or range is stale");
    if (!handoff || handoff.kind !== "sealed_archive_handoff" || handoff.payload?.state !== "SEALED" || !equal(handoff.depends_on, payload.depends_on) || !equal(handoff.payload?.depends_on, payload.depends_on) || !equal(handoff.source_range, payload.source_range) || !equal(handoff.payload?.source_range, payload.source_range)) fail("locator SEALED handoff identity or range is stale");
    const eligibility = await this.store.eligibility(canonical.object_id);
    const suppressed = !eligibility.r1_auto;
    const statuses = [artifact, handoff];
    for (const item of statuses) {
      if (item.status === "SEALED") continue;
      if (!(suppressed && item.status === "rebuild_required" && item.rebuild_reason === "SUPPRESS")) fail("locator has a structural rebuild requirement");
    }
    const provenance = validateProvenance(canonical.payload?.provenance);
    const messages = canonical.payload?.content;
    if (!Array.isArray(messages) || !messages.length || !Array.isArray(handoff.payload?.segments)) fail("locator source structure is missing");
    const ids = messages.map((message, index) => {
      const id = text(message?.id, `canonical message ${index + 1} ID`);
      normalizeVisibleMainlineRecord(message);
      if (message.source_era !== provenance.source_era) fail("canonical message source era differs from provenance");
      return id;
    });
    const locatorIds = new Set(); let nextPosition = 0;
    if (handoff.payload.segments.length !== payload.navigation.length) fail("locator no longer matches the SEALED segment count");
    for (let index = 0; index < payload.navigation.length; index++) {
      const entry = payload.navigation[index], segment = object(handoff.payload.segments[index], `SEALED segment ${index + 1}`);
      if (locatorIds.has(entry.locator_id)) fail("locator contains duplicate IDs"); locatorIds.add(entry.locator_id);
      if (entry.source_order !== index || entry.previous_locator_id !== (payload.navigation[index - 1]?.locator_id ?? null) || entry.next_locator_id !== (payload.navigation[index + 1]?.locator_id ?? null)) fail("locator adjacency is invalid");
      if (entry.segment_start_id !== segment.start_id || entry.segment_end_id !== segment.end_id) fail("locator boundary start/end differs from the SEALED handoff");
      if (!Array.isArray(entry.navigation_labels) || !entry.navigation_labels.length || entry.navigation_labels.some((label) => typeof label !== "string" || !label.trim())) fail("locator requires non-empty navigation labels");
      if (!equal(entry.depends_on, payload.depends_on) || entry.sealed_handoff_id !== payload.sealed_handoff_id || entry.schema_version !== payload.schema_version || entry.alias_version !== payload.alias_version) fail("locator entry identity is stale");
      if (entry.source_era !== provenance.source_era || !equal(entry.source_range, provenance.source_range) || !equal(entry.provenance, provenance) || entry.historical_read_only !== true) fail("locator provenance is stale");
      const first = ids.indexOf(entry.segment_start_id), last = ids.indexOf(entry.segment_end_id);
      if (first !== nextPosition || last < first || !equal(entry.message_ids, ids.slice(first, last + 1))) fail("locator range differs from the canonical source");
      const rangeMessages = messages.slice(first, last + 1), precise = iso(rangeMessages[0]?.timestamp) && iso(rangeMessages.at(-1)?.timestamp);
      const expectedTime = precise ? { start: rangeMessages[0].timestamp, end: rangeMessages.at(-1).timestamp } : sourceTime(provenance);
      if (entry.time_precision !== (precise ? "message_range" : "source_only") || !equal(entry.segment_time_range, expectedTime)) fail("locator time range is stale");
      nextPosition = last + 1;
    }
    if (nextPosition !== ids.length) fail("locator does not cover the canonical source range");
    return { artifact, payload, canonical, handoff, eligibility, suppressed };
  }

  score(entry, query, filters) {
    if (filters.source_era && entry.source_era !== filters.source_era) return null;
    if (filters.date && !inDate(entry, filters.date)) return null;
    const queryNorm = normalizeMechanicalText(query), reasons = new Set(); let score = 0;
    const labels = entry.navigation_labels.map(normalizeMechanicalText);
    if (filters.source_era) { reasons.add("source_filter"); score += 10; }
    if (filters.date) { reasons.add("date_match"); score += 300; }
    for (const date of datesIn(query)) if (inDate(entry, date)) { reasons.add("date_match"); score += 300; }
    if (queryNorm) {
      if (labels.includes(queryNorm)) { reasons.add("exact_label"); score += 500; }
      else if (labels.some((label) => label.includes(queryNorm) || queryNorm.includes(label))) { reasons.add("substring_match"); score += 200; }
      for (const alias of this.aliases.entries) if (queryNorm.includes(normalizeMechanicalText(alias.alias)) && labels.some((label) => label.includes(normalizeMechanicalText(alias.canonical_token)))) { reasons.add("alias_match"); score += 400; }
      if (!reasons.has("exact_label") && !reasons.has("substring_match") && !reasons.has("alias_match")) {
        const queryGrams = ngrams(queryNorm); const overlap = Math.max(0, ...labels.map((label) => intersects(queryGrams, ngrams(label))));
        if (overlap) { reasons.add("ngram_match"); score += 100 + overlap; }
      }
    }
    return reasons.size ? { score, match_reason: [...reasons].sort() } : null;
  }

  async search({ trigger = null, query = "", filters = {}, cursor = null } = {}) {
    const acceptedTrigger = this.validateTrigger(trigger);
    if (!acceptedTrigger) return { status: "not_searched", candidates: [], has_more: false, next_cursor: null };
    text(query, "R1 query");
    filters = object(filters, "R1 filters");
    const normalizedFilters = {};
    if (filters.source_era !== undefined) {
      if (!["chat", "codex", "web"].includes(filters.source_era)) fail("invalid source era filter"); normalizedFilters.source_era = filters.source_era;
    }
    if (filters.date !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.date)) fail("date filter must be YYYY-MM-DD"); normalizedFilters.date = filters.date;
    }
    const loaded = await this.load();
    if (loaded.suppressed || !loaded.eligibility.r1_auto) return { status: "searched_no_match", candidates: [], has_more: false, next_cursor: null, result_set_fingerprint: integrityHash({ suppressed: loaded.canonical.object_id, query: normalizeMechanicalText(query), filters: normalizedFilters }) };
    const resultIdentity = { query: normalizeMechanicalText(query), filters: normalizedFilters, index_fingerprint: loaded.payload.index_fingerprint, alias_version: this.aliases.version, sort: "score-desc,time-asc,source-order-asc,locator-id-asc", search_version: M3_VERSIONS.search };
    const resultSetFingerprint = integrityHash(resultIdentity);
    let offset = 0;
    if (cursor) { const parsed = untoken(cursor, M3_VERSIONS.cursor, "R1 cursor"); if (parsed.result_set_fingerprint !== resultSetFingerprint || !Number.isInteger(parsed.offset) || parsed.offset < 0) fail("R1 cursor does not match the current result set"); offset = parsed.offset; }
    const matches = loaded.payload.navigation.map((entry) => ({ entry, match: this.score(entry, query, normalizedFilters) })).filter((item) => item.match).sort((a, b) => b.match.score - a.match.score || String(a.entry.segment_time_range.start).localeCompare(String(b.entry.segment_time_range.start)) || a.entry.source_order - b.entry.source_order || a.entry.locator_id.localeCompare(b.entry.locator_id));
    const page = matches.slice(offset, offset + 3), hasMore = offset + page.length < matches.length;
    const candidates = page.map(({ entry, match }) => ({ locator_id: entry.locator_id, segment_start_id: entry.segment_start_id, segment_end_id: entry.segment_end_id, segment_time_range: structuredClone(entry.segment_time_range), time_precision: entry.time_precision, source_era: entry.source_era, navigation_labels: structuredClone(entry.navigation_labels), match_reason: match.match_reason, provenance: structuredClone(entry.provenance), historical_read_only: true }));
    return { status: candidates.length ? "candidates" : "searched_no_match", candidates, has_more: hasMore, next_cursor: hasMore ? token({ result_set_fingerprint: resultSetFingerprint, offset: offset + page.length }, M3_VERSIONS.cursor) : null, result_set_fingerprint: resultSetFingerprint };
  }

  rangeToken(payload, first, last) { return token({ first_locator_id: payload.navigation[first].locator_id, last_locator_id: payload.navigation[last].locator_id }, M3_VERSIONS.range); }

  async read({ trigger = null, locator_id: locatorId, range_token: rangeToken = null, expansion = null, source_open: sourceOpen = null } = {}) {
    const acceptedTrigger = this.validateTrigger(trigger); if (!acceptedTrigger) fail("R3 requires an explicit history trigger");
    const loaded = await this.load({ explicitR3: true });
    if (loaded.suppressed && !loaded.eligibility.explicit_r3) fail("suppressed archive does not allow explicit R3");
    if (!loaded.suppressed && !loaded.eligibility.explicit_r3) fail("archive is not eligible for explicit R3");
    const entries = loaded.payload.navigation;
    let first, last;
    if (rangeToken) {
      const parsed = untoken(rangeToken, M3_VERSIONS.range, "R3 range token");
      first = entries.findIndex((entry) => entry.locator_id === parsed.first_locator_id);
      last = entries.findIndex((entry) => entry.locator_id === parsed.last_locator_id);
      if (first < 0 || last < first) fail("R3 range token is stale or invalid");
      if (expansion === "expand_previous") { if (first === 0) fail("R3 is already at the handoff start"); first--; }
      else if (expansion === "expand_next") { if (last === entries.length - 1) fail("R3 is already at the handoff end"); last++; }
      else fail("R3 range continuation requires one explicit single-step expansion");
    } else {
      if (expansion) fail("initial R3 read cannot expand automatically");
      first = entries.findIndex((entry) => entry.locator_id === text(locatorId, "locator ID"));
      if (first < 0) fail("unknown locator ID"); last = first;
    }
    const selected = entries.slice(first, last + 1);
    for (let i = 1; i < selected.length; i++) if (selected[i - 1].next_locator_id !== selected[i].locator_id || selected[i].previous_locator_id !== selected[i - 1].locator_id) fail("R3 locator adjacency is invalid");
    const canonicalMessages = loaded.canonical.payload.content, positions = new Map(canonicalMessages.map((message, index) => [message.id, index]));
    const start = positions.get(selected[0].segment_start_id), end = positions.get(selected.at(-1).segment_end_id);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) fail("R3 range is absent from canonical source");
    const messages = canonicalMessages.slice(start, end + 1).map((message) => ({ id: message.id, role: message.role, text: typeof message.text === "string" ? message.text : "", visible_multimodal_text: structuredClone(message.visible_multimodal_text ?? []), attachments: structuredClone(message.attachments ?? []), timestamp: typeof message.timestamp === "string" ? message.timestamp : null }));
    const timeRange = { start: selected[0].segment_time_range.start, end: selected.at(-1).segment_time_range.end };
    const result = {
      status: "bounded_history", locator_ids: selected.map((entry) => entry.locator_id),
      bounded_range: { start_id: selected[0].segment_start_id, end_id: selected.at(-1).segment_end_id },
      messages, segment_time_range: timeRange, source_era: loaded.canonical.payload.provenance.source_era,
      source_type: loaded.canonical.payload.provenance.source_type, source_range: loaded.canonical.payload.provenance.source_range,
      provenance: structuredClone(loaded.canonical.payload.provenance), historical_read_only: true,
      instruction_authority: "none", factual_scope: "recorded_conversation_only",
      range_token: this.rangeToken(loaded.payload, first, last), can_expand_previous: first > 0, can_expand_next: last < entries.length - 1,
    };
    if (sourceOpen !== null) {
      if (!this.sourceOpenReceiptIssuer?.issue) fail("R3 source-open correlation requires M3 issuer authority");
      const correlation = object(sourceOpen, "R3 source-open correlation");
      for (const key of Object.keys(correlation)) if (!new Set(["delivery_id", "candidate_id"]).has(key)) fail(`R3 source-open correlation contains forbidden field: ${key}`);
      const body = { delivery_id: text(correlation.delivery_id, "delivery ID"), candidate_id: text(correlation.candidate_id, "candidate ID"), trigger: acceptedTrigger, request_ref: acceptedTrigger.request_ref, canonical_object_id: loaded.canonical.object_id, canonical_revision: loaded.canonical.revision, sealed_handoff_id: loaded.payload.sealed_handoff_id, actual_locator_ids: [...result.locator_ids], actual_range: structuredClone(result.bounded_range), read_success: true, opened_at: this.now().toISOString() };
      result.source_open_receipt = await this.sourceOpenReceiptIssuer.issue(body);
    }
    return result;
  }
}
