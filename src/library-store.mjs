import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const TEXT_EXTENSIONS = new Set([".md", ".txt", ".json", ".jsonl"]);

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

export class LibraryStore {
  constructor(rootDir, { writeRootDir = null, now = () => new Date() } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.writeRootDir = writeRootDir ? path.resolve(writeRootDir) : null;
    this.now = now;
    this.publicDiaryDir = path.join(this.rootDir, "public-diaries");
    this.legacyHistoryDir = path.join(this.rootDir, "legacy-visible-history");
    this.diaryDates = [];
    this.legacyChunks = [];
    this.legacyById = new Map();
    this.writingOperations = [];
  }

  async init() {
    await this.refresh();
    return this;
  }

  async refresh() {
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
      profileKind: "stage6_fixture",
      publicDiary: { read: true, write: false, privateVisible: false },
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
