import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const DEFAULT_TEXT_CHUNK = 12_000;
const MAX_TEXT_CHUNK = 40_000;

function isTextReadable(mimeType) {
  return mimeType.startsWith("text/") || new Set([
    "application/json",
    "application/ld+json",
    "application/xml",
    "application/javascript",
    "application/x-javascript",
  ]).has(mimeType);
}

export class AttachmentStore {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.indexPath = path.join(rootDir, "attachments.json");
    this.items = new Map();
  }

  async init() {
    await mkdir(this.rootDir, { recursive: true });
    try {
      const entries = JSON.parse(await readFile(this.indexPath, "utf8"));
      for (const entry of entries) this.items.set(entry.id, entry);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    return this;
  }

  async save({ name, mimeType, dataBase64 }) {
    if (!name || !mimeType || !dataBase64) throw new Error("attachment fields are incomplete");
    const bytes = Buffer.from(dataBase64, "base64");
    if (!bytes.length) throw new Error("attachment is empty");
    if (bytes.length > MAX_ATTACHMENT_BYTES) throw new Error("attachment exceeds 20 MiB");
    const id = randomUUID();
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const filePath = path.resolve(this.rootDir, `${sha256}.blob`);
    if (!filePath.startsWith(path.resolve(this.rootDir) + path.sep)) {
      throw new Error("invalid attachment path");
    }
    try {
      await writeFile(filePath, bytes, { flag: "wx" });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const entry = {
      id,
      name: path.basename(name),
      mimeType,
      size: bytes.length,
      sha256,
      path: filePath,
      createdAt: new Date().toISOString(),
    };
    this.items.set(id, entry);
    try {
      await this.flushIndex();
    } catch (error) {
      // Do not advertise an attachment that was never durably indexed. The
      // payload file may remain as an unreferenced recovery artifact, but it
      // cannot leak into message or handoff history through this store.
      this.items.delete(id);
      throw error;
    }
    return entry;
  }

  getMany(ids = []) {
    return ids.map((id) => this.items.get(id)).filter(Boolean);
  }

  get(id) {
    return this.items.get(id) ?? null;
  }

  toUserInput(entry) {
    if (entry.mimeType.startsWith("image/")) return { type: "localImage", path: entry.path };
    return { type: "text", text: this.referenceText(entry), text_elements: [] };
  }

  referenceText(entry) {
    return `<local_attachment>${JSON.stringify({
      id: entry.id,
      name: entry.name,
      mimeType: entry.mimeType,
      size: entry.size,
    })}</local_attachment>`;
  }

  async readTextChunk(id, { offset = 0, maxChars = DEFAULT_TEXT_CHUNK } = {}) {
    const entry = this.get(id);
    if (!entry) throw new Error("attachment does not exist");
    if (!isTextReadable(entry.mimeType)) {
      throw new Error(`attachment type is not text-readable yet: ${entry.mimeType}`);
    }
    offset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    maxChars = Number.isInteger(maxChars)
      ? Math.min(Math.max(maxChars, 1), MAX_TEXT_CHUNK)
      : DEFAULT_TEXT_CHUNK;
    const text = (await readFile(entry.path)).toString("utf8");
    const content = text.slice(offset, offset + maxChars);
    const nextOffset = offset + content.length < text.length ? offset + content.length : null;
    return {
      attachment: { id: entry.id, name: entry.name, mimeType: entry.mimeType, size: entry.size },
      offset,
      nextOffset,
      content,
    };
  }

  async flushIndex() {
    const temporary = `${this.indexPath}.${process.pid}.${randomUUID()}.tmp`;
    await writeFile(temporary, `${JSON.stringify([...this.items.values()], null, 2)}\n`, "utf8");
    await rename(temporary, this.indexPath);
  }
}
