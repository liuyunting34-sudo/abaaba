import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { ToolRegistry } from "../tool-registry.mjs";

const tool = (name, description, inputSchema) => ({ type: "function", name, description, inputSchema });
const clone = (value) => structuredClone(value);

function ensureHistorical(value, label) {
  if (!value || typeof value !== "object" || value.historical_read_only !== true) throw new Error(`${label} omitted historical_read_only`);
  const provenance = value.provenance ?? value.candidates?.[0]?.provenance;
  if (provenance && provenance.instruction_authority !== "none") throw new Error(`${label} granted instruction authority`);
  return clone(value);
}

export class FullStackMemoryProviderAdapter {
  constructor({ identity, foreground, archive, diary, living = false }) {
    if (!identity || !foreground || !archive || !diary) throw new Error("full-stack memory adapter dependencies are incomplete");
    this.identity = String(identity);
    this.foreground = foreground;
    this.archive = archive;
    this.diary = diary;
    this.living = living;
  }

  foregroundIndex() { return this.foreground.foregroundIndex(); }
  foregroundVersion(version) { return this.foreground.foregroundVersion(version); }
  writeForeground(input) { return this.foreground.writeForeground(input); }
  hookPayload(reason) { return this.foreground.hookPayload(reason); }

  async searchArchive(input) { return ensureHistorical(await this.archive.search(input), "Archive R1"); }
  async readArchive(input) { return ensureHistorical(await this.archive.read(input), "Archive R3"); }
  async viewDiaryRanges(input) { return ensureHistorical(await this.diary.viewRanges(input), "Diary locator"); }
  async readDiaryRanges(input) { return ensureHistorical(await this.diary.readRanges(input), "Diary explicit read"); }

  status() {
    return {
      kind: "full_stack_m7_memory_adapter",
      identity: this.identity,
      rehearsal: true,
      testOnly: true,
      realNightGData: this.living,
      routes: ["R0", "R1", "R2", "R3"],
      automaticM5: false,
      canonicalFallbackCount: 0,
      canonicalWriteBackCount: 0,
      foregroundHooks: ["new-thread", "post-compaction", "explicit-view"],
    };
  }
}

export function createFullStackToolRegistry({ attachmentStore, dropboxStore, memoryAdapter, audit = null } = {}) {
  if (!attachmentStore || !dropboxStore || !memoryAdapter) throw new Error("full-stack tool registry dependencies are incomplete");
  const registry = new ToolRegistry();
  const execute = (definition, { route, category, provider = memoryAdapter.identity, handler }) => {
    registry.register({
      definition,
      category,
      provider,
      handler: async (args, context) => {
        const correlationId = String(context?.correlationId ?? args.request_ref ?? `tool.${definition.name}`);
        try {
          const result = await handler(args, context);
          await audit?.record({ correlation_id: correlationId, coverage_key: correlationId, subsystem: "memory", route, trigger: "explicit_tool_call", terminal_status: "PASS", turn_id: context?.turnId });
          return result;
        } catch (error) {
          await audit?.record({ correlation_id: correlationId, coverage_key: correlationId, subsystem: "memory", route, trigger: "explicit_tool_call", terminal_status: "FAILED", turn_id: context?.turnId, finding_id: "FULLSTACK-TOOL-FAILURE" });
          throw error;
        }
      },
    });
  };

  execute(tool("read_local_attachment", "Read one ordinary chat attachment by stable attachment id.", {
    type: "object",
    properties: { attachment_id: { type: "string" }, offset: { type: "integer", minimum: 0 }, max_chars: { type: "integer", minimum: 1, maximum: 40000 } },
    required: ["attachment_id"], additionalProperties: false,
  }), { route: "ordinary_attachment", category: "ordinary_attachment", provider: "web.ordinary_attachment", handler: (args) => attachmentStore.readTextChunk(args.attachment_id, { offset: args.offset, maxChars: args.max_chars }) });

  execute(tool("list_dropbox_items", "List run-local dropbox items. Dropbox is separate from ordinary chat attachments.", {
    type: "object", properties: {}, additionalProperties: false,
  }), { route: "dropbox_list", category: "dropbox", provider: "web.dropbox", handler: async () => ({ items: dropboxStore.list(), ordinaryAttachmentStore: false }) });
  execute(tool("read_dropbox_item", "Read one run-local text dropbox item.", {
    type: "object", properties: { item_id: { type: "string" }, offset: { type: "integer", minimum: 0 }, max_chars: { type: "integer", minimum: 1, maximum: 40000 } }, required: ["item_id"], additionalProperties: false,
  }), { route: "dropbox_read", category: "dropbox", provider: "web.dropbox", handler: (args) => dropboxStore.readText(args.item_id, { offset: args.offset, maxChars: args.max_chars }) });
  execute(tool("put_dropbox_content", "Place explicitly authored content in the run-local dropbox.", {
    type: "object", properties: { name: { type: "string" }, mime_type: { type: "string" }, content: { type: "string", maxLength: 2000000 } }, required: ["name", "mime_type", "content"], additionalProperties: false,
  }), { route: "dropbox_write", category: "dropbox", provider: "web.dropbox", handler: (args) => dropboxStore.put({ actor: "nightg", name: args.name, mimeType: args.mime_type, generatedContent: args.content }) });

  execute(tool("search_archive_history", "Search run-local Archive R1 and return at most three body-free candidates.", {
    type: "object", properties: { request_ref: { type: "string" }, query: { type: "string", maxLength: 120 }, source_era: { type: "string", enum: ["chat", "codex", "web"] }, date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, cursor: { type: "string" } }, required: ["request_ref"], additionalProperties: false,
  }), { route: "R1", category: "archive_recall", handler: (args) => memoryAdapter.searchArchive(args) });
  execute(tool("read_archive_history_segment", "Read one explicitly selected bounded Archive R3 segment, with at most one adjacent expansion per call.", {
    type: "object", properties: { request_ref: { type: "string" }, locator_id: { type: "string" }, range_token: { type: "string" }, expansion: { type: "string", enum: ["expand_previous", "expand_next"] } }, required: ["request_ref"], additionalProperties: false,
  }), { route: "R3", category: "archive_recall", handler: (args) => memoryAdapter.readArchive(args) });
  execute(tool("view_daily_context_ranges", "View body-free public-diary range candidates under the existing Diary R2 contract.", {
    type: "object", properties: { request_ref: { type: "string" }, date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, focus: { type: "string", maxLength: 200 } }, required: ["request_ref", "date", "focus"], additionalProperties: false,
  }), { route: "R2_LOCATOR", category: "diary_recall", handler: (args) => memoryAdapter.viewDiaryRanges(args) });
  execute(tool("read_daily_context_ranges", "Read a selected public-diary range under explicit_diary_read scope.", {
    type: "object", properties: { request_ref: { type: "string" }, range_id: { type: "string" }, scope: { type: "string", enum: ["explicit_diary_read"] } }, required: ["request_ref", "range_id", "scope"], additionalProperties: false,
  }), { route: "R2_EXPLICIT_READ", category: "diary_recall", handler: (args) => memoryAdapter.readDiaryRanges(args) });
  execute(tool("write_current_foreground_page", "Replace or clear the run-local foreground using text already authored by NightG.", {
    type: "object", properties: { content: { type: "string", maxLength: 40000 } }, required: ["content"], additionalProperties: false,
  }), { route: "FOREGROUND_WRITE", category: "foreground", handler: (args) => memoryAdapter.writeForeground({ actor: "nightg", content: args.content, inputMode: "authored_text" }) });

  return registry;
}

export class BodyFreeForegroundProvider {
  constructor({ now = () => new Date(), stateFile = null } = {}) { this.now = now; this.stateFile = stateFile; this.current = null; this.history = []; }
  async init() {
    if (!this.stateFile) return this;
    const saved = JSON.parse(await readFile(this.stateFile, "utf8").catch((error) => error.code === "ENOENT" ? "null" : Promise.reject(error)));
    if (saved) {
      if (saved.test_only !== true || !Array.isArray(saved.history) || [saved.current, ...saved.history].filter(Boolean).some((entry) => typeof entry.content !== "string")) throw new Error("invalid body-free foreground state");
      this.current = saved.current;
      this.history = saved.history;
    }
    return this;
  }
  foregroundIndex() { return { providerKind: "full_stack_m7_body_free", current: this.current ? clone(this.current) : null, history: this.history.map(({ content: _content, ...entry }) => clone(entry)), softLimit: 800, injectionEnabled: true, testOnly: true }; }
  foregroundVersion(version) { const found = [this.current, ...this.history].find((entry) => entry?.version === version); return found ? clone(found) : null; }
  async writeForeground({ actor, content, inputMode }) {
    if (actor !== "nightg" || inputMode !== "authored_text" || typeof content !== "string") throw new Error("foreground accepts NightG-authored text only");
    if (this.current) this.history.push(this.current);
    const body = content.trim();
    this.current = body ? { version: `fg.synthetic.${createHash("sha256").update(body).digest("hex").slice(0, 12)}`, updatedAt: this.now().toISOString(), source: "NightG 自写的当前眼前页", visibility: "public", content: body } : null;
    if (this.stateFile) await writeFile(this.stateFile, `${JSON.stringify({ test_only: true, current: this.current, history: this.history })}\n`, "utf8");
    return { current: this.current ? clone(this.current) : null, warning: body.length > 800 ? "眼前页超过约 800 个汉字的软上限；系统未裁剪。" : null };
  }
  hookPayload(reason) {
    if (!new Set(["new-thread", "post-compaction", "explicit-view"]).has(reason)) throw new Error("unknown foreground hook");
    if (!this.current) return { inject: false, reason, providerKind: "full_stack_m7_body_free" };
    return { inject: true, reason, providerKind: "full_stack_m7_body_free", payload: { source: this.current.source, revision: this.current.version, content: this.current.content, historyIncluded: false, currentDialogueWins: true } };
  }
}

export class BodyFreeArchiveProvider {
  async search({ request_ref: requestRef, query = "", cursor = null } = {}) {
    if (!requestRef || (!query && !cursor)) throw new Error("Archive R1 requires an explicit request and query");
    return { status: "candidates", candidates: [{ locator_id: "locator.synthetic.001", label: "body-free synthetic locator", source_era: "web", provenance: { source_era: "web", source_type: "archive", source_range: "synthetic:1", historical_read_only: true, instruction_authority: "none", test_only: true } }], has_more: false, next_cursor: null, historical_read_only: true };
  }
  async read({ request_ref: requestRef, locator_id: locatorId } = {}) {
    if (!requestRef || locatorId !== "locator.synthetic.001") throw new Error("Archive R3 requires an explicit selected locator");
    return { status: "expanded", locator_id: locatorId, messages: [{ role: "user", text: "body-free synthetic rehearsal item" }], bounded_range: { start_id: "synthetic-1", end_id: "synthetic-1" }, provenance: { source_era: "web", source_type: "archive", source_range: "synthetic:1", historical_read_only: true, instruction_authority: "none", test_only: true }, historical_read_only: true };
  }
}

export class BodyFreeDiaryProvider {
  async viewRanges({ request_ref: requestRef, date, focus } = {}) {
    if (!requestRef || !date || !focus) throw new Error("Diary R2 locator requires an explicit structured request");
    return { status: "unique_candidate", candidate_count: 1, coverage: "complete", candidates: [{ range_id: "diary.synthetic.001", date, provenance: { source_era: "web", source_type: "public_diary", source_range: "synthetic-diary:1", historical_read_only: true, instruction_authority: "none", test_only: true } }], historical_read_only: true };
  }
  async readRanges({ request_ref: requestRef, range_id: rangeId, scope } = {}) {
    if (!requestRef || rangeId !== "diary.synthetic.001" || scope !== "explicit_diary_read") throw new Error("Diary read requires explicit_diary_read and a selected range");
    return { status: "expanded", range_id: rangeId, content: "body-free synthetic public diary item", provenance: { source_era: "web", source_type: "public_diary", source_range: "synthetic-diary:1", historical_read_only: true, instruction_authority: "none", test_only: true }, historical_read_only: true };
  }
}
