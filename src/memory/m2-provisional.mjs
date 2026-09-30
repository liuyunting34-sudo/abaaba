import { mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { integrityHash, normalizeVisibleMainlineRecord } from "./contracts.mjs";
import {
  createBoundaryResolution, createCandidateRevision, createGlmReview, createSeamArtifact,
  analyzeArchiveExchanges, archiveMessageBodyChars, createSeamResolution, packArchiveMessageRange, packArchiveMessages, parseGeminiSeamCandidate,
} from "./m2-archive.mjs";
import { geminiSeamPrompt, geminiSplitPrompt, glmReviewPrompt, glmSeamPrompt, M2_GEMINI_MODEL, M2_GLM_MODEL } from "./m2-adapters.mjs";
import {
  deriveSeamEvidence, hasInternalBoundaryIssue, manualFileManifest, M2_MANUAL_GEMINI_PROMPT, M2_MANUAL_GLM_PROMPT,
  navigationLabel, NIGHTG_ANTIGRAVITY_RULES, validateManualGemini, validateManualGlm, verifyNightgAntigravityRules,
} from "./m2-manual-files.mjs";
import { createManualSemanticFinal, createManualSemanticSeamFinal } from "./m2-manual-final.mjs";

export const PROVISIONAL_VERSIONS = Object.freeze({
  schema: "m2-provisional-v4", packing: "m2-packing-v2", workflow: "manual-two-step-v1", gemini_model: M2_GEMINI_MODEL,
  gemini_route: "antigravity-desktop-project", gemini_reasoning: "high",
  gemini_agents: NIGHTG_ANTIGRAVITY_RULES.agents, gemini_agents_sha256: NIGHTG_ANTIGRAVITY_RULES.agents_sha256,
  gemini_skill: NIGHTG_ANTIGRAVITY_RULES.skill, gemini_skill_sha256: NIGHTG_ANTIGRAVITY_RULES.skill_sha256,
  gemini_split_prompt: M2_MANUAL_GEMINI_PROMPT, gemini_seam_prompt: "derived-from-two-step-output-v2",
  glm_model: M2_GLM_MODEL, glm_route: "bigmodel-web", glm_mode: "extreme",
  glm_review_prompt: M2_MANUAL_GLM_PROMPT, glm_seam_prompt: "derived-from-two-step-output-v2",
});

function versionsFor(attestation) {
  return Object.freeze({ ...PROVISIONAL_VERSIONS,
    gemini_agents: attestation.agents, gemini_agents_sha256: attestation.agents_sha256,
    gemini_skill: attestation.skill, gemini_skill_sha256: attestation.skill_sha256,
  });
}

function fail(message) { throw new Error(message); }
function text(value, name) { return typeof value === "string" && value.trim() ? value : fail(`${name} is required`); }
function hashRecord(record) { const { integrity, ...body } = record; return integrityHash(body); }
function checked(record) {
  if (!record || record.integrity !== hashRecord(record)) fail("provisional staging integrity check failed");
  return record;
}
async function load(file) {
  try { return checked(JSON.parse(await readFile(file, "utf8"))); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}
async function save(file, record) {
  const value = { ...record, integrity: hashRecord(record) };
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  await rename(tmp, file);
}
function sourceFrom(snapshot) {
  return {
    object_id: `provisional.${snapshot.source_object_id}`, revision: 1,
    source_pointer: `isolated-copy://${snapshot.source_object_id}`,
    provenance: { date: snapshot.source_date, source_era: snapshot.source_era, source_type: "archive", source_range: snapshot.source_object_id, historical_read_only: true },
    messages: snapshot.messages,
  };
}
function normalizeCopy(copy) {
  if (copy?.copy_kind !== "isolated_history_copy" && copy?.copy_kind !== "synthetic_fixture") fail("input must declare an isolated history copy or synthetic fixture");
  const sourceObjectId = text(copy.source_object_id, "stable source_object_id");
  if (!/^[a-zA-Z0-9._-]+$/.test(sourceObjectId) || sourceObjectId === "." || sourceObjectId === "..") fail("source_object_id contains unsupported characters");
  const sourceDate = text(copy.source_date, "source_date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sourceDate)) fail("source_date must be YYYY-MM-DD");
  if (!["chat", "codex", "web"].includes(copy.source_era)) fail("source_era must be chat, codex or web");
  if (!Array.isArray(copy.messages) || !copy.messages.length) fail("input requires ordered messages");
  const seen = new Set();
  const messages = copy.messages.map((message, i) => {
    const id = text(message?.id, `message ${i} stable ID`);
    if (seen.has(id)) fail(`duplicate message ID: ${id}`);
    seen.add(id);
    const normalized = normalizeVisibleMainlineRecord(message);
    if (normalized.source_era !== copy.source_era) fail(`source era mismatch at ${id}`);
    const provenance = {};
    for (const key of ["source_message_id", "source_container_id", "timestamp", "source_record_fingerprint"]) {
      if (typeof message[key] === "string" && message[key]) provenance[key] = message[key];
    }
    if (Number.isInteger(message.source_order) && message.source_order > 0) provenance.source_order = message.source_order;
    if (typeof message.source_frame === "string" && message.source_frame) provenance.source_frame = message.source_frame;
    return { id, ...normalized, ...provenance };
  });
  let regressionCore = null;
  if (copy.regression_core) {
    if (!copy.closed_copy || copy.copy_kind !== "isolated_history_copy") fail("regression CORE requires a closed isolated copy");
    const start = messages.findIndex((message) => message.id === copy.regression_core.start_id);
    const end = messages.findIndex((message) => message.id === copy.regression_core.end_id);
    if (start < 1 || end < start || end >= messages.length - 1) fail("regression CORE must have both halos and ordered message boundaries");
    const ids = messages.slice(start, end + 1).map((message) => message.id);
    if (JSON.stringify(ids) !== JSON.stringify(copy.regression_core.message_ids)) fail("regression CORE message IDs do not match source order");
    regressionCore = { start_id: ids[0], end_id: ids.at(-1), message_ids: ids };
  }
  const packingMode = copy.packing_mode ?? "legacy_auto_message";
  if (!new Set(["legacy_auto_message", "closed_message_manual", "complete_exchange_manual", "complete_exchange_multi_user_manual"]).has(packingMode)) fail("unsupported packing_mode");
  return { copy_kind: copy.copy_kind, source_object_id: sourceObjectId, source_date: sourceDate, source_era: copy.source_era, closed_copy: copy.closed_copy === true, packing_mode: packingMode, regression_core: regressionCore, original_input_fingerprint: copy.original_input_fingerprint ?? null, ingress_summary: copy.ingress_summary ? structuredClone(copy.ingress_summary) : null, messages };
}
function activeCount(state) {
  const count = state.packages.filter((pkg) => {
    const stage = pkgStage(state, pkg);
    return pkg.status !== "provisional-complete" && pkg.status !== "abandoned" && !stage.startsWith("needs_sol_") && stage !== "deferred_left_seam";
  }).length;
  return state.packages.some((pkg) => pkgStage(state, pkg) === "awaiting_canary_release") ? Math.max(3, count) : count;
}
function pendingReviewCount(state) { return state.packages.filter((pkg) => pkg.status !== "abandoned" && pkgStage(state, pkg).startsWith("needs_sol_")).length; }
function allIds(packages) { return packages.flatMap((pkg) => pkg.block.core.message_ids); }
function bodyChars(message) { return archiveMessageBodyChars(message); }
function rangeSummary(messages) { return messages.length ? { start_id: messages[0].id, end_id: messages.at(-1).id, message_count: messages.length } : null; }
function manualProgress(snapshot, releasedCount) {
  if (snapshot.packing_mode === "closed_message_manual") {
    const complete = snapshot.messages.slice(releasedCount);
    return {
      complete_after: snapshot.messages.length,
      delta_message_count: complete.length,
      delta_exchange_count: 0,
      delta_rendered_chars: complete.reduce((sum, message) => sum + bodyChars(message), 0),
      incomplete_tail: null,
    };
  }
  const analysis = analyzeArchiveExchanges(snapshot.messages, { allow_consecutive_users: snapshot.packing_mode === "complete_exchange_multi_user_manual" });
  if (releasedCount > analysis.complete_after) fail("queue cursor extends beyond the last complete exchange");
  const complete = snapshot.messages.slice(releasedCount, analysis.complete_after);
  const exchangeCount = analysis.units.filter(([first]) => first >= releasedCount).length;
  return {
    complete_after: analysis.complete_after,
    delta_message_count: complete.length,
    delta_exchange_count: exchangeCount,
    delta_rendered_chars: complete.reduce((sum, message) => sum + bodyChars(message), 0),
    incomplete_tail: analysis.incomplete_tail.message_ids.length ? { ...analysis.incomplete_tail, message_count: analysis.incomplete_tail.message_ids.length, state: "awaiting_assistant" } : null,
  };
}
function provisionalRecord(pkg, now) {
  const activeResolutionIds = Object.values(pkg.resolutions).filter(Boolean).map((item) => item.resolution_id);
  const supersededResolutionIds = (pkg.superseded_resolutions ?? []).map((item) => item.resolution_id);
  return { package_id: pkg.package_id, classification: "provisional-only", source_object_id: pkg.source_object_id, source_range: pkg.source_range, input_fingerprint: pkg.input_fingerprint, source_fingerprint: pkg.source_fingerprint, original_input_fingerprint: pkg.original_input_fingerprint, packing_version: pkg.packing_version, versions: pkg.versions, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review?.review_id ?? null, seam_id: pkg.seam?.seam_id ?? null, semantic_final_kind: pkg.manual_semantic_final ? "manual_semantic_final" : "model_review", semantic_final_artifact_id: pkg.manual_semantic_final?.artifact_id ?? null, semantic_seam_final_artifact_id: pkg.manual_semantic_seam_final?.artifact_id ?? null, resolution_ids: activeResolutionIds, active_resolution_ids: activeResolutionIds, superseded_resolution_ids: supersededResolutionIds, completed_at: now, formal_archive_state: null, formal_locator: null };
}
function modelJson(raw, kind) {
  const trimmed = raw.trim();
  try { JSON.parse(trimmed); return { json: trimmed, projection: "direct-json", warnings: [] }; } catch {}
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed);
  if (fenced) {
    try { JSON.parse(fenced[1]); return { json: fenced[1], projection: "json-code-fence", warnings: [] }; } catch {}
  }
  if (kind.startsWith("gemini_")) {
    const first = trimmed.indexOf("{"); const last = trimmed.lastIndexOf("}");
    if (first >= 0 && last > first && !trimmed.slice(last + 1).trim()) {
      const prefix = trimmed.slice(0, first).trim();
      if (/^Error: API error \(attempt \d+\): UNAVAILABLE \(code 503\): No capacity available for model gemini-3\.8-flash-high on the server \(Error ID: [^)]+\)\s+Viewed SKILL\.md:\d+-\d+$/s.test(prefix)) {
        const json = trimmed.slice(first, last + 1);
        try { JSON.parse(json); return { json, projection: "antigravity-capacity-wrapper", warnings: ["antigravity_prior_attempt_503"] }; } catch {}
      }
    }
  }
  return { json: raw, projection: "unrecognized", warnings: [] };
}
function pkgStage(state, pkg) {
  if (pkg.versions?.workflow === "manual-two-step-v1") {
    const untouched = !pkg.candidate && !pkg.attempts?.length && !Object.keys(pkg.raw_outputs ?? {}).length;
    const stalePrompt = pkg.versions.gemini_split_prompt !== PROVISIONAL_VERSIONS.gemini_split_prompt || pkg.versions.glm_review_prompt !== PROVISIONAL_VERSIONS.glm_review_prompt;
    if (untouched && stalePrompt) return "awaiting_canary_release";
    if (!pkg.candidate) return "gemini_split";
    const previous = state.packages[pkg.ordinal - 1];
    if (pkg.manual_semantic_final) {
      if (previous && !pkg.manual_semantic_seam_final) return "waiting_manual_semantic_seam_final";
      return "provisional-complete";
    }
    if (!pkg.review) return "glm_review";
    if (pkg.review.boundary_review === "FLAGGED" && !pkg.resolutions.boundary) return "needs_sol_boundary_resolution";
    if (validLeftSeamDeferral(state, pkg)) return "deferred_left_seam";
    if (previous && ((!previous.review && !previous.manual_semantic_final) || (!pkg.seam && !pkg.manual_semantic_seam_final))) return "waiting_previous_review";
    if (pkg.seam && ["FLAGGED", "NEEDS_REVIEW"].includes(pkg.seam.decision) && !pkg.resolutions.seam) return "needs_sol_seam_resolution";
    return "provisional-complete";
  }
  if (!pkg.candidate) return "gemini_split";
  const previous = state.packages[pkg.ordinal - 1];
  if (previous && !previous.candidate) return "waiting_previous_split";
  if (previous && !pkg.gemini_seam) return "gemini_seam";
  if (!pkg.review) return "glm_review";
  if (previous && !pkg.seam) return "glm_seam";
  if (pkg.review.boundary_review === "FLAGGED" && !pkg.resolutions.boundary) return "needs_sol_boundary_resolution";
  if (pkg.seam && ["FLAGGED", "NEEDS_REVIEW"].includes(pkg.seam.decision) && !pkg.resolutions.seam) return "needs_sol_seam_resolution";
  return "provisional-complete";
}

function validLeftSeamDeferral(state, pkg) {
  const deferral = pkg.left_seam_deferral;
  const previous = state.packages[pkg.ordinal - 1];
  return Boolean(deferral?.kind === "deferred_left_seam" && deferral.status === "OPEN"
    && pkg.versions?.workflow === "manual-two-step-v1" && previous?.package_id === deferral.predecessor_package_id
    && previous.candidate?.revision_id === deferral.predecessor_candidate_revision_id && !previous.review
    && pkg.candidate?.revision_id === deferral.candidate_revision_id && pkg.review?.review_id === deferral.review_id
    && !pkg.seam && !pkg.resolutions?.seam);
}

function reconcileManualSeams(state, ordinal) {
  const affected = [];
  for (const rightOrdinal of new Set([ordinal, ordinal + 1])) {
    if (rightOrdinal < 1) continue;
    const previous = state.packages[rightOrdinal - 1], pkg = state.packages[rightOrdinal];
    if (!pkg || pkg.versions?.workflow !== "manual-two-step-v1" || pkg.seam || pkg.manual_semantic_seam_final) continue;
    if (!previous?.candidate || !previous.review || !pkg.candidate || !pkg.review) continue;
    const evidence = deriveSeamEvidence(previous.candidate, pkg.candidate, previous.review, pkg.review, {
      left_has_cross_seam_right_halo: previous.block.right_halo.message_ids.includes(pkg.block.core.start_id),
      right_has_cross_seam_left_halo: pkg.block.left_halo.message_ids.includes(previous.block.core.end_id),
    });
    pkg.gemini_seam = evidence.gemini;
    pkg.seam = createSeamArtifact(previous.block, pkg.block, previous.candidate, pkg.candidate, evidence.gemini, evidence.glm, { schema_version: pkg.versions.schema, gemini_prompt_version: pkg.versions.gemini_seam_prompt, gemini_model_version: pkg.versions.gemini_model, glm_prompt_version: pkg.versions.glm_seam_prompt, glm_model_version: pkg.versions.glm_model });
    if (pkg.left_seam_deferral?.status === "OPEN") {
      pkg.left_seam_deferral.status = "RESOLVED";
      pkg.left_seam_deferral.resolved_at = new Date().toISOString();
      pkg.left_seam_deferral.resolution = "seam_derived";
      pkg.left_seam_deferral.seam_id = pkg.seam.seam_id;
    }
    affected.push(pkg);
  }
  return affected;
}

function completeExchangeBoundaryAfterIds(snapshot) {
  const ends = new Set(), messages = snapshot.messages;
  if (snapshot.packing_mode === "closed_message_manual") {
    for (let start = 0; start < messages.length;) {
      let after = start + 1;
      while (after < messages.length && messages[after].source_frame === messages[start].source_frame) after += 1;
      for (const [, unitAfter] of analyzeArchiveExchanges(messages.slice(start, after), { allow_consecutive_users: true }).units) ends.add(messages[start + unitAfter - 1].id);
      start = after;
    }
  } else {
    const allowConsecutive = snapshot.packing_mode === "complete_exchange_multi_user_manual";
    for (const [, unitAfter] of analyzeArchiveExchanges(messages, { allow_consecutive_users: allowConsecutive }).units) ends.add(messages[unitAfter - 1].id);
  }
  return [...ends];
}

export class M2ProvisionalQueue {
  static async open(root, { targetBodyChars = 40_000, haloBodyChars = 5_000, maxInFlight = 3, antigravityRules = {}, manualFinalAllowlist = { packages: [], seams: [] } } = {}) {
    if (!path.isAbsolute(root) || path.basename(root) !== "m2-provisional") fail("provisional root must be an absolute m2-provisional directory");
    if (!Number.isInteger(maxInFlight) || maxInFlight < 1) fail("max in-flight packages must be a positive integer");
    const attestation = await verifyNightgAntigravityRules(antigravityRules);
    await mkdir(root, { recursive: true });
    if (path.normalize(await realpath(root)).toLowerCase() !== path.normalize(path.resolve(root)).toLowerCase()) fail("provisional root may not pass through a filesystem link");
    if (!Array.isArray(manualFinalAllowlist?.packages) || !Array.isArray(manualFinalAllowlist?.seams)) fail("manual final allowlist must contain package and seam arrays");
    const queue = new M2ProvisionalQueue(root, { target_body_chars: targetBodyChars, halo_body_chars: haloBodyChars, packing_version: PROVISIONAL_VERSIONS.packing }, antigravityRules, versionsFor(attestation), maxInFlight, manualFinalAllowlist);
    if (!await load(queue.stateFile)) await save(queue.stateFile, { format: "m2-provisional-state-v1", classification: "provisional-only", source: null, released_count: 0, tail: null, packages: [] });
    return queue;
  }
  constructor(root, packing, antigravityRules, versions, maxInFlight, manualFinalAllowlist) { this.root = root; this.packing = packing; this.antigravityRules = antigravityRules; this.versions = versions; this.maxInFlight = maxInFlight; this.manualFinalAllowlist = structuredClone(manualFinalAllowlist); this.stateFile = path.join(root, "state.json"); this.snapshotFile = path.join(root, "snapshot.json"); }
  async assertRules() { await verifyNightgAntigravityRules(this.antigravityRules); }
  assertPackageRules(pkg) {
    for (const key of ["gemini_agents", "gemini_agents_sha256", "gemini_skill", "gemini_skill_sha256"]) {
      if (pkg.versions?.[key] !== this.versions[key]) fail("package rule version stale; restart required");
    }
  }
  async state() { return await load(this.stateFile); }
  async snapshot() { return await load(this.snapshotFile); }
  async scan(copy) {
    await this.assertRules();
    const normalized = normalizeCopy(copy);
    const state = await this.state();
    const old = await this.snapshot();
    if (old) {
      if (old.source_object_id !== normalized.source_object_id || old.copy_kind !== normalized.copy_kind || old.source_era !== normalized.source_era || old.source_date !== normalized.source_date || old.packing_mode !== normalized.packing_mode) fail("new scan does not match the staged source");
      if ((old.original_input_fingerprint ?? null) !== normalized.original_input_fingerprint) fail("original input fingerprint changed on rescan");
      if (integrityHash(old.ingress_summary ?? null) !== integrityHash(normalized.ingress_summary)) fail("source ingress summary changed on rescan");
      if (JSON.stringify(old.regression_core) !== JSON.stringify(normalized.regression_core)) fail("regression CORE changed on rescan");
      if (normalized.messages.length < old.messages.length) fail("new scan removed prior source messages");
      let metadataRepack = false;
      let contentRepair = false;
      for (let i = 0; i < old.messages.length; i++) {
        if (integrityHash(old.messages[i]) === integrityHash(normalized.messages[i])) continue;
        const { source_frame: priorFrame, ...priorStable } = old.messages[i];
        const { source_frame: nextFrame, ...nextStable } = normalized.messages[i];
        if (integrityHash(priorStable) !== integrityHash(nextStable)) {
          if (copy.repair_unstarted === true && normalized.source_object_id.startsWith("shadow-") && state.packages.every((pkg) => !pkg.attempts.length && !Object.keys(pkg.raw_outputs).length && pkg.status !== "provisional-complete")) { contentRepair = true; continue; }
          fail(`source changed at stable message ID ${old.messages[i].id}`);
        }
        metadataRepack = true;
      }
      if (metadataRepack || contentRepair) {
        if (state.packages.some((pkg) => pkg.attempts.length || Object.keys(pkg.raw_outputs).length || pkg.status === "provisional-complete")) fail("source-frame metadata changed after model work began; use a new source copy");
        state.repairs ??= [];
        state.repairs.push({ at: new Date().toISOString(), reason: contentRepair ? "unstarted-shadow-source-repair" : "unstarted-source-frame-repack", prior_source_fingerprint: old.source_fingerprint, next_source_fingerprint: integrityHash(normalized.messages) });
        state.packages = []; state.released_count = 0; state.tail = null;
      }
      if (old.closed_copy && normalized.messages.length !== old.messages.length) fail("closed copy cannot grow");
      if (old.closed_copy && !normalized.closed_copy) fail("closed copy cannot reopen");
    }
    if (normalized.packing_mode !== "legacy_auto_message") manualProgress(normalized, state.released_count);
    const snapshot = { ...normalized, source_fingerprint: integrityHash(normalized.messages), scanned_at: new Date().toISOString() };
    await save(this.snapshotFile, snapshot);
    state.source = { copy_kind: normalized.copy_kind, source_object_id: normalized.source_object_id, source_era: normalized.source_era, packing_mode: normalized.packing_mode, source_fingerprint: snapshot.source_fingerprint, source_count: normalized.messages.length, closed_copy: normalized.closed_copy, ingress_summary: normalized.ingress_summary };
    if (normalized.packing_mode !== "legacy_auto_message") this.refreshManualState(state, snapshot);
    else this.release(state, snapshot);
    await save(this.stateFile, state);
    return this.summary(state);
  }
  refreshManualState(state, snapshot) {
    const progress = manualProgress(snapshot, state.released_count);
    const processedPackages = [];
    for (const pkg of state.packages) {
      if (pkg.status !== "provisional-complete") break;
      processedPackages.push(pkg);
    }
    state.high_water = {
      canonical: snapshot.messages.at(-1)?.id ?? null,
      extracted: progress.complete_after ? snapshot.messages[progress.complete_after - 1]?.id ?? null : null,
      processed: processedPackages.at(-1)?.source_range?.end_id ?? null,
    };
    state.pending_delta = {
      message_count: progress.delta_message_count,
      exchange_count: progress.delta_exchange_count,
      rendered_chars: progress.delta_rendered_chars,
    };
    state.incomplete_tail = progress.incomplete_tail;
    const remaining = snapshot.messages.slice(state.released_count, progress.complete_after);
    state.tail = remaining.length ? { ...rangeSummary(remaining), state: activeCount(state) >= this.maxInFlight ? "awaiting_queue_slot" : "ready_for_manual_sync" } : progress.incomplete_tail;
  }
  fillManualSlots(state, snapshot) {
    const source = sourceFrom(snapshot), progress = manualProgress(snapshot, state.released_count);
    const packageStart = state.packages.length;
    if (progress.complete_after > state.released_count) {
      const boundaryMode = snapshot.packing_mode === "complete_exchange_multi_user_manual" ? "complete_exchange_multi_user" : snapshot.packing_mode === "complete_exchange_manual" ? "complete_exchange" : "message";
      const blocks = packArchiveMessageRange(source, { ...this.packing, boundary_mode: boundaryMode }, { start_index: state.released_count, end_index: progress.complete_after });
      for (const block of blocks) {
        if (activeCount(state) >= this.maxInFlight) break;
        const first = source.messages.findIndex((message) => message.id === block.core.start_id);
        if (first !== state.released_count) fail("manual sync would skip messages");
        this.addPackage(state, snapshot, source, { ...block, ordinal: state.packages.length }, first + block.core.message_ids.length);
      }
    }
    return state.packages.length - packageStart;
  }
  async syncIncremental() {
    await this.assertRules();
    const state = await this.state(), snapshot = await this.snapshot();
    if (!snapshot || snapshot.packing_mode === "legacy_auto_message") fail("current source does not use manual sync");
    const source = sourceFrom(snapshot), syncStart = state.released_count, progress = manualProgress(snapshot, state.released_count);
    const generatedPackageCount = this.fillManualSlots(state, snapshot);
    const synced = source.messages.slice(syncStart, state.released_count);
    state.last_sync = {
      at: new Date().toISOString(), source_fingerprint: snapshot.source_fingerprint, released_count: state.released_count,
      message_count: synced.length,
      exchange_count: ["complete_exchange_manual", "complete_exchange_multi_user_manual"].includes(snapshot.packing_mode) ? analyzeArchiveExchanges(synced, { allow_consecutive_users: snapshot.packing_mode === "complete_exchange_multi_user_manual" }).units.length : 0,
      rendered_chars: synced.reduce((sum, message) => sum + bodyChars(message), 0),
      generated_package_count: generatedPackageCount,
      result: generatedPackageCount ? "packages_generated" : progress.complete_after === syncStart ? "no_new_complete_exchange" : "awaiting_queue_slot",
    };
    this.refreshManualState(state, snapshot);
    await save(this.stateFile, state);
    return this.summary(state);
  }
  release(state, snapshot) {
    const source = sourceFrom(snapshot);
    if (snapshot.regression_core) {
      if (state.packages.length) return;
      const ids = source.messages.map((message) => message.id);
      const first = ids.indexOf(snapshot.regression_core.start_id);
      const after = ids.indexOf(snapshot.regression_core.end_id) + 1;
      const core = snapshot.regression_core;
      const left_halo = { start_id: ids[0], end_id: ids[first - 1], message_ids: ids.slice(0, first) };
      const right_halo = { start_id: ids[after], end_id: ids.at(-1), message_ids: ids.slice(after) };
      const processing = { ...this.packing, packing_version: "m2-shadow-regression-v1" };
      const block = { block_id: `m2.block.${integrityHash({ source: source.object_id, core, left_halo, right_halo, processing }).slice(0, 32)}`, ordinal: 0,
        depends_on: { object_id: source.object_id, revision: source.revision }, core, left_halo, right_halo,
        source_range: { canonical: source.provenance.source_range, core, left_halo, right_halo },
        core_body_chars: source.messages.slice(first, after).reduce((n, message) => n + bodyChars(message), 0), processing, provenance: structuredClone(source.provenance), state: "CANDIDATE" };
      this.addPackage(state, snapshot, source, block, core.message_ids.length);
      state.tail = null;
      return;
    }
    const blocks = packArchiveMessages(source, this.packing);
    const already = allIds(state.packages);
    if (JSON.stringify(already) !== JSON.stringify(source.messages.slice(0, state.released_count).map((message) => message.id))) fail("queue cursor does not match stable message IDs");
    for (const block of blocks) {
      if (activeCount(state) >= this.maxInFlight) break;
      const firstIndex = source.messages.findIndex((message) => message.id === block.core.start_id);
      if (firstIndex < state.released_count) continue;
      if (firstIndex !== state.released_count) fail("queue would skip messages");
      const after = firstIndex + block.core.message_ids.length;
      const isTail = after === source.messages.length;
      if (isTail && !snapshot.closed_copy) break;
      if (!snapshot.closed_copy && block.right_halo.message_ids.reduce((sum, id) => sum + bodyChars(source.messages.find((message) => message.id === id)), 0) < this.packing.halo_body_chars) break;
      this.addPackage(state, snapshot, source, block, after);
    }
    state.tail = state.released_count < source.messages.length ? { start_id: source.messages[state.released_count].id, end_id: source.messages.at(-1).id, message_count: source.messages.length - state.released_count, state: "awaiting_more_or_queue_slot" } : null;
  }
  addPackage(state, snapshot, source, block, releasedCount) {
      const ordinal = state.packages.length;
      const coreFrames = [...new Set(block.core.message_ids.map((id) => source.messages.find((message) => message.id === id)?.source_frame).filter(Boolean))];
      const pkg = {
        package_id: `PKG-${String(ordinal + 1).padStart(4, "0")}`, ordinal, block,
        source_object_id: snapshot.source_object_id, source_range: block.core,
        source_era: snapshot.source_era, source_frames: coreFrames,
        source_fingerprint: snapshot.source_fingerprint,
        original_input_fingerprint: snapshot.original_input_fingerprint,
        input_fingerprint: integrityHash({ core: block.core, left_halo: block.left_halo, right_halo: block.right_halo, messages: [...block.left_halo.message_ids, ...block.core.message_ids, ...block.right_halo.message_ids].map((id) => source.messages.find((message) => message.id === id)) }),
        packing_version: block.processing.packing_version, versions: structuredClone(this.versions),
        status: "in-progress", raw_outputs: {}, attempts: [], candidate: null, gemini_seam: null, review: null, seam: null,
        resolutions: { boundary: null, seam: null }, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), completed_at: null,
      };
      state.packages.push(pkg);
      state.released_count = releasedCount;
  }
  summary(state) {
    return { classification: state.classification, source: state.source, released_count: state.released_count, high_water: state.high_water ?? null, pending_delta: state.pending_delta ?? null, incomplete_tail: state.incomplete_tail ?? null, last_sync: state.last_sync ?? null, tail: state.tail, in_flight: activeCount(state), pending_review: pendingReviewCount(state), packages: state.packages.map((pkg) => ({ package_id: pkg.package_id, source_range: pkg.source_range, source_era: pkg.source_era, source_frames: pkg.source_frames, status: pkg.status, stage: pkgStage(state, pkg), input_fingerprint: pkg.input_fingerprint, attempts: pkg.attempts.length })) };
  }
  async list() { return this.summary(await this.state()); }
  async package(packageId) {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    const snapshot = await this.snapshot();
    if (!snapshot) fail("source snapshot missing");
    const source = sourceFrom(snapshot);
    const previous = state.packages[pkg.ordinal - 1];
    const stage = pkgStage(state, pkg);
    if (pkg.versions?.workflow === "manual-two-step-v1") {
      const manifest = manualFileManifest(source, pkg);
      const instruction = stage === "gemini_split" ? manifest.gemini_instruction.content : stage === "glm_review" ? manifest.glm_instruction.content : null;
      return { ...structuredClone(pkg), stage, files: Object.fromEntries(Object.entries(manifest).map(([key, file]) => [key, { filename: file.filename, fingerprint: file.fingerprint, bytes: file.bytes }])), instruction, prompt: null, glm_packet: null, output_kind: ["gemini_split", "glm_review"].includes(stage) ? stage : null };
    }
    let prompt = null;
    if (stage === "gemini_split") prompt = geminiSplitPrompt(source, pkg.block);
    if (stage === "gemini_seam") prompt = geminiSeamPrompt(source, previous.block, pkg.block, previous.candidate, pkg.candidate);
    let glm_packet = null;
    if (stage === "glm_review") prompt = glmReviewPrompt(source, pkg.block, pkg.candidate);
    if (stage === "glm_seam") prompt = glmSeamPrompt(source, previous.block, pkg.block, previous.candidate, pkg.candidate, pkg.gemini_seam);
    return { ...structuredClone(pkg), stage, prompt, glm_packet, output_kind: ["gemini_split", "gemini_seam", "glm_review", "glm_seam"].includes(stage) ? stage : null };
  }
  async submit(packageId, kind, raw) {
    await this.assertRules();
    if (typeof raw !== "string" || !raw.trim()) fail("model output is empty");
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    if (kind !== pkgStage(state, pkg)) fail(`package is waiting for ${pkgStage(state, pkg)}`);
    const snapshot = await this.snapshot();
    if (!snapshot) fail("source snapshot missing");
    const now = new Date().toISOString();
    const twoStep = pkg.versions?.workflow === "manual-two-step-v1";
    try {
      const prepared = modelJson(raw, kind);
      let parsed;
      try { parsed = JSON.parse(prepared.json); } catch { parsed = null; }
      let contractWarnings = [];
      if (kind === "gemini_split" && twoStep) {
        const validated = validateManualGemini(parsed, pkg);
        pkg.candidate = { ...createCandidateRevision(pkg.block, { segments: validated.segments }, { schema_version: pkg.versions.schema, prompt_version: pkg.versions.gemini_split_prompt, model_version: pkg.versions.gemini_model }), boundary: validated.boundary };
        pkg.accepted_json ??= {};
        pkg.accepted_json.gemini_split = prepared.json;
      } else if (kind === "gemini_split") pkg.candidate = createCandidateRevision(pkg.block, prepared.json, { schema_version: pkg.versions.schema, prompt_version: pkg.versions.gemini_split_prompt, model_version: pkg.versions.gemini_model });
      if (kind === "gemini_seam") pkg.gemini_seam = parseGeminiSeamCandidate(prepared.json);
      if (kind === "glm_review" && twoStep) {
        const validated = validateManualGlm(parsed, pkg, pkg.candidate);
        contractWarnings = validated.warnings;
        const boundaryReview = hasInternalBoundaryIssue(validated.navigation) ? "FLAGGED" : "PASS";
        const labels = validated.navigation.map((item) => ({ start_id: item.start_id, end_id: item.end_id, label: navigationLabel(item) }));
        pkg.review = { ...createGlmReview(pkg.candidate, { boundary_review: boundaryReview, labels }, { schema_version: pkg.versions.schema, prompt_version: pkg.versions.glm_review_prompt, model_version: pkg.versions.glm_model }), navigation_slices: validated.navigation, navigation_fingerprint: validated.fingerprint };
        pkg.accepted_json ??= {};
        pkg.accepted_json.glm_review = prepared.json;
      } else if (kind === "glm_review") pkg.review = createGlmReview(pkg.candidate, prepared.json, { schema_version: pkg.versions.schema, prompt_version: pkg.versions.glm_review_prompt, model_version: pkg.versions.glm_model });
      if (kind === "glm_seam") pkg.seam = createSeamArtifact(previous.block, pkg.block, previous.candidate, pkg.candidate, pkg.gemini_seam, prepared.json, { schema_version: pkg.versions.schema, gemini_prompt_version: pkg.versions.gemini_seam_prompt, gemini_model_version: pkg.versions.gemini_model, glm_prompt_version: pkg.versions.glm_seam_prompt, glm_model_version: pkg.versions.glm_model });
      pkg.accepted_projection ??= {};
      pkg.accepted_projection[kind] = { kind: twoStep ? "manual-two-step-json" : prepared.projection, warnings: [...prepared.warnings, ...contractWarnings], json_fingerprint: integrityHash(prepared.json) };
    } catch (error) {
      pkg.attempts.push({ kind, raw, valid: false, error: error.message, at: now });
      pkg.updated_at = now;
      await save(this.stateFile, state);
      throw error;
    }
    pkg.raw_outputs[kind] = raw;
    pkg.attempts.push({ kind, raw, valid: true, projection: pkg.accepted_projection[kind].kind, warnings: pkg.accepted_projection[kind].warnings, at: now });
    const completionCandidates = [pkg];
    if (kind === "glm_review" && twoStep) completionCandidates.push(...reconcileManualSeams(state, pkg.ordinal));
    for (const candidate of [...new Map(completionCandidates.map((item) => [item.package_id, item])).values()].sort((a, b) => a.ordinal - b.ordinal)) await this.finishIfReady(state, candidate, now);
    if (snapshot.packing_mode !== "legacy_auto_message" && !snapshot.regression_core) {
      this.fillManualSlots(state, snapshot);
      this.refreshManualState(state, snapshot);
    }
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async retryLastFailed(packageId) {
    const state = await this.state();
    const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    const last = pkg.attempts.at(-1);
    if (!last || last.valid || last.kind !== pkgStage(state, pkg)) fail("no current failed model answer to revalidate");
    return this.submit(packageId, last.kind, last.raw);
  }
  async file(packageId, key) {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    if (pkg.versions?.workflow !== "manual-two-step-v1") fail("package does not use the two-step file workflow");
    if (pkgStage(state, pkg) === "awaiting_canary_release") fail("package is waiting for explicit canary release");
    const snapshot = await this.snapshot();
    if (!snapshot) fail("source snapshot missing");
    const file = manualFileManifest(sourceFrom(snapshot), pkg)[key];
    if (!file) fail("requested model file is not available at this stage");
    return file;
  }
  async restartPackage(packageId, reason = "workflow superseded", { allowLaterWork = false } = {}) {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    if (!allowLaterWork && state.packages.slice(pkg.ordinal + 1).some((item) => item.attempts.length || Object.keys(item.raw_outputs).length)) fail("later package model work must be resolved before restarting this package");
    pkg.superseded_runs ??= [];
    pkg.superseded_runs.push({ reason: text(reason, "restart reason"), superseded_at: new Date().toISOString(), versions: structuredClone(pkg.versions), raw_outputs: structuredClone(pkg.raw_outputs), accepted_json: structuredClone(pkg.accepted_json ?? {}), attempts: structuredClone(pkg.attempts), candidate: structuredClone(pkg.candidate), review: structuredClone(pkg.review), gemini_seam: structuredClone(pkg.gemini_seam), seam: structuredClone(pkg.seam), manual_semantic_final: structuredClone(pkg.manual_semantic_final ?? null), manual_semantic_seam_final: structuredClone(pkg.manual_semantic_seam_final ?? null), glm_review_parts: structuredClone(pkg.glm_review_parts ?? []), accepted_projection: structuredClone(pkg.accepted_projection ?? {}), resolutions: structuredClone(pkg.resolutions) });
    pkg.versions = structuredClone(this.versions);
    pkg.status = "in-progress"; pkg.raw_outputs = {}; pkg.accepted_json = {}; pkg.attempts = [];
    pkg.candidate = null; pkg.review = null; pkg.gemini_seam = null; pkg.seam = null; pkg.glm_review_parts = [];
    pkg.accepted_projection = {}; pkg.resolutions = { boundary: null, seam: null }; pkg.completed_at = null; delete pkg.provisional_record;
    delete pkg.manual_semantic_final; delete pkg.manual_semantic_seam_final;
    delete pkg.left_seam_deferral;
    pkg.updated_at = new Date().toISOString();
    await save(this.stateFile, state);
    return this.package(packageId);
  }
  async applyManualSemanticFinal(packageId, input) {
    await this.assertRules();
    const state = await this.state(), snapshot = await this.snapshot();
    const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg || !snapshot) fail("manual semantic final package or snapshot is unavailable");
    this.assertPackageRules(pkg);
    if (state.classification !== "provisional-only" || pkg.versions?.workflow !== "manual-two-step-v1" || !pkg.candidate || pkg.review) fail("manual semantic final requires an unreviewed provisional candidate");
    if (pkg.manual_semantic_final) fail("manual semantic final already exists");
    const identity = { source_object_id: pkg.source_object_id, package_id: pkg.package_id, block_id: pkg.block.block_id, input_fingerprint: pkg.input_fingerprint, source_fingerprint: pkg.source_fingerprint, candidate_revision_id: pkg.candidate.revision_id };
    pkg.manual_semantic_final = createManualSemanticFinal(pkg.candidate, identity, input, { allowlist: this.manualFinalAllowlist.packages, completeExchangeBoundaryAfterIds: completeExchangeBoundaryAfterIds(snapshot) });
    pkg.status = "in-progress"; pkg.completed_at = null; delete pkg.provisional_record;
    await this.finishIfReady(state, pkg, new Date().toISOString());
    this.refreshManualState(state, snapshot);
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async applyManualSemanticSeamFinal(rightPackageId, input) {
    await this.assertRules();
    const state = await this.state(), snapshot = await this.snapshot();
    const rightPkg = state.packages.find((item) => item.package_id === rightPackageId), leftPkg = rightPkg && state.packages[rightPkg.ordinal - 1];
    if (!leftPkg?.candidate || !rightPkg?.candidate || !snapshot) fail("manual semantic seam final requires adjacent candidates");
    this.assertPackageRules(rightPkg);
    if (rightPkg.manual_semantic_seam_final) fail("manual semantic seam final already exists");
    const identity = { source_object_id: rightPkg.source_object_id, left_package_id: leftPkg.package_id, right_package_id: rightPkg.package_id, left_block_id: leftPkg.block.block_id, right_block_id: rightPkg.block.block_id, left_candidate_revision_id: leftPkg.candidate.revision_id, right_candidate_revision_id: rightPkg.candidate.revision_id, left_end_id: leftPkg.block.core.end_id, right_start_id: rightPkg.block.core.start_id };
    rightPkg.manual_semantic_seam_final = createManualSemanticSeamFinal(leftPkg.candidate, rightPkg.candidate, identity, input, { allowlist: this.manualFinalAllowlist.seams });
    if (rightPkg.left_seam_deferral?.status === "OPEN") {
      rightPkg.left_seam_deferral.status = "RESOLVED";
      rightPkg.left_seam_deferral.resolved_at = new Date().toISOString();
      rightPkg.left_seam_deferral.resolution = "manual_semantic_seam_final";
      rightPkg.left_seam_deferral.manual_semantic_seam_final_artifact_id = rightPkg.manual_semantic_seam_final.artifact_id;
    }
    rightPkg.status = "in-progress"; rightPkg.completed_at = null; delete rightPkg.provisional_record;
    await this.finishIfReady(state, rightPkg, new Date().toISOString());
    this.refreshManualState(state, snapshot);
    await save(this.stateFile, state);
    return await this.package(rightPackageId);
  }
  async resolve(packageId, input) {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    const stage = pkgStage(state, pkg);
    if (stage === "needs_sol_boundary_resolution") pkg.resolutions.boundary = createBoundaryResolution(pkg.candidate, pkg.review, input);
    else if (stage === "needs_sol_seam_resolution") pkg.resolutions.seam = createSeamResolution(pkg.seam, input);
    else fail("package is not waiting for a human resolution");
    await this.finishIfReady(state, pkg, new Date().toISOString());
    const snapshot = await this.snapshot();
    if (snapshot?.closed_copy && snapshot.packing_mode !== "legacy_auto_message" && !snapshot.regression_core) {
      this.fillManualSlots(state, snapshot);
      this.refreshManualState(state, snapshot);
    }
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async deferManualLeftSeam(packageId, input) {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    const previous = state.packages[pkg.ordinal - 1];
    if (state.classification !== "provisional-only" || pkg.versions?.workflow !== "manual-two-step-v1") fail("left seam deferral is limited to the provisional manual workflow");
    if (!pkg.candidate || !pkg.review) fail("left seam deferral requires current candidate and review");
    if (pkg.review.boundary_review === "FLAGGED" && !pkg.resolutions.boundary) fail("left seam deferral requires the boundary resolution first");
    if (pkg.seam || pkg.resolutions?.seam) fail("left seam deferral conflicts with existing seam evidence");
    if (!previous?.candidate || previous.review) fail("left seam deferral requires a predecessor candidate without review");
    if (input?.predecessor_package_id !== previous.package_id || input?.predecessor_candidate_revision_id !== previous.candidate.revision_id) fail("left seam deferral predecessor identity mismatch");
    if (input?.candidate_revision_id !== pkg.candidate.revision_id || input?.review_id !== pkg.review.review_id) fail("left seam deferral current identity mismatch");
    if (input?.reason_code !== "predecessor_execution_failed") fail("left seam deferral reason is not approved");
    const predecessorReason = text(input?.predecessor_reason_code, "predecessor reason code");
    const approvedReason = text(input?.reason, "approved deferral reason");
    const expected = { kind: "deferred_left_seam", predecessor_package_id: previous.package_id, predecessor_reason_code: predecessorReason,
      predecessor_candidate_revision_id: previous.candidate.revision_id, package_id: pkg.package_id, candidate_revision_id: pkg.candidate.revision_id,
      review_id: pkg.review.review_id, reason_code: input.reason_code, reason: approvedReason, status: "OPEN" };
    if (pkg.left_seam_deferral) {
      const { created_at: _createdAt, ...stored } = pkg.left_seam_deferral;
      if (JSON.stringify(stored) !== JSON.stringify(expected)) fail("left seam deferral already exists with different evidence");
    } else pkg.left_seam_deferral = { ...expected, created_at: new Date().toISOString() };
    pkg.updated_at = new Date().toISOString();
    delete pkg.provisional_record; pkg.completed_at = null; pkg.status = "in-progress";
    const snapshot = await this.snapshot();
    if (snapshot?.packing_mode !== "legacy_auto_message") this.refreshManualState(state, snapshot);
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async supersedeBoundaryResolution(packageId, input) {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    if (state.classification !== "provisional-only" || pkg.versions?.workflow !== "manual-two-step-v1") fail("boundary supersession is limited to the provisional workflow");
    if (pkg.status !== "provisional-complete") fail("boundary supersession requires a provisional-complete package");
    if (pkg.provisional_record?.classification !== "provisional-only") fail("boundary supersession is limited to the provisional workflow");
    const previous = pkg.resolutions?.boundary;
    if (pkg.review?.candidate_revision_id !== pkg.candidate?.revision_id || !["PASS", "FLAGGED"].includes(pkg.review?.boundary_review)) fail("boundary audit requires the same candidate review");
    if (input?.decision !== "REPLACE_SEGMENTS") fail("boundary supersession requires REPLACE_SEGMENTS");
    const created = createBoundaryResolution(pkg.candidate, pkg.review, input);
    const now = new Date().toISOString();
    const replacement = previous ? { ...created, supersedes_resolution_id: previous.resolution_id } : created;
    if (previous) {
      pkg.superseded_resolutions ??= [];
      pkg.superseded_resolutions.push({ ...structuredClone(previous), superseded_by_resolution_id: replacement.resolution_id, superseded_at: now, supersession_reason: text(input.reason, "supersession reason") });
    }
    pkg.resolutions.boundary = replacement;
    pkg.updated_at = now; pkg.completed_at = now;
    pkg.provisional_record = provisionalRecord(pkg, now);
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async rederiveManualSeam(packageId, reason = "derived seam semantics upgraded") {
    await this.assertRules();
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    this.assertPackageRules(pkg);
    if (state.classification !== "provisional-only" || pkg.versions?.workflow !== "manual-two-step-v1") fail("seam rederivation is limited to the provisional workflow");
    const previous = state.packages[pkg.ordinal - 1];
    if (!previous?.candidate || !previous.review || !pkg.candidate || !pkg.review || !pkg.seam) fail("seam rederivation requires complete original two-step evidence");
    if (pkg.resolutions?.seam) fail("resolved seam cannot be mechanically rederived");
    const evidence = deriveSeamEvidence(previous.candidate, pkg.candidate, previous.review, pkg.review, {
      left_has_cross_seam_right_halo: previous.block.right_halo.message_ids.includes(pkg.block.core.start_id),
      right_has_cross_seam_left_halo: pkg.block.left_halo.message_ids.includes(previous.block.core.end_id),
    });
    const replacement = createSeamArtifact(previous.block, pkg.block, previous.candidate, pkg.candidate, evidence.gemini, evidence.glm, {
      schema_version: this.versions.schema,
      gemini_prompt_version: this.versions.gemini_seam_prompt,
      gemini_model_version: this.versions.gemini_model,
      glm_prompt_version: this.versions.glm_seam_prompt,
      glm_model_version: this.versions.glm_model,
    });
    const now = new Date().toISOString();
    if (replacement.seam_id !== pkg.seam.seam_id) {
      pkg.superseded_seams ??= [];
      pkg.superseded_seams.push({ ...structuredClone(pkg.seam), superseded_by_seam_id: replacement.seam_id, superseded_at: now, supersession_reason: text(reason, "seam supersession reason") });
    }
    pkg.gemini_seam = evidence.gemini;
    pkg.seam = replacement;
    pkg.status = "in-progress"; pkg.completed_at = null; delete pkg.provisional_record;
    await this.finishIfReady(state, pkg, now);
    const snapshot = await this.snapshot();
    if (snapshot?.closed_copy && snapshot.packing_mode !== "legacy_auto_message" && !snapshot.regression_core) this.refreshManualState(state, snapshot);
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async finishIfReady(state, pkg, now) {
    pkg.updated_at = now;
    if (pkgStage(state, pkg) !== "provisional-complete") return;
    pkg.status = "provisional-complete";
    pkg.completed_at = now;
    pkg.provisional_record = provisionalRecord(pkg, now);
    const snapshot = await this.snapshot();
    if (snapshot?.packing_mode !== "legacy_auto_message") this.refreshManualState(state, snapshot);
    else if (snapshot) this.release(state, snapshot);
  }
}
