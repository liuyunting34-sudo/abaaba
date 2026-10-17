import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { importMarkdownLedger, incomeDueDates } from "./ledger-markdown.mjs";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const TEXT_EXTENSIONS = new Set([".md", ".txt", ".json", ".jsonl"]);
const REQUIRED_MANIFEST_PATHS = Object.freeze([
  "publicDiaries",
  "agents",
  "personality",
  "foregroundPage",
  "ledger",
  "legacyVisibleHistory",
]);

function normalize(value) {
  return String(value ?? "").normalize("NFKC").toLocaleLowerCase().trim();
}

function safeDate(value) {
  const date = String(value ?? "");
  if (!DATE_PATTERN.test(date)) throw new Error("invalid diary date");
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("invalid diary date");
  }
  return date;
}

function chunkText(text, targetSize = 1800) {
  const paragraphs = String(text).split(/\r?\n\s*\r?\n/);
  const chunks = [];
  let current = "";
  let offset = 0;
  for (const paragraph of paragraphs) {
    const next = current ? `${current}\n\n${paragraph}` : paragraph;
    if (current && next.length > targetSize) {
      chunks.push({ offset, text: current });
      offset += current.length + 2;
      current = paragraph;
    } else {
      current = next;
    }
  }
  if (current) chunks.push({ offset, text: current });
  return chunks;
}

async function textFiles(root) {
  const result = [];
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return result;
    throw error;
  }
  for (const entry of entries) {
    const target = path.join(root, entry.name);
    if (entry.isDirectory()) result.push(...await textFiles(target));
    else if (entry.isFile() && TEXT_EXTENSIONS.has(path.extname(entry.name).toLocaleLowerCase())) result.push(target);
  }
  return result.sort((left, right) => left.localeCompare(right));
}

async function readJson(filePath, label) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`${label} is invalid: ${error.message}`);
  }
}

function inside(root, candidate) {
  return candidate === root || candidate.startsWith(`${root}${path.sep}`);
}

function characterCount(value) {
  return [...String(value ?? "")].length;
}

function assertPublicForeground(entry, label) {
  if (entry === null) return null;
  if (!entry || typeof entry !== "object" || entry.visibility !== "public" || typeof entry.content !== "string") {
    throw new Error(`${label} must be public fixture content`);
  }
  return entry;
}

function simpleDiff(left, right) {
  const before = String(left).split(/\r?\n/);
  const after = String(right).split(/\r?\n/);
  const lines = [];
  const maximum = Math.max(before.length, after.length);
  for (let index = 0; index < maximum; index += 1) {
    if (before[index] === after[index]) lines.push(`  ${before[index] ?? ""}`);
    else {
      if (before[index] !== undefined) lines.push(`- ${before[index]}`);
      if (after[index] !== undefined) lines.push(`+ ${after[index]}`);
    }
  }
  return lines.join("\n");
}

export class LibraryStore {
  constructor(rootDir, { writeRootDir = null, now = () => new Date() } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.writeRootDir = writeRootDir ? path.resolve(writeRootDir) : null;
    this.now = now;
    this.manifest = null;
    this.paths = {};
    this.diaryDates = [];
    this.legacyChunks = [];
    this.legacyById = new Map();
    this.writingOperations = [];
    this.documents = new Map();
    this.foreground = { current: null, history: [] };
    this.ledger = null;
    this.ledgerReconcileChain = Promise.resolve();
  }

  async init() {
    await this.refresh();
    return this;
  }

  async refresh() {
    await this.#loadManifest();
    this.publicDiaryDir = this.paths.publicDiaries;
    this.legacyHistoryDir = this.paths.legacyVisibleHistory;
    const diaryFiles = await textFiles(this.publicDiaryDir);
    const baseDiaryDates = diaryFiles
      .filter((entry) => path.dirname(entry) === this.publicDiaryDir && path.extname(entry).toLocaleLowerCase() === ".md")
      .map((entry) => path.basename(entry, path.extname(entry)))
      .filter((entry) => DATE_PATTERN.test(entry))
      .sort();

    this.writingOperations = [];
    if (this.writeRootDir) {
      const operationsDir = path.join(this.writeRootDir, "operations");
      for (const filePath of await textFiles(operationsDir)) {
        if (path.extname(filePath).toLocaleLowerCase() !== ".json") continue;
        try {
          const operation = JSON.parse(await readFile(filePath, "utf8"));
          if (DATE_PATTERN.test(operation.targetDate) && operation.idempotencyKey) {
            this.writingOperations.push(operation);
          }
        } catch {
          throw new Error("Stage 6 writing overlay is invalid");
        }
      }
      this.writingOperations.sort((left, right) => String(left.at).localeCompare(String(right.at)));
    }
    this.diaryDates = [...new Set([
      ...baseDiaryDates,
      ...(this.manifest.profileKind === "nightg_workspace" ? (await textFiles(path.join(this.rootDir, "01_日记"))).filter(file => /^\d{4}-\d{2}-\d{2}_日记\.md$/u.test(path.basename(file))).map(file => path.basename(file).slice(0, 10)) : []),
      ...this.writingOperations.filter((entry) => entry.publicText).map((entry) => entry.targetDate),
    ])].sort();

    const chunks = [];
    for (const filePath of await textFiles(this.legacyHistoryDir)) {
      const source = path.relative(this.legacyHistoryDir, filePath).replaceAll(path.sep, "/");
      const body = await readFile(filePath, "utf8");
      for (const chunk of chunkText(body)) {
        const id = createHash("sha256")
          .update(`${source}\0${chunk.offset}\0${chunk.text}`)
          .digest("hex")
          .slice(0, 24);
        chunks.push({ id, source, offset: chunk.offset, text: chunk.text, normalized: normalize(chunk.text) });
      }
    }
    this.legacyChunks = chunks;
    this.legacyById = new Map(chunks.map((entry) => [entry.id, entry]));
    await this.#loadDocumentCollection("agents");
    await this.#loadDocumentCollection("personality");
    await this.#loadForeground();
    await this.#loadLedger();
  }

  async #loadManifest() {
    const manifest = await readJson(path.join(this.rootDir, "manifest.json"), "W6 fixture manifest");
    if (manifest.version !== 1 || !new Set(["stage6_fixture", "full_stack_m7_readiness", "full_stack_m7_living", "nightg_workspace"]).has(manifest.profileKind) || !manifest.paths) {
      throw new Error("W6 fixture manifest has an unsupported shape");
    }
    const resolved = {};
    for (const key of REQUIRED_MANIFEST_PATHS) {
      const declared = manifest.paths[key];
      if (typeof declared !== "string" || !declared || path.isAbsolute(declared)) {
        throw new Error(`W6 fixture manifest path ${key} is invalid`);
      }
      const target = path.resolve(this.rootDir, declared);
      if (!inside(this.rootDir, target) || target === this.rootDir) {
        throw new Error(`W6 fixture manifest path ${key} escapes the fixture root`);
      }
      const details = await stat(target).catch(() => null);
      if (!details?.isDirectory()) throw new Error(`W6 fixture manifest path ${key} is missing`);
      resolved[key] = target;
    }
    this.manifest = structuredClone(manifest);
    this.paths = resolved;
  }

  async #loadDocumentCollection(kind) {
    const root = this.paths[kind];
    const metadata = await readJson(path.join(root, "metadata.json"), `${kind} metadata`);
    if (!Array.isArray(metadata.versions) || !metadata.currentVersion) {
      throw new Error(`${kind} metadata has an unsupported shape`);
    }
    const versions = [];
    for (const entry of metadata.versions) {
      const filePath = path.resolve(root, String(entry.file ?? ""));
      if (!inside(root, filePath) || filePath === root) throw new Error(`${kind} version path escapes its root`);
      versions.push({
        id: String(entry.id),
        updatedAt: entry.updatedAt ?? null,
        source: entry.source ?? null,
        content: await readFile(filePath, "utf8"),
      });
    }
    if (!versions.some((entry) => entry.id === metadata.currentVersion)) throw new Error(`${kind} current version is missing`);
    this.documents.set(kind, {
      kind,
      currentVersion: String(metadata.currentVersion),
      loadedVersion: metadata.loadedVersion ?? null,
      versions,
    });
  }

  documentIndex(kind) {
    const collection = this.documents.get(kind);
    if (!collection) throw new Error("unknown document collection");
    return {
      kind,
      currentVersion: collection.currentVersion,
      loadedVersion: collection.loadedVersion,
      versions: collection.versions.map(({ content: ignored, ...entry }) => ({ ...entry })),
    };
  }

  documentVersion(kind, version) {
    const collection = this.documents.get(kind);
    const entry = collection?.versions.find((candidate) => candidate.id === String(version));
    return entry ? structuredClone(entry) : null;
  }

  documentDiff(kind, from, to) {
    const before = this.documentVersion(kind, from);
    const after = this.documentVersion(kind, to);
    if (!before || !after) return null;
    return { kind, from: before.id, to: after.id, content: simpleDiff(before.content, after.content) };
  }

  async peopleBook() {
    // One optional live document, rooted in this library. No cache or fallback.
    const filePath = path.join(this.rootDir, "people", "人物小册子.md");
    try {
      const [content, details] = await Promise.all([readFile(filePath, "utf8"), stat(filePath)]);
      return { available: true, content, updatedAt: details.mtime.toISOString() };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return { available: false, content: "", updatedAt: null };
    }
  }

  async #loadForeground() {
    const root = this.paths.foregroundPage;
    const baseCurrent = assertPublicForeground(
      await readJson(path.join(root, "current.json"), "foreground current"),
      "foreground current",
    );
    const history = [];
    for (const filePath of await textFiles(path.join(root, "history"))) {
      if (path.extname(filePath).toLocaleLowerCase() === ".json") {
        history.push(assertPublicForeground(await readJson(filePath, "foreground history"), "foreground history"));
      }
    }
    let current = baseCurrent;
    const operations = [];
    if (this.writeRootDir) {
      for (const filePath of await textFiles(path.join(this.writeRootDir, "foreground-page"))) {
        if (path.extname(filePath).toLocaleLowerCase() === ".json") operations.push(await readJson(filePath, "foreground operation"));
      }
      operations.sort((left, right) => String(left.updatedAt).localeCompare(String(right.updatedAt)));
    }
    for (const operation of operations) {
      if (current) history.push(current);
      current = assertPublicForeground(operation.current, "foreground operation current");
    }
    history.sort((left, right) => String(left.updatedAt).localeCompare(String(right.updatedAt)));
    this.foreground = { current, history };
  }

  foregroundIndex() {
    return {
      current: this.foreground.current ? structuredClone(this.foreground.current) : null,
      history: this.foreground.history.map(({ content: ignored, ...entry }) => ({ ...entry })),
      softLimit: 800,
      injectionEnabled: false,
    };
  }

  foregroundVersion(version) {
    const entry = [this.foreground.current, ...this.foreground.history]
      .find((candidate) => candidate?.version === String(version));
    return entry ? structuredClone(entry) : null;
  }

  async applyForegroundChange(input) {
    const allowedFields = new Set(["actor", "action", "content", "visibility", "inputMode"]);
    if (Object.keys(input ?? {}).some((key) => !allowedFields.has(key))) {
      throw new Error("foreground adapter accepts authored text only, not chat-derived instructions");
    }
    const { actor, action, content, visibility = "public", inputMode = "authored_text" } = input ?? {};
    if (!this.writeRootDir) throw new Error("fixture foreground writing is disabled");
    if (actor !== "nightg") throw new Error("only the NightG fixture identity may change the foreground page");
    if (inputMode !== "authored_text") throw new Error("foreground adapter accepts authored text only");
    if (visibility !== "public") throw new Error("private or hidden foreground content is not accepted");
    if (!new Set(["add", "replace", "archive", "delete"]).has(action)) throw new Error("invalid foreground action");
    let next = null;
    if (action === "add" || action === "replace") {
      if (typeof content !== "string" || !content.trim()) throw new Error("foreground content is required");
      const nextContent = action === "add" && this.foreground.current?.content
        ? `${this.foreground.current.content}\n\n${content.trim()}`
        : content.trim();
      const updatedAt = this.now().toISOString();
      next = {
        version: `fg_${createHash("sha256").update(`${updatedAt}\0${nextContent}`).digest("hex").slice(0, 12)}`,
        updatedAt,
        source: "NightG 自写的当前眼前页",
        visibility: "public",
        content: nextContent,
      };
    }
    const operation = { action, updatedAt: this.now().toISOString(), current: next, fixtureOnly: true };
    const operationDir = path.join(this.writeRootDir, "foreground-page");
    await mkdir(operationDir, { recursive: true });
    const fileName = `${Date.now()}-${createHash("sha256").update(JSON.stringify(operation)).digest("hex").slice(0, 10)}.json`;
    await writeFile(path.join(operationDir, fileName), `${JSON.stringify(operation, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await this.refresh();
    return {
      changed: true,
      current: this.foreground.current ? structuredClone(this.foreground.current) : null,
      warning: this.foreground.current && characterCount(this.foreground.current.content) > 800
        ? "眼前页超过约 800 个汉字的软上限，请由 NightG 自行取舍；系统未自动删改。"
        : null,
    };
  }

  async #loadLedger() {
    let base = await readJson(path.join(this.paths.ledger, "ledger.json"), "ledger fixture");
    if (base.projectionOnly && typeof base.sourceText === "string") {
      try { base = importMarkdownLedger(base.sourceText); }
      catch (error) { base = { ...base, parseError: error.message }; }
    }
    if (!Array.isArray(base.transactions) || !Array.isArray(base.incomeRules)) throw new Error("ledger fixture has an unsupported shape");
    const generated = [];
    if (this.writeRootDir) {
      for (const filePath of await textFiles(path.join(this.writeRootDir, "ledger"))) {
        if (path.extname(filePath).toLocaleLowerCase() === ".json") generated.push(await readJson(filePath, "ledger operation"));
      }
    }
    this.ledger = { ...base, transactions: [...base.transactions, ...generated].sort((a, b) => String(a.at).localeCompare(String(b.at))) };
  }

  #ledgerView() {
    if (this.ledger.projectionOnly) return { currency: null, balance: null, transactions: [], source: "frozen_markdown", content: this.ledger.sourceText, parsed: false, parseError: this.ledger.parseError, added: [] };
    const transactions = structuredClone(this.ledger.transactions);
    return {
      currency: this.ledger.currency,
      balance: Number(this.ledger.openingBalance) + transactions.reduce((sum, entry) => sum + (entry.type === "expense" ? -1 : 1) * Number(entry.amount), 0),
      transactions,
      added: [],
      parsed: true,
      source: this.ledger.source ?? "fixture",
      description: this.ledger.description ?? "",
      rulesText: this.ledger.rulesText ?? "",
    };
  }

  async ledgerView() {
    await this.#loadLedger();
    return this.#ledgerView();
  }

  reconcileLedger() {
    const operation = this.ledgerReconcileChain.then(() => this.#reconcileLedger());
    this.ledgerReconcileChain = operation.catch(() => {});
    return operation;
  }

  async #reconcileLedger() {
    await this.#loadLedger();
    if (this.ledger.projectionOnly) return { ...this.#ledgerView(), added: [] };
    if (!this.writeRootDir) return { ...this.#ledgerView(), added: [] };
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(this.now());
    const existing = new Set(this.ledger.transactions.map((entry) => entry.id));
    const added = [];
    for (const rule of this.ledger.incomeRules) {
      for (const dueDate of incomeDueDates(rule, today)) {
        const id = `income:${rule.id}:${dueDate}`;
        if (!existing.has(id)) {
          added.push({ id, type: "income", amount: Number(rule.amount), at: `${dueDate}T00:00:00.000Z`, label: rule.label, note: "一键补账：到期固定收入", fixtureOnly: !new Set(["full_stack_m7_living", "nightg_workspace"]).has(this.manifest.profileKind) });
          existing.add(id);
        }
      }
    }
    const target = path.join(this.writeRootDir, "ledger");
    await mkdir(target, { recursive: true });
    for (const entry of added) {
      await writeFile(path.join(target, `${createHash("sha256").update(entry.id).digest("hex")}.json`), `${JSON.stringify(entry, null, 2)}\n`, { encoding: "utf8", flag: "wx" }).catch(error => { if (error.code !== "EEXIST") throw error; });
    }
    if (added.length) await this.refresh();
    return { ...this.#ledgerView(), added: added.map((entry) => entry.id) };
  }

  async recordFixtureExpense({ actor, amount, label, idempotencyKey }) {
    if (actor !== "nightg") throw new Error("only the NightG fixture identity may record an expense");
    if (!this.writeRootDir) throw new Error("fixture ledger writing is disabled");
    if (!(Number(amount) > 0) || typeof label !== "string" || !label.trim()) throw new Error("invalid expense");
    if (!/^[\p{L}\p{N}_.:-]{8,128}$/u.test(String(idempotencyKey ?? ""))) throw new Error("invalid idempotency key");
    const id = `expense:${idempotencyKey}`;
    if (this.ledger.transactions.some((entry) => entry.id === id)) return { id, idempotentReplay: true, ...this.#ledgerView() };
    const entry = { id, type: "expense", amount: Number(amount), at: this.now().toISOString(), label: label.trim(), fixtureOnly: true };
    const target = path.join(this.writeRootDir, "ledger");
    await mkdir(target, { recursive: true });
    await writeFile(path.join(target, `${createHash("sha256").update(id).digest("hex")}.json`), `${JSON.stringify(entry, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await this.refresh();
    return { id, idempotentReplay: false, ...this.#ledgerView() };
  }

  listPublicDiaryDates(month) {
    const normalizedMonth = String(month ?? "");
    if (!MONTH_PATTERN.test(normalizedMonth)) throw new Error("invalid diary month");
    return this.diaryDates.filter((date) => date.startsWith(`${normalizedMonth}-`));
  }

  async readPublicDiary(date) {
    const normalizedDate = safeDate(date);
    if (!this.diaryDates.includes(normalizedDate)) return null;
    const filePath = path.join(this.publicDiaryDir, `${normalizedDate}.md`);
    let base = "";
    try {
      base = await readFile(filePath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const additions = this.writingOperations
      .filter((entry) => entry.targetDate === normalizedDate && entry.publicText)
      .map((entry) => entry.publicText);
    if (this.manifest.profileKind === "nightg_workspace") {
      const local = await readFile(path.join(this.rootDir, "01_日记", normalizedDate.slice(0, 4), `${normalizedDate}_日记.md`), "utf8")
        .catch(error => error.code === "ENOENT" ? "" : Promise.reject(error));
      if (local) additions.push(local);
    }
    return {
      date: normalizedDate,
      source: "public_diary",
      content: [base, ...additions].filter(Boolean).join("\n\n"),
    };
  }

  async saveDailyWriting({ target_day: targetDay, public_text: publicText, private_text: privateText, finish_daily_period: finishDailyPeriod, idempotency_key: idempotencyKey }) {
    if (!this.writeRootDir) throw new Error("Stage 6 fixture writing is disabled");
    if (!new Set(["today", "yesterday"]).has(targetDay)) throw new Error("invalid target day");
    if (typeof finishDailyPeriod !== "boolean") throw new Error("finish_daily_period must be explicit");
    if (!publicText && !privateText && !finishDailyPeriod) throw new Error("empty daily selection");
    if (publicText !== undefined && (typeof publicText !== "string" || !publicText.trim() || publicText.length > 40_000)) {
      throw new Error("invalid public diary text");
    }
    if (privateText !== undefined && (typeof privateText !== "string" || !privateText.trim() || privateText.length > 40_000)) {
      throw new Error("invalid private diary text");
    }
    if (!/^[\p{L}\p{N}_.:-]{8,128}$/u.test(String(idempotencyKey ?? ""))) throw new Error("invalid idempotency key");

    const shifted = new Date(this.now().valueOf() + 8 * 60 * 60 * 1000 - (targetDay === "yesterday" ? 24 * 60 * 60 * 1000 : 0));
    const targetDate = shifted.toISOString().slice(0, 10);
    const stablePayload = {
      targetDay,
      targetDate,
      publicText: publicText ?? null,
      privateText: privateText ?? null,
      finishDailyPeriod,
      idempotencyKey,
    };
    const fingerprint = createHash("sha256").update(JSON.stringify(stablePayload)).digest("hex");
    const operationId = createHash("sha256").update(String(idempotencyKey)).digest("hex");
    const operationsDir = path.join(this.writeRootDir, "operations");
    const finalPath = path.join(operationsDir, `${operationId}.json`);
    await mkdir(operationsDir, { recursive: true });
    try {
      const existing = JSON.parse(await readFile(finalPath, "utf8"));
      if (existing.fingerprint !== fingerprint) throw new Error("idempotency conflict");
      return {
        writing_saved: Boolean(existing.publicText || existing.privateText),
        daily_period_finished: Boolean(existing.finishDailyPeriod),
        idempotent_replay: true,
      };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const operation = { ...stablePayload, fingerprint, at: this.now().toISOString(), fixtureOnly: true };
    const temporary = `${finalPath}.${process.pid}.tmp`;
    await writeFile(temporary, `${JSON.stringify(operation, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    try {
      await rename(temporary, finalPath);
    } catch (error) {
      throw new Error(`fixture diary write failed: ${error.message}`);
    }
    await this.refresh();
    return {
      writing_saved: Boolean(publicText || privateText),
      daily_period_finished: finishDailyPeriod,
      idempotent_replay: false,
    };
  }

  searchLegacy(query, { limit = 8 } = {}) {
    const normalizedQuery = normalize(query);
    if (normalizedQuery.length < 2) throw new Error("history query is too short");
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const entry of this.legacyChunks) {
      if (!terms.every((term) => entry.normalized.includes(term))) continue;
      const exact = entry.normalized.includes(normalizedQuery) ? 10 : 0;
      const occurrences = terms.reduce((score, term) => score + entry.normalized.split(term).length - 1, 0);
      scored.push({ entry, score: exact + occurrences });
    }
    return scored
      .sort((left, right) => right.score - left.score || left.entry.source.localeCompare(right.entry.source))
      .slice(0, Math.max(1, Math.min(Number(limit) || 8, 20)))
      .map(({ entry }) => ({
        id: entry.id,
        source: entry.source,
        offset: entry.offset,
        snippet: entry.text.length > 280 ? `${entry.text.slice(0, 277)}…` : entry.text,
      }));
  }

  readLegacyChunk(id) {
    const entry = this.legacyById.get(String(id));
    if (!entry) return null;
    return {
      id: entry.id,
      source: entry.source,
      offset: entry.offset,
      content: entry.text,
      provenance: "original_visible_conversation_archive",
    };
  }

  backupRecords() {
    return structuredClone(this.writingOperations);
  }

  capabilities() {
    return {
      profileKind: this.manifest.profileKind,
      manifestVersion: this.manifest.version,
      publicDiary: { read: true, write: false, privateVisible: false },
      agents: { read: true, history: true, diff: true, write: false, injectIntoChat: false },
      personality: { read: true, history: true, write: false, injectIntoChat: false },
      foregroundPage: {
        read: true,
        history: true,
        qinglingWrite: false,
        nightgFixtureAdapter: Boolean(this.writeRootDir),
        softLimit: 800,
        injectIntoChat: false,
      },
      ledger: {
        read: true,
        reconcile: true,
        qinglingExpenseWrite: false,
        nightgFixtureAdapter: Boolean(this.writeRootDir),
      },
      controlledDailyWriting: {
        available: Boolean(this.writeRootDir),
        fixtureOverlayOnly: true,
        publicAndPrivateSeparated: true,
      },
      legacyVisibleHistory: { search: true, readSelectedChunk: true, listedInUi: false },
      specialCalibrationMaterials: { includedInDefaultSearch: false },
    };
  }
}
