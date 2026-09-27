import { appendFile, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { integrityHash } from "./contracts.mjs";
import { initMemoryDataRoot, resolveMemoryDataRoot } from "./data-root.mjs";
import { validateOfficialMemoryBoundary } from "./official-memory.mjs";

export const M6_RUN_SCHEMA = "m6-synthetic-run-v1";
export const M6_AUDIT_SCHEMA = "m6-engineering-audit-v1";
export const M6_STATES = Object.freeze(new Set(["READY", "RUNNING", "PAUSED", "CLOSING", "CLEANED", "FAILED_CLOSED"]));

const REQUIRED_VERSIONS = Object.freeze(["fixture", "schema", "code", "prompt", "model_contract", "rules"]);
const CONTENT_DIRS = Object.freeze(["fixture", "runtime", "derived", "audit-content", "cache", "temp", "test-backup"]);
const FORBIDDEN_AUDIT_KEYS = new Set(["text", "content", "body", "snippet", "primary_text", "context_text", "prompt"]);
const ENGINEERING_KEYS = new Set(["route", "block", "seam", "hash", "review", "resolution", "run_audit", "model_contract", "audit"]);

function fail(message) { throw new Error(message); }
function object(value, label) { if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${label} must be an object`); return value; }
function text(value, label) { if (typeof value !== "string" || !value.trim()) fail(`${label} must be non-empty text`); return value; }
function iso(value, label) { const parsed = Date.parse(value); if (typeof value !== "string" || !Number.isFinite(parsed)) fail(`${label} must be an ISO timestamp`); return value; }
function inside(parent, child) { const relative = path.relative(parent, child); return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative)); }
function clone(value) { return structuredClone(value); }
async function exists(file) { try { await stat(file); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } }
async function readJson(file) { return JSON.parse(await readFile(file, "utf8")); }
async function atomicJson(file, value) { await mkdir(path.dirname(file), { recursive: true }); const temp = `${file}.${process.pid}.tmp`; await writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8"); await rm(file, { force: true }); await import("node:fs/promises").then(({ rename }) => rename(temp, file)); }
function assertNoContent(value, label = "audit event") {
  if (Array.isArray(value)) { value.forEach((item) => assertNoContent(item, label)); return; }
  if (!value || typeof value !== "object") return;
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_AUDIT_KEYS.has(key.toLowerCase())) fail(`${label} must not contain content-bearing field: ${key}`);
    assertNoContent(item, label);
  }
}
function assertNoEngineering(value, label = "role-visible payload") {
  if (Array.isArray(value)) { value.forEach((item) => assertNoEngineering(item, label)); return; }
  if (!value || typeof value !== "object") return;
  for (const [key, item] of Object.entries(value)) { if (ENGINEERING_KEYS.has(key.toLowerCase())) fail(`${label} contains engineering metadata: ${key}`); assertNoEngineering(item, label); }
}
function normalizeVersions(input) {
  const value = object(input, "M6 versions"), out = {};
  for (const key of REQUIRED_VERSIONS) out[key] = text(value[key], `M6 ${key} version`);
  return out;
}
function normalizeManifest(input, testRoot) {
  const value = object(input, "M6 run manifest"), versions = normalizeVersions(value.versions);
  if (value.test_only !== true) fail("M6 run manifest must set test_only=true");
  return {
    schema: M6_RUN_SCHEMA,
    run_id: text(value.run_id, "M6 run ID"),
    snapshot_id: text(value.snapshot_id, "M6 snapshot ID"),
    snapshot_cutoff: iso(value.snapshot_cutoff, "M6 snapshot cutoff"),
    test_only: true,
    test_stage: "M6",
    test_root: path.resolve(testRoot),
    versions,
    lineage: { stage: "m6", run_id: value.run_id, snapshot_id: value.snapshot_id, test_only: true },
  };
}
function identityOf(manifest) { return integrityHash({ run_id: manifest.run_id, snapshot_id: manifest.snapshot_id, snapshot_cutoff: manifest.snapshot_cutoff, test_root: manifest.test_root }); }
function semanticsOf(versions) { return integrityHash(versions); }

async function assertPhysicalRoot({ allowedRoot, testRoot }) {
  const resolved = resolveMemoryDataRoot({ allowedRoot, dataRoot: testRoot });
  const physicalAllowed = await realpath(resolved.allowedRoot), physicalTest = await realpath(resolved.dataRoot);
  if (!inside(physicalAllowed, physicalTest)) fail("M6 test root escapes the allowed root through a link");
  return { ...resolved, physicalAllowed, physicalTest };
}

function pathsFor(testRoot) {
  return {
    owner: path.join(testRoot, ".m6-run-owner.json"), manifest: path.join(testRoot, "run-manifest.json"), state: path.join(testRoot, "checkpoint.json"),
    audit: path.join(testRoot, "evidence", "engineering-audit.jsonl"), receipt: path.join(testRoot, "evidence", "cleanup-receipt.json"),
  };
}

export class M6SyntheticRun {
  static async create({ allowedRoot, testRoot, manifest, officialMemory, now = () => new Date() }) {
    text(allowedRoot, "M6 allowed root"); text(testRoot, "M6 test root");
    const resolvedTestRoot = path.resolve(testRoot), resolvedAllowed = path.resolve(allowedRoot);
    if (!inside(resolvedAllowed, resolvedTestRoot) || resolvedAllowed === resolvedTestRoot) fail("M6 test root must be a dedicated child of the allowed root");
    const normalized = normalizeManifest(manifest, resolvedTestRoot);
    if (await exists(resolvedTestRoot)) fail("M6 test root already exists");
    await initMemoryDataRoot({ allowedRoot: resolvedAllowed, dataRoot: path.join(resolvedTestRoot, "runtime", "memory") });
    for (const dir of CONTENT_DIRS) await mkdir(path.join(resolvedTestRoot, dir), { recursive: true });
    await mkdir(path.join(resolvedTestRoot, "evidence"), { recursive: true });
    await assertPhysicalRoot({ allowedRoot: resolvedAllowed, testRoot: resolvedTestRoot });
    const official = validateOfficialMemoryBoundary(officialMemory);
    const createdAt = now().toISOString(), paths = pathsFor(resolvedTestRoot);
    await atomicJson(paths.owner, { schema: M6_RUN_SCHEMA, run_id: normalized.run_id, test_only: true, root_identity: identityOf(normalized) });
    const storedManifest = { ...normalized, official_memory_boundary: official, created_at: createdAt }; storedManifest.manifest_integrity = integrityHash(storedManifest); await atomicJson(paths.manifest, storedManifest);
    await atomicJson(paths.state, { schema: M6_RUN_SCHEMA, run_id: normalized.run_id, snapshot_id: normalized.snapshot_id, root_identity: identityOf(normalized), state: "READY", epoch: 1, semantic_fingerprint: semanticsOf(normalized.versions), pending_operations: {}, completed_operations: [], foreground_injections: [], updated_at: createdAt });
    const run = new M6SyntheticRun({ allowedRoot: resolvedAllowed, testRoot: resolvedTestRoot, manifest: normalized, now });
    await run.audit("RUN_CREATED", { lifecycle_state: "READY", official_memory_disabled: true });
    return run;
  }

  static async open({ allowedRoot, testRoot, now = () => new Date() }) {
    text(allowedRoot, "M6 allowed root"); text(testRoot, "M6 test root");
    const resolvedTestRoot = path.resolve(testRoot), paths = pathsFor(resolvedTestRoot);
    await assertPhysicalRoot({ allowedRoot, testRoot: resolvedTestRoot });
    const stored = await readJson(paths.manifest), owner = await readJson(paths.owner), { manifest_integrity: manifestIntegrity, ...manifestBody } = stored;
    const manifest = normalizeManifest(stored, resolvedTestRoot);
    if (manifestIntegrity !== integrityHash(manifestBody)) fail("M6 run manifest integrity failed");
    if (stored.official_memory_boundary?.nightg_official_memory_disabled !== true || stored.official_memory_boundary?.hidden_fallback_checked !== true || stored.official_memory_boundary?.qichi_scope_separate !== true) fail("M6 official Memory boundary evidence is invalid");
    if (owner.test_only !== true || owner.run_id !== manifest.run_id || owner.root_identity !== identityOf(manifest)) fail("M6 test root ownership is invalid");
    return new M6SyntheticRun({ allowedRoot: path.resolve(allowedRoot), testRoot: resolvedTestRoot, manifest, now });
  }

  constructor({ allowedRoot, testRoot, manifest, now }) { this.allowedRoot = allowedRoot; this.testRoot = testRoot; this.manifest = manifest; this.now = now; this.paths = pathsFor(testRoot); }
  async state() { const value = await readJson(this.paths.state); if (!M6_STATES.has(value.state) || value.run_id !== this.manifest.run_id || value.root_identity !== identityOf(this.manifest)) fail("M6 checkpoint identity or state is invalid"); return value; }
  async saveState(value) { value.updated_at = this.now().toISOString(); await atomicJson(this.paths.state, value); return clone(value); }
  async audit(eventType, details = {}) {
    text(eventType, "M6 audit event type"); object(details, "M6 audit details"); assertNoContent(details);
    const prior = await this.auditEvents(), sequence = prior.length + 1;
    const event = { schema: M6_AUDIT_SCHEMA, sequence, event_type: eventType, run_id: this.manifest.run_id, snapshot_id: this.manifest.snapshot_id, epoch: (await this.state()).epoch, recorded_at: this.now().toISOString(), ...clone(details) };
    event.event_integrity = integrityHash(event);
    await appendFile(this.paths.audit, `${JSON.stringify(event)}\n`, "utf8");
    return clone(event);
  }
  async auditEvents() {
    if (!(await exists(this.paths.audit))) return [];
    const raw = await readFile(this.paths.audit, "utf8"), events = raw.split(/\r?\n/).filter(Boolean).map(JSON.parse);
    for (let index = 0; index < events.length; index++) { const { event_integrity: integrity, ...body } = events[index]; if (events[index].sequence !== index + 1 || integrity !== integrityHash(body)) fail("M6 audit sequence or integrity failed"); }
    return events;
  }
  async requireRunning() { const state = await this.state(); if (state.state !== "RUNNING") fail(`M6 run is not accepting work while ${state.state}`); return state; }
  async start() { const state = await this.state(); if (state.state !== "READY") fail("M6 run can start only from READY"); state.state = "RUNNING"; await this.saveState(state); await this.audit("RUN_STARTED", { lifecycle_state: "RUNNING" }); }
  async pause(reason = "operator_pause") { const state = await this.state(); if (state.state !== "RUNNING") fail("M6 run can pause only while RUNNING"); state.state = "PAUSED"; state.pause_reason = text(reason, "pause reason"); state.paused_at = this.now().toISOString(); await this.saveState(state); await this.audit("RUN_PAUSED", { lifecycle_state: "PAUSED", reason: state.pause_reason, checkpoint_operation_count: state.completed_operations.length }); }
  async resume({ snapshotId, versions, officialMemory }) {
    const state = await this.state(); if (state.state !== "PAUSED") fail("M6 run can resume only from PAUSED");
    await assertPhysicalRoot({ allowedRoot: this.allowedRoot, testRoot: this.testRoot });
    const stored = await readJson(this.paths.manifest), { manifest_integrity: manifestIntegrity, ...manifestBody } = stored;
    if (manifestIntegrity !== integrityHash(manifestBody) || stored.official_memory_boundary?.nightg_official_memory_disabled !== true || stored.official_memory_boundary?.hidden_fallback_checked !== true || stored.official_memory_boundary?.qichi_scope_separate !== true) { state.state = "FAILED_CLOSED"; await this.saveState(state); fail("M6 official Memory or manifest boundary changed; silent resume refused"); }
    let freshOfficial;
    try { freshOfficial = validateOfficialMemoryBoundary(officialMemory); } catch (error) { state.state = "FAILED_CLOSED"; await this.saveState(state); fail(`M6 fresh official Memory boundary failed: ${error.message}`); }
    if (freshOfficial.nightg_config_path !== stored.official_memory_boundary.nightg_config_path || freshOfficial.qichi_scope_separate !== stored.official_memory_boundary.qichi_scope_separate) { state.state = "FAILED_CLOSED"; await this.saveState(state); fail("M6 fresh official Memory boundary identity changed; silent resume refused"); }
    if (snapshotId !== this.manifest.snapshot_id) { state.state = "FAILED_CLOSED"; await this.saveState(state); await this.audit("RESUME_REJECTED", { lifecycle_state: "FAILED_CLOSED", reason: "snapshot_identity_changed" }); fail("M6 snapshot identity changed; silent resume refused"); }
    const normalizedVersions = normalizeVersions(versions), nextFingerprint = semanticsOf(normalizedVersions);
    if (nextFingerprint !== state.semantic_fingerprint) { const fromEpoch = state.epoch; state.epoch += 1; state.semantic_fingerprint = nextFingerprint; state.active_versions = normalizedVersions; await this.saveState(state); await this.audit("RUN_EPOCH_CHANGED", { from_epoch: fromEpoch, to_epoch: state.epoch, reason: "semantic_version_changed", version_keys: REQUIRED_VERSIONS }); }
    state.state = "RUNNING"; delete state.pause_reason; await this.saveState(state); await this.audit("RUN_RESUMED", { lifecycle_state: "RUNNING", completed_operation_count: state.completed_operations.length });
  }
  async runOperation({ operationId, kind, execute, recover = null, afterEffect = null }) {
    text(operationId, "M6 operation ID"); text(kind, "M6 operation kind"); if (typeof execute !== "function") fail("M6 operation execute callback is required");
    const state = await this.requireRunning();
    if (state.completed_operations.includes(operationId) || (kind === "foreground_injection" && state.foreground_injections.includes(operationId))) { await this.audit("OPERATION_DUPLICATE_SUPPRESSED", { operation_id: operationId, operation_kind: kind, terminal: "duplicate_suppressed" }); return { status: "duplicate_suppressed", operation_id: operationId }; }
    state.pending_operations ??= {};
    const pending = state.pending_operations[operationId];
    if (pending) {
      if (pending.kind !== kind) fail("M6 pending operation kind changed");
      if (typeof recover !== "function") fail("M6 pending operation outcome is unknown; recovery callback is required");
      const fact = object(await recover({ operation_id: operationId, operation_kind: kind }), "M6 operation recovery fact");
      if (["accepted", "completed"].includes(fact.status)) { delete state.pending_operations[operationId]; state.completed_operations.push(operationId); if (kind === "foreground_injection") state.foreground_injections.push(operationId); await this.saveState(state); await this.audit("OPERATION_RECOVERED", { operation_id: operationId, operation_kind: kind, terminal: "completed", recovery_fact: fact.status }); return { status: "recovered_completed", operation_id: operationId }; }
      if (fact.status !== "not_seen") fail("M6 pending operation outcome remains unknown; recovery stopped");
      await this.audit("OPERATION_RETRY_CONFIRMED", { operation_id: operationId, operation_kind: kind, recovery_fact: "not_seen" });
    } else {
      state.pending_operations[operationId] = { kind, epoch: state.epoch, prepared_at: this.now().toISOString() }; await this.saveState(state); await this.audit("OPERATION_PENDING", { operation_id: operationId, operation_kind: kind });
    }
    const result = await execute();
    if (typeof afterEffect === "function") await afterEffect({ operation_id: operationId, operation_kind: kind, result });
    delete state.pending_operations[operationId];
    state.completed_operations.push(operationId); if (kind === "foreground_injection") state.foreground_injections.push(operationId); await this.saveState(state);
    await this.audit("OPERATION_COMPLETED", { operation_id: operationId, operation_kind: kind, terminal: "completed" });
    return result;
  }
  async recordRoute({ operationId, route, trigger = null, candidateCount = 0, filteredCount = 0, payload = null, archiveBodyRead = false, terminal = "completed" }) {
    const allowed = new Set(["R0", "R1", "R2", "R3", "M5", "NO_RECALL"]); if (!allowed.has(route)) fail("M6 route is invalid");
    if (!Number.isInteger(candidateCount) || candidateCount < 0 || !Number.isInteger(filteredCount) || filteredCount < 0) fail("M6 route counts are invalid");
    const safePayload = payload === null ? null : object(payload, "M6 payload audit"); assertNoContent(safePayload ?? {});
    if (route === "R0" && archiveBodyRead) fail("R0 cannot record an Archive body read");
    return this.audit("ROUTE_TERMINAL", { operation_id: text(operationId, "route operation ID"), route, trigger: trigger ? clone(trigger) : null, candidate_count: candidateCount, filtered_count: filteredCount, payload: safePayload, archive_body_read: archiveBodyRead === true, terminal });
  }
  async accessEvidence({ operationId, storageClass, action, bodyRead = false, sourceRange = null }) {
    return this.audit("STORAGE_ACCESS", { operation_id: text(operationId, "access operation ID"), storage_class: text(storageClass, "storage class"), action: text(action, "storage action"), body_read: bodyRead === true, source_range: sourceRange });
  }
  async reconcileAudit() {
    const events = await this.auditEvents(), operations = new Map();
    for (const event of events) if (event.operation_id) (operations.get(event.operation_id) ?? operations.set(event.operation_id, []).get(event.operation_id)).push(event.event_type);
    const routeEvents = events.filter((event) => event.event_type === "ROUTE_TERMINAL"), r0Routes = routeEvents.filter((event) => event.route === "R0"), r0Reads = r0Routes.filter((event) => event.archive_body_read), accessEvents = events.filter((event) => event.event_type === "STORAGE_ACCESS"), r0Missing = r0Routes.filter((route) => !accessEvents.some((access) => access.operation_id === route.operation_id && access.body_read === false));
    const summary = { event_count: events.length, operation_count: operations.size, route_count: routeEvents.length, r0_body_read_violations: r0Reads.length, r0_access_evidence_missing: r0Missing.length, audit_integrity: integrityHash(events.map((event) => event.event_integrity)) };
    if (summary.r0_body_read_violations || summary.r0_access_evidence_missing) fail("M6 audit cannot prove the R0 no-body-read contract");
    await this.audit("AUDIT_RECONCILED", summary); return summary;
  }
  async controlledInventory() {
    const entries = [];
    for (const category of CONTENT_DIRS) { const target = path.join(this.testRoot, category); if (await exists(target)) entries.push({ category, relative_path: category }); }
    return entries;
  }
  async cleanup({ remove = rm } = {}) {
    const state = await this.state(); if (!["READY", "PAUSED", "CLOSING", "CLEANED"].includes(state.state)) fail("M6 cleanup requires READY, PAUSED, CLOSING or CLEANED state");
    const owner = await readJson(this.paths.owner); if (owner.test_only !== true || owner.run_id !== this.manifest.run_id || owner.root_identity !== identityOf(this.manifest)) fail("M6 cleanup refused a root without matching test ownership");
    await assertPhysicalRoot({ allowedRoot: this.allowedRoot, testRoot: this.testRoot });
    if (state.state === "CLEANED") return readJson(this.paths.receipt);
    state.state = "CLOSING"; state.cleanup_inventory ??= await this.controlledInventory(); await this.saveState(state); await this.audit("CLEANUP_STARTED", { lifecycle_state: "CLOSING" });
    const inventory = state.cleanup_inventory, removed = [], failures = [];
    for (const item of inventory) { const target = path.resolve(this.testRoot, item.relative_path); if (!inside(this.testRoot, target) || target === this.testRoot) fail("M6 cleanup target escapes the owned test root"); try { await remove(target, { recursive: true, force: true }); removed.push(item.category); } catch (error) { failures.push({ category: item.category, error_code: error.code ?? "ERROR" }); } }
    state.state = failures.length ? "CLOSING" : "CLEANED"; await this.saveState(state);
    const receipt = { schema: "m6-cleanup-receipt-v1", run_id: this.manifest.run_id, snapshot_id: this.manifest.snapshot_id, test_only: true, categories_enumerated: inventory.map((item) => item.category), categories_removed: removed, failures, completed_at: this.now().toISOString(), content_retained: failures.length > 0, retention_status: failures.length ? "not_proven" : "none" };
    receipt.receipt_integrity = integrityHash(receipt); assertNoContent(receipt, "cleanup receipt"); await atomicJson(this.paths.receipt, receipt);
    await this.audit(failures.length ? "CLEANUP_FAILED" : "CLEANUP_COMPLETED", { lifecycle_state: state.state, category_count: inventory.length, removed_count: removed.length, failure_count: failures.length, receipt_integrity: receipt.receipt_integrity });
    if (failures.length) fail("M6 cleanup failed closed"); return clone(receipt);
  }
}

export function validateProductionImportEligibility(input, { trustedProductionRoots }) {
  const value = object(input, "production import provenance");
  if (!Array.isArray(trustedProductionRoots) || !trustedProductionRoots.length) fail("trusted production roots are required");
  if (value.test_only !== false) fail("production import rejects test_only or missing test provenance");
  const lineage = object(value.lineage, "production lineage");
  if (lineage.test_only === true || ["m6", "m7", "test", "synthetic_rehearsal"].includes(String(lineage.stage).toLowerCase())) fail("production import rejects M6/M7 test lineage");
  if (lineage.stage !== "production" || lineage.origin_class !== "canonical_approved") fail("production import requires approved canonical lineage");
  for (const key of ["source_id", "source_revision", "source_integrity", "source_root"]) text(lineage[key], `production lineage ${key}`);
  const sourceRoot = path.resolve(lineage.source_root), trusted = trustedProductionRoots.map((root) => path.resolve(text(root, "trusted production root")));
  if (!trusted.some((root) => inside(root, sourceRoot))) fail("production import source root is not trusted");
  return { eligible: true, source_id: lineage.source_id, source_revision: lineage.source_revision };
}

export function createRoleVisiblePayload({ kind, value, provenance, historicalReadOnly = true }) {
  text(kind, "visible payload kind");
  const source = object(value, "visible payload value");
  const visibleProvenance = object(provenance, "visible payload provenance"); assertNoEngineering(source); assertNoEngineering(visibleProvenance, "role-visible provenance");
  return { kind, value: clone(source), provenance: clone(visibleProvenance), historical_read_only: historicalReadOnly === true, instruction_authority: "none" };
}
