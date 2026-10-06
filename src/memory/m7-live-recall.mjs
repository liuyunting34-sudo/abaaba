import { readFile, readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { integrityHash } from "./contracts.mjs";
import { M1MemoryStore } from "./m1-store.mjs";
import { M3Recall } from "./m3-locator.mjs";

const SOURCE_ERAS = new Set(["chat", "codex", "web"]);
const CURSOR_VERSION = "m7-live-archive-cursor-v1";

function fail(message) { throw new Error(message); }
function requiredText(value, label) { return typeof value === "string" && value.trim() ? value.trim() : fail(`${label} is required`); }
function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}
async function directory(value, label) {
  const resolved = path.resolve(requiredText(value, label));
  const info = await stat(resolved).catch((error) => error.code === "ENOENT" ? null : Promise.reject(error));
  if (!info?.isDirectory()) fail(`${label} is missing`);
  return realpath(resolved);
}
async function json(file, label) {
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch (error) { fail(`${label} is unavailable: ${error.code ?? "invalid"}`); }
}
function cursorToken(body) {
  const value = { version: CURSOR_VERSION, ...body };
  return Buffer.from(JSON.stringify({ ...value, checksum: integrityHash(value) }), "utf8").toString("base64url");
}
function readCursor(raw, requestFingerprint) {
  let value;
  try { value = JSON.parse(Buffer.from(requiredText(raw, "Archive cursor"), "base64url").toString("utf8")); }
  catch { fail("Archive cursor is invalid"); }
  const { checksum, ...body } = value ?? {};
  if (body.version !== CURSOR_VERSION || checksum !== integrityHash(body)) fail("Archive cursor integrity failed");
  if (body.request_fingerprint !== requestFingerprint) fail("Archive cursor does not match the current result set");
  if (!Number.isInteger(body.source_index) || body.source_index < 0 || (body.inner_cursor !== null && typeof body.inner_cursor !== "string")) fail("Archive cursor state is invalid");
  return body;
}

export const M7_ARCHIVE_LIVE_RECALL_TOOLS = Object.freeze([
  "search_archive_history",
  "read_archive_history_segment",
]);

export async function openM7ArchiveLiveRecall({ profileDir, memoryRoot = null } = {}) {
  const profile = await directory(profileDir, "run-local profile");
  const profileConfig = await json(path.join(profile, "profile.json"), "run-local profile");
  const project = await directory(profileConfig.project_dir, "run-local project");
  if (!inside(project, profile)) fail("run-local profile escapes the run-local project");
  const memory = await directory(memoryRoot ?? path.join(project, "data", "memory"), "run-local memory store");
  if (!inside(project, memory) || memory === project) fail("run-local memory store escapes the run-local project");

  const locatorDir = await directory(path.join(memory, "derived", "sealed_locator"), "run-local Archive locator directory");
  if (!inside(memory, locatorDir)) fail("run-local Archive locator directory escapes the memory store");
  const names = (await readdir(locatorDir)).filter((name) => /^m3\.index\.[A-Za-z0-9_.:-]+\.json$/u.test(name)).sort();
  if (!names.length) fail("run-local Archive locators are missing");

  const store = new M1MemoryStore({ allowedRoot: project, dataRoot: memory });
  const byEra = new Map(), byLocator = new Map(), identityByEra = new Map();
  for (const name of names) {
    const envelope = await json(path.join(locatorDir, name), "run-local Archive locator");
    const artifactId = requiredText(envelope.artifact_id, "Archive locator artifact ID");
    const aliasVersion = requiredText(envelope.payload?.alias_version, "Archive alias version");
    const recall = new M3Recall({ store, locatorArtifactId: artifactId, aliases: { version: aliasVersion, entries: [] } });
    const loaded = await recall.load();
    const eras = new Set(loaded.payload.navigation.map((entry) => entry.source_era));
    if (eras.size !== 1) fail("Archive locator mixes source eras");
    const era = [...eras][0];
    if (!SOURCE_ERAS.has(era)) fail("Archive locator has an unsupported source era");
    if (byEra.has(era)) fail(`duplicate run-local Archive locator for source era: ${era}`);
    byEra.set(era, recall);
    identityByEra.set(era, {
      artifact_id: artifactId,
      index_fingerprint: loaded.payload.index_fingerprint,
      alias_version: loaded.payload.alias_version,
      alias_config_integrity: loaded.payload.alias_config_integrity,
      sealed_handoff_id: loaded.payload.sealed_handoff_id,
      depends_on: loaded.payload.depends_on,
    });
    for (const entry of loaded.payload.navigation) {
      if (byLocator.has(entry.locator_id)) fail("duplicate run-local Archive locator ID");
      byLocator.set(entry.locator_id, recall);
    }
  }

  return new M7ArchiveLiveRecall({ projectRoot: project, memoryRoot: memory, byEra, byLocator, identityByEra });
}

export class M7ArchiveLiveRecall {
  constructor({ projectRoot, memoryRoot, byEra, byLocator, identityByEra }) {
    this.projectRoot = projectRoot;
    this.memoryRoot = memoryRoot;
    this.byEra = byEra;
    this.byLocator = byLocator;
    this.identityByEra = identityByEra;
  }

  trigger(requestRef) { return { kind: "nightg_history_request", request_ref: requiredText(requestRef, "request ref") }; }

  async search({ request_ref: requestRef, query = "", source_era: sourceEra = null, date = null, cursor = null } = {}) {
    const normalizedQuery = typeof query === "string" ? query.trim() : fail("Archive query must be text");
    if (!normalizedQuery && !date) fail("Archive search requires a query or date");
    if (sourceEra !== null && !SOURCE_ERAS.has(sourceEra)) fail("Archive source era is invalid");
    if (date !== null && (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(date))) fail("Archive date must be YYYY-MM-DD");
    const selected = sourceEra ? [[sourceEra, this.byEra.get(sourceEra)]] : [...this.byEra.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (!selected.length || selected.some(([, recall]) => !recall)) fail("requested run-local Archive source is unavailable");
    const participants = selected.map(([era]) => ({ source_era: era, ...this.identityByEra.get(era) }));
    const requestFingerprint = integrityHash({ query: normalizedQuery, source_era: sourceEra, date, participants, order: "source-era-asc_then_m3-order", page_size: 3 });
    const state = cursor ? readCursor(cursor, requestFingerprint) : { source_index: 0, inner_cursor: null };
    if (state.source_index >= selected.length) fail("Archive cursor source is stale");
    const trigger = this.trigger(requestRef), filtersFor = (era) => ({ ...(sourceEra ? { source_era: era } : {}), ...(date ? { date } : {}) });
    for (let index = state.source_index; index < selected.length; index++) {
      const [era, recall] = selected[index], innerCursor = index === state.source_index ? state.inner_cursor : null;
      const result = await recall.search({ trigger, query: normalizedQuery || date, filters: filtersFor(era), cursor: innerCursor });
      if (!result.candidates.length) continue;
      let nextState = result.has_more ? { source_index: index, inner_cursor: result.next_cursor } : null;
      if (!nextState) {
        for (let lookahead = index + 1; lookahead < selected.length; lookahead++) {
          const [nextEra, nextRecall] = selected[lookahead];
          const probe = await nextRecall.search({ trigger, query: normalizedQuery || date, filters: filtersFor(nextEra) });
          if (probe.candidates.length) { nextState = { source_index: lookahead, inner_cursor: null }; break; }
        }
      }
      return {
        status: "candidates",
        candidates: result.candidates,
        has_more: Boolean(nextState),
        next_cursor: nextState ? cursorToken({ request_fingerprint: requestFingerprint, ...nextState }) : null,
        next_step: "select one locator_id, then call read_archive_history_segment",
        historical_read_only: true,
      };
    }
    return {
      status: "searched_no_match",
      candidates: [],
      has_more: false,
      next_cursor: null,
      next_step: null,
      historical_read_only: true,
    };
  }

  async read({ request_ref: requestRef, locator_id: locatorId = null, range_token: rangeToken = null, expansion = null } = {}) {
    const trigger = this.trigger(requestRef);
    if (rangeToken) {
      let decoded;
      try { decoded = JSON.parse(Buffer.from(requiredText(rangeToken, "Archive range token"), "base64url").toString("utf8")); }
      catch { fail("Archive range token is invalid"); }
      const recall = this.byLocator.get(decoded?.first_locator_id);
      if (!recall || this.byLocator.get(decoded?.last_locator_id) !== recall) fail("Archive range token is not in the run-local store");
      return recall.read({ trigger, range_token: rangeToken, expansion });
    }
    const id = requiredText(locatorId, "Archive locator ID");
    const recall = this.byLocator.get(id);
    if (!recall) fail("Archive locator ID is not in the run-local store");
    return recall.read({ trigger, locator_id: id, expansion });
  }

  describeBinding() {
    return {
      source_eras: [...this.byEra.keys()].sort(),
      locator_count: this.byLocator.size,
      run_local_profile: true,
      run_local_store: true,
      canonical_fallback_count: 0,
      write_tool_count: 0,
    };
  }
}
