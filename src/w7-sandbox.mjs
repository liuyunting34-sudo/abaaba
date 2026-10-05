import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_BOX_BYTES = 20 * 1024 * 1024;
const TEXT_MIME_TYPES = new Set([
  "application/json",
  "application/ld+json",
  "application/xml",
  "application/javascript",
]);

function inside(root, candidate) {
  return candidate === root || candidate.startsWith(`${root}${path.sep}`);
}

function assertChildPath(root, candidate, label) {
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(candidate);
  if (resolved === resolvedRoot || !inside(resolvedRoot, resolved)) {
    throw new Error(`${label} must stay inside the W7 sandbox root`);
  }
  return resolved;
}

async function readJson(filePath, fallback = null) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

async function atomicJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, filePath);
}

function isTextReadable(mimeType) {
  return String(mimeType).startsWith("text/") || TEXT_MIME_TYPES.has(String(mimeType));
}

export function resolveW7SandboxRoot(runtimeRoot, requestedRoot = path.join(runtimeRoot, "w7-sandbox")) {
  const runtime = path.resolve(runtimeRoot);
  if (!path.isAbsolute(requestedRoot)) throw new Error("W7 sandbox root must be an explicit absolute path");
  return assertChildPath(runtime, requestedRoot, "W7 sandbox root");
}

export async function initW7SandboxRoot(runtimeRoot, requestedRoot = path.join(runtimeRoot, "w7-sandbox")) {
  const runtime = path.resolve(runtimeRoot);
  const sandbox = resolveW7SandboxRoot(runtime, requestedRoot);
  await mkdir(runtime, { recursive: true });
  await mkdir(sandbox, { recursive: true });
  const physicalRuntime = await realpath(runtime);
  const physicalSandbox = await realpath(sandbox);
  if (physicalSandbox === physicalRuntime || !inside(physicalRuntime, physicalSandbox)) {
    throw new Error("W7 sandbox root physically escapes the runtime root");
  }
  return sandbox;
}

export class HandoffBoxStore {
  constructor(rootDir, { now = () => new Date() } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.indexPath = path.join(this.rootDir, "items.json");
    this.now = now;
    this.items = new Map();
  }

  async init() {
    await mkdir(this.rootDir, { recursive: true });
    const entries = await readJson(this.indexPath, []);
    if (!Array.isArray(entries)) throw new Error("W7 handoff-box index is invalid");
    for (const entry of entries) {
      if (!String(entry.id).startsWith("box_")) throw new Error("W7 handoff-box item id is invalid");
      const filePath = assertChildPath(this.rootDir, entry.path, "W7 handoff-box item");
      this.items.set(entry.id, { ...entry, path: filePath });
    }
    return this;
  }

  list() {
    return [...this.items.values()]
      .sort((left, right) => String(left.createdAt).localeCompare(String(right.createdAt)))
      .map(({ path: ignored, ...entry }) => structuredClone(entry));
  }

  get(id) {
    return this.items.get(String(id)) ?? null;
  }

  async put({ actor, name, mimeType, dataBase64, generatedContent }) {
    if (!new Set(["qingling", "nightg"]).has(actor)) throw new Error("handoff-box actor is invalid");
    if (!name || !mimeType) throw new Error("handoff-box fields are incomplete");
    let bytes;
    if (generatedContent !== undefined) {
      if (actor !== "nightg" || typeof generatedContent !== "string") {
        throw new Error("only NightG may place explicitly generated content");
      }
      bytes = Buffer.from(generatedContent, "utf8");
    } else {
      if (typeof dataBase64 !== "string" || !dataBase64) throw new Error("handoff-box file data is missing");
      bytes = Buffer.from(dataBase64, "base64");
    }
    if (!bytes.length) throw new Error("handoff-box item is empty");
    if (bytes.length > MAX_BOX_BYTES) throw new Error("handoff-box item exceeds 20 MiB");
    const id = `box_${randomUUID()}`;
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const filePath = assertChildPath(this.rootDir, path.join(this.rootDir, "blobs", `${id}.blob`), "W7 handoff-box item");
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, bytes, { flag: "wx" });
    const entry = {
      id,
      name: path.basename(String(name)),
      mimeType: String(mimeType),
      size: bytes.length,
      sha256,
      createdAt: this.now().toISOString(),
      placedBy: actor,
      path: filePath,
    };
    this.items.set(id, entry);
    try {
      await atomicJson(this.indexPath, [...this.items.values()]);
    } catch (error) {
      this.items.delete(id);
      throw error;
    }
    const { path: ignored, ...visible } = entry;
    return structuredClone(visible);
  }

  async readText(id, { offset = 0, maxChars = 12_000 } = {}) {
    const entry = this.get(id);
    if (!entry) throw new Error("handoff-box item does not exist");
    if (!isTextReadable(entry.mimeType)) throw new Error(`handoff-box item is not text-readable: ${entry.mimeType}`);
    offset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    maxChars = Number.isInteger(maxChars) ? Math.min(Math.max(maxChars, 1), 40_000) : 12_000;
    const text = (await readFile(entry.path)).toString("utf8");
    const content = text.slice(offset, offset + maxChars);
    return {
      item: this.list().find((candidate) => candidate.id === entry.id),
      offset,
      nextOffset: offset + content.length < text.length ? offset + content.length : null,
      content,
    };
  }

  async bytes(id) {
    const entry = this.get(id);
    if (!entry) throw new Error("handoff-box item does not exist");
    return { entry, bytes: await readFile(entry.path) };
  }
}

export class DeterministicMultimodalProvider {
  constructor({ configuredModel = null } = {}) {
    this.configuredModel = configuredModel;
    this.calls = [];
  }

  async analyze(entry, bytes) {
    const result = {
      provider: "deterministic_fake",
      model: this.configuredModel ?? "fake-multimodal-v1",
      itemId: entry.id,
      mimeType: entry.mimeType,
      size: bytes.length,
      observation: `synthetic-analysis:${entry.sha256.slice(0, 16)}`,
    };
    this.calls.push(structuredClone(result));
    return result;
  }

  status() {
    return {
      active: "deterministic_fake",
      fakeAvailable: true,
      formalDirection: "OpenRouter Gemini native multimodal",
      realConfigured: false,
      configuredModel: this.configuredModel,
      networkCalled: false,
    };
  }
}

export class SandboxMemoryProvider {
  constructor(rootDir, { now = () => new Date(), initialForeground = { current: null, history: [] } } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.statePath = path.join(this.rootDir, "foreground.json");
    this.now = now;
    this.initialForeground = structuredClone(initialForeground);
    this.state = null;
  }

  async init() {
    await mkdir(this.rootDir, { recursive: true });
    this.state = await readJson(this.statePath, null);
    if (!this.state) {
      this.state = {
        schemaVersion: 1,
        providerKind: "w7_deterministic_sandbox",
        current: this.initialForeground.current ?? null,
        history: Array.isArray(this.initialForeground.history) ? this.initialForeground.history : [],
      };
      await atomicJson(this.statePath, this.state);
    }
    this.#validate();
    return this;
  }

  #validate() {
    if (this.state?.schemaVersion !== 1 || this.state.providerKind !== "w7_deterministic_sandbox") {
      throw new Error("W7 sandbox memory provider state is invalid");
    }
    if (!Array.isArray(this.state.history)) throw new Error("W7 sandbox foreground history is invalid");
    for (const entry of [this.state.current, ...this.state.history].filter(Boolean)) {
      if (typeof entry.content !== "string" || entry.visibility !== "public") {
        throw new Error("W7 sandbox foreground entry is invalid");
      }
    }
  }

  foregroundIndex() {
    return {
      providerKind: this.state.providerKind,
      current: this.state.current ? structuredClone(this.state.current) : null,
      history: this.state.history.map(({ content: ignored, ...entry }) => structuredClone(entry)),
      softLimit: 800,
      injectionEnabled: true,
      sandboxOnly: true,
    };
  }

  foregroundVersion(version) {
    const entry = [this.state.current, ...this.state.history].find((candidate) => candidate?.version === String(version));
    return entry ? structuredClone(entry) : null;
  }

  async writeForeground(input) {
    const allowed = new Set(["actor", "content", "inputMode"]);
    if (Object.keys(input ?? {}).some((key) => !allowed.has(key))) {
      throw new Error("foreground provider accepts NightG-authored text only");
    }
    const { actor, content, inputMode = "authored_text" } = input ?? {};
    if (actor !== "nightg") throw new Error("only NightG may write the sandbox foreground page");
    if (inputMode !== "authored_text") throw new Error("chat auto-extract is not accepted");
    if (typeof content !== "string") throw new Error("foreground content must be a string");
    const history = [...this.state.history];
    if (this.state.current) history.push(this.state.current);
    const trimmed = content.trim();
    const updatedAt = this.now().toISOString();
    const current = trimmed
      ? {
          version: `w7fg_${createHash("sha256").update(`${updatedAt}\0${trimmed}`).digest("hex").slice(0, 12)}`,
          updatedAt,
          source: "NightG 自写的当前眼前页",
          visibility: "public",
          content: trimmed,
        }
      : null;
    this.state = { ...this.state, current, history };
    await atomicJson(this.statePath, this.state);
    return {
      current: current ? structuredClone(current) : null,
      warning: current && [...current.content].length > 800
        ? "眼前页超过约 800 个汉字的软上限；系统未裁剪、摘要或改写。"
        : null,
    };
  }

  hookPayload(reason) {
    if (!new Set(["new-thread", "post-compaction"]).has(reason)) throw new Error("unknown foreground hook");
    if (!this.state.current?.content) return { inject: false, reason, providerKind: this.state.providerKind };
    return {
      inject: true,
      reason,
      providerKind: this.state.providerKind,
      payload: {
        source: "NightG 自写的当前眼前页",
        revision: this.state.current.version,
        content: this.state.current.content,
        historyIncluded: false,
        currentDialogueWins: true,
      },
    };
  }

  status() {
    return {
      kind: this.state.providerKind,
      sandboxOnly: true,
      syntheticOnly: true,
      realNightGData: false,
      m7Runtime: false,
      foregroundCurrent: Boolean(this.state.current?.content),
      hooks: ["new-thread", "post-compaction"],
    };
  }
}

const SYNTHETIC_RECALL_FIXTURE = Object.freeze({
  navigation: [
    { id: "r3_archive_window", label: "窗边的合成石子", sourceKind: "archive_locator", suggestedRoute: "R3" },
    { id: "r2_diary_rain", label: "雨天的合成日记", sourceKind: "diary_locator", suggestedRoute: "R2" },
  ],
  diary: {
    r2_diary_rain: {
      title: "合成日记片段：雨声",
      content: "这是 W8 fixture 中的公开日记片段，只用于验证 R2 provider boundary。",
      sourceRange: "synthetic-diary:1-2",
    },
  },
  archive: {
    r3_archive_window: {
      title: "合成 Archive 展开：窗边",
      content: "这是 W8 fixture 中的 Archive 正文，只能经明确 R3 请求读取。",
      sourceRange: "synthetic-archive:3-4",
    },
  },
});

function strictRecallResult(value, expectedRoute) {
  if (!value || typeof value !== "object" || value.route !== expectedRoute) {
    throw new Error("W8 sandbox recall provider returned a malformed response");
  }
  if (value.historical_read_only !== true || value.provenance?.provider !== "w8_synthetic_fixture") {
    throw new Error("W8 sandbox recall provider omitted provenance or historical_read_only");
  }
  if (expectedRoute === "R1" && !Array.isArray(value.candidates)) {
    throw new Error("W8 sandbox R1 response is malformed");
  }
  if (new Set(["R2", "R3"]).has(expectedRoute) && typeof value.content !== "string") {
    throw new Error(`W8 sandbox ${expectedRoute} response is malformed`);
  }
  return structuredClone(value);
}

export class SandboxRecallProvider {
  constructor({ mode = "available", responseFactory = null } = {}) {
    this.mode = mode;
    this.responseFactory = responseFactory;
    this.calls = [];
  }

  async recall({ route, query = "", candidateId = null } = {}) {
    if (!new Set(["R0", "R1", "R2", "R3"]).has(route)) {
      throw new Error("W8 sandbox recall route must be R0, R1, R2, or R3");
    }
    if (this.mode === "unavailable") throw new Error("W8 sandbox recall provider is unavailable");
    const request = { route, query: String(query), candidateId: candidateId === null ? null : String(candidateId) };
    this.calls.push(structuredClone(request));
    let result;
    if (this.responseFactory) {
      result = await this.responseFactory(structuredClone(request));
    } else if (route === "R0") {
      result = {
        route,
        status: "not_searched",
        candidates: [],
        provenance: { provider: "w8_synthetic_fixture", source: "none" },
        historical_read_only: true,
      };
    } else if (route === "R1") {
      result = {
        route,
        status: "candidates",
        query: request.query,
        candidates: SYNTHETIC_RECALL_FIXTURE.navigation.map((entry) => ({ ...entry })),
        provenance: { provider: "w8_synthetic_fixture", source: "synthetic_locator" },
        historical_read_only: true,
      };
    } else {
      if (!request.candidateId) throw new Error(`W8 sandbox ${route} requires an explicit candidate id`);
      const source = route === "R2" ? SYNTHETIC_RECALL_FIXTURE.diary : SYNTHETIC_RECALL_FIXTURE.archive;
      const entry = source[request.candidateId];
      if (!entry) throw new Error(`W8 sandbox ${route} candidate does not exist`);
      result = {
        route,
        status: "expanded",
        candidateId: request.candidateId,
        ...entry,
        provenance: {
          provider: "w8_synthetic_fixture",
          source: route === "R2" ? "synthetic_public_diary" : "synthetic_archive",
          sourceRange: entry.sourceRange,
        },
        historical_read_only: true,
      };
    }
    return strictRecallResult(result, route);
  }

  status() {
    return {
      kind: "w8_deterministic_recall_boundary",
      available: this.mode !== "unavailable",
      routes: ["R0", "R1", "R2", "R3"],
      syntheticOnly: true,
      explicitTriggerOnly: true,
      automaticM5: false,
      realNightGData: false,
      m7Runtime: false,
    };
  }
}

export { assertChildPath };
