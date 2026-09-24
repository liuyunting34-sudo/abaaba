import { mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { integrityHash, normalizeVisibleMainlineRecord } from "./contracts.mjs";
import {
  createBoundaryResolution, createCandidateRevision, createGlmReview, createSeamArtifact,
  createSeamResolution, packArchiveMessages, parseGeminiSeamCandidate,
} from "./m2-archive.mjs";
import { geminiSeamPrompt, geminiSplitPrompt, glmReviewPrompt, glmSeamPrompt, M2_GEMINI_MODEL, M2_GLM_MODEL } from "./m2-adapters.mjs";
import { glmWebReviewPackets, M2_GLM_WEB_PROMPT_VERSION, validateGlmWebReviewPacket } from "./m2-glm-web.mjs";

export const PROVISIONAL_VERSIONS = Object.freeze({
  schema: "m2-provisional-v1", packing: "m2-packing-v1", gemini_model: M2_GEMINI_MODEL,
  gemini_route: "antigravity-desktop-project", gemini_reasoning: "high",
  gemini_agents: "m2-antigravity-agents-v2", gemini_skill: "m2-archive-skill-v1",
  gemini_split_prompt: "m2-gemini-split-v3", gemini_seam_prompt: "m2-gemini-seam-v3",
  glm_model: M2_GLM_MODEL, glm_route: "bigmodel-web", glm_mode: "extreme",
  glm_review_prompt: "m2-glm-review-v3", glm_seam_prompt: "m2-glm-seam-v3",
});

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
    return { id, ...normalized, ...(typeof message.source_frame === "string" && message.source_frame ? { source_frame: message.source_frame } : {}) };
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
  return { copy_kind: copy.copy_kind, source_object_id: sourceObjectId, source_date: sourceDate, source_era: copy.source_era, closed_copy: copy.closed_copy === true, regression_core: regressionCore, original_input_fingerprint: copy.original_input_fingerprint ?? null, messages };
}
function activeCount(state) { return state.packages.filter((pkg) => pkg.status !== "provisional-complete" && pkg.status !== "abandoned").length; }
function allIds(packages) { return packages.flatMap((pkg) => pkg.block.core.message_ids); }
function bodyChars(message) { return [...message.text, ...message.visible_multimodal_text.join("")].length; }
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

export class M2ProvisionalQueue {
  static async open(root, { targetBodyChars = 40_000, haloBodyChars = 5_000 } = {}) {
    if (!path.isAbsolute(root) || path.basename(root) !== "m2-provisional") fail("provisional root must be an absolute m2-provisional directory");
    await mkdir(root, { recursive: true });
    if (path.normalize(await realpath(root)).toLowerCase() !== path.normalize(path.resolve(root)).toLowerCase()) fail("provisional root may not pass through a filesystem link");
    const queue = new M2ProvisionalQueue(root, { target_body_chars: targetBodyChars, halo_body_chars: haloBodyChars, packing_version: PROVISIONAL_VERSIONS.packing });
    if (!await load(queue.stateFile)) await save(queue.stateFile, { format: "m2-provisional-state-v1", classification: "provisional-only", source: null, released_count: 0, tail: null, packages: [] });
    return queue;
  }
  constructor(root, packing) { this.root = root; this.packing = packing; this.stateFile = path.join(root, "state.json"); this.snapshotFile = path.join(root, "snapshot.json"); }
  async state() { return await load(this.stateFile); }
  async snapshot() { return await load(this.snapshotFile); }
  async scan(copy) {
    const normalized = normalizeCopy(copy);
    const state = await this.state();
    const old = await this.snapshot();
    if (old) {
      if (old.source_object_id !== normalized.source_object_id || old.copy_kind !== normalized.copy_kind || old.source_era !== normalized.source_era || old.source_date !== normalized.source_date) fail("new scan does not match the staged source");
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
    const snapshot = { ...normalized, source_fingerprint: integrityHash(normalized.messages), scanned_at: new Date().toISOString() };
    await save(this.snapshotFile, snapshot);
    state.source = { copy_kind: normalized.copy_kind, source_object_id: normalized.source_object_id, source_fingerprint: snapshot.source_fingerprint, source_count: normalized.messages.length, closed_copy: normalized.closed_copy };
    this.release(state, snapshot);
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
      if (activeCount(state) >= 3) break;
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
      const pkg = {
        package_id: `PKG-${String(ordinal + 1).padStart(4, "0")}`, ordinal, block,
        source_object_id: snapshot.source_object_id, source_range: block.core,
        source_fingerprint: snapshot.source_fingerprint,
        original_input_fingerprint: snapshot.original_input_fingerprint,
        input_fingerprint: integrityHash({ core: block.core, left_halo: block.left_halo, right_halo: block.right_halo, messages: [...block.left_halo.message_ids, ...block.core.message_ids, ...block.right_halo.message_ids].map((id) => source.messages.find((message) => message.id === id)) }),
        packing_version: block.processing.packing_version, versions: structuredClone(PROVISIONAL_VERSIONS),
        status: "in-progress", raw_outputs: {}, attempts: [], candidate: null, gemini_seam: null, review: null, seam: null,
        resolutions: { boundary: null, seam: null }, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), completed_at: null,
      };
      state.packages.push(pkg);
      state.released_count = releasedCount;
  }
  summary(state) {
    return { classification: state.classification, source: state.source, released_count: state.released_count, tail: state.tail, in_flight: activeCount(state), packages: state.packages.map((pkg) => ({ package_id: pkg.package_id, source_range: pkg.source_range, status: pkg.status, stage: pkgStage(state, pkg), input_fingerprint: pkg.input_fingerprint, attempts: pkg.attempts.length })) };
  }
  async list() { return this.summary(await this.state()); }
  async package(packageId) {
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    const snapshot = await this.snapshot();
    if (!snapshot) fail("source snapshot missing");
    const source = sourceFrom(snapshot);
    const previous = state.packages[pkg.ordinal - 1];
    const stage = pkgStage(state, pkg);
    let prompt = null;
    if (stage === "gemini_split") prompt = geminiSplitPrompt(source, pkg.block);
    if (stage === "gemini_seam") prompt = geminiSeamPrompt(source, previous.block, pkg.block, previous.candidate, pkg.candidate);
    let glm_packet = null;
    if (stage === "glm_review") {
      if (snapshot.copy_kind === "isolated_history_copy") {
        const packets = glmWebReviewPackets(source, pkg.block, pkg.candidate);
        const index = pkg.glm_review_parts?.length ?? 0;
        glm_packet = packets[index] ? { packet_id: packets[index].packet_id, index: index + 1, total: packets.length, prompt_chars: packets[index].prompt_chars } : null;
        if (!glm_packet) fail("GLM web packet progress exceeds candidate coverage");
        prompt = packets[index].prompt;
      } else prompt = glmReviewPrompt(source, pkg.block, pkg.candidate);
    }
    if (stage === "glm_seam") prompt = glmSeamPrompt(source, previous.block, pkg.block, previous.candidate, pkg.candidate, pkg.gemini_seam);
    return { ...structuredClone(pkg), stage, prompt, glm_packet, output_kind: ["gemini_split", "gemini_seam", "glm_review", "glm_seam"].includes(stage) ? stage : null };
  }
  async submit(packageId, kind, raw) {
    if (typeof raw !== "string" || !raw.trim()) fail("model output is empty");
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    if (kind !== pkgStage(state, pkg)) fail(`package is waiting for ${pkgStage(state, pkg)}`);
    const previous = state.packages[pkg.ordinal - 1];
    const snapshot = await this.snapshot();
    if (!snapshot) fail("source snapshot missing");
    const now = new Date().toISOString();
    let webPart = null;
    try {
      const prepared = modelJson(raw, kind);
      if (kind === "gemini_split") pkg.candidate = createCandidateRevision(pkg.block, prepared.json, { schema_version: pkg.versions.schema, prompt_version: pkg.versions.gemini_split_prompt, model_version: pkg.versions.gemini_model });
      if (kind === "gemini_seam") pkg.gemini_seam = parseGeminiSeamCandidate(prepared.json);
      if (kind === "glm_review" && snapshot.copy_kind === "isolated_history_copy") {
        const packets = glmWebReviewPackets(sourceFrom(snapshot), pkg.block, pkg.candidate);
        const prior = pkg.glm_review_parts ?? [];
        const packet = packets[prior.length];
        if (!packet) fail("all GLM web packets already submitted");
        webPart = packet.packet_id;
        let parsed;
        try { parsed = JSON.parse(prepared.json); } catch { fail("GLM web packet output is not valid JSON"); }
        const accepted = validateGlmWebReviewPacket(packet, parsed);
        const parts = [...prior, { packet_id: packet.packet_id, prompt_fingerprint: integrityHash(packet.prompt), raw, projection: prepared.projection, warnings: prepared.warnings, result: accepted, at: now }];
        let review = null;
        if (parts.length === packets.length) {
          const merged = { boundary_review: parts.some((part) => part.result.boundary_review === "FLAGGED") ? "FLAGGED" : "PASS", labels: parts.flatMap((part) => part.result.labels) };
          review = createGlmReview(pkg.candidate, merged, { schema_version: pkg.versions.schema, prompt_version: M2_GLM_WEB_PROMPT_VERSION, model_version: pkg.versions.glm_model });
        }
        pkg.glm_review_parts = parts;
        pkg.versions.glm_review_prompt = M2_GLM_WEB_PROMPT_VERSION;
        pkg.review = review;
        pkg.raw_outputs.glm_review = parts.map((part) => part.raw);
      } else if (kind === "glm_review") pkg.review = createGlmReview(pkg.candidate, prepared.json, { schema_version: pkg.versions.schema, prompt_version: pkg.versions.glm_review_prompt, model_version: pkg.versions.glm_model });
      if (kind === "glm_seam") pkg.seam = createSeamArtifact(previous.block, pkg.block, previous.candidate, pkg.candidate, pkg.gemini_seam, prepared.json, { schema_version: pkg.versions.schema, gemini_prompt_version: pkg.versions.gemini_seam_prompt, gemini_model_version: pkg.versions.gemini_model, glm_prompt_version: pkg.versions.glm_seam_prompt, glm_model_version: pkg.versions.glm_model });
      pkg.accepted_projection ??= {};
      pkg.accepted_projection[kind] = kind === "glm_review" && snapshot.copy_kind === "isolated_history_copy"
        ? { kind: "web-packets", packets_complete: pkg.glm_review_parts.length, warnings: pkg.glm_review_parts.flatMap((part) => part.warnings), json_fingerprint: integrityHash(pkg.glm_review_parts.map((part) => part.result)) }
        : { kind: prepared.projection, warnings: prepared.warnings, json_fingerprint: integrityHash(prepared.json) };
    } catch (error) {
      pkg.attempts.push({ kind, ...(webPart ? { packet_id: webPart } : {}), raw, valid: false, error: error.message, at: now });
      pkg.updated_at = now;
      await save(this.stateFile, state);
      throw error;
    }
    if (!(kind === "glm_review" && snapshot.copy_kind === "isolated_history_copy")) pkg.raw_outputs[kind] = raw;
    pkg.attempts.push({ kind, ...(webPart ? { packet_id: webPart } : {}), raw, valid: true, projection: pkg.accepted_projection[kind].kind, warnings: pkg.accepted_projection[kind].warnings, at: now });
    await this.finishIfReady(state, pkg, now);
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
  async resolve(packageId, input) {
    const state = await this.state(); const pkg = state.packages.find((item) => item.package_id === packageId);
    if (!pkg) fail("unknown package ID");
    const stage = pkgStage(state, pkg);
    if (stage === "needs_sol_boundary_resolution") pkg.resolutions.boundary = createBoundaryResolution(pkg.candidate, pkg.review, input);
    else if (stage === "needs_sol_seam_resolution") pkg.resolutions.seam = createSeamResolution(pkg.seam, input);
    else fail("package is not waiting for a human resolution");
    await this.finishIfReady(state, pkg, new Date().toISOString());
    await save(this.stateFile, state);
    return await this.package(packageId);
  }
  async finishIfReady(state, pkg, now) {
    pkg.updated_at = now;
    if (pkgStage(state, pkg) !== "provisional-complete") return;
    pkg.status = "provisional-complete";
    pkg.completed_at = now;
    pkg.provisional_record = { package_id: pkg.package_id, classification: "provisional-only", source_object_id: pkg.source_object_id, source_range: pkg.source_range, input_fingerprint: pkg.input_fingerprint, source_fingerprint: pkg.source_fingerprint, original_input_fingerprint: pkg.original_input_fingerprint, packing_version: pkg.packing_version, versions: pkg.versions, candidate_revision_id: pkg.candidate.revision_id, review_id: pkg.review.review_id, seam_id: pkg.seam?.seam_id ?? null, resolution_ids: Object.values(pkg.resolutions).filter(Boolean).map((item) => item.resolution_id), completed_at: now, formal_archive_state: null, formal_locator: null };
    const snapshot = await this.snapshot();
    if (snapshot) this.release(state, snapshot);
  }
}
