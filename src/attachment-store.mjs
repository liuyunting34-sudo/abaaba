import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

function safeExtension(name) {
  const extension = path.extname(String(name ?? "")).slice(0, 16);
  return /^\.[a-z0-9._-]+$/i.test(extension) ? extension : "";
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
    const filePath = path.resolve(this.rootDir, `${id}${safeExtension(name)}`);
    if (!filePath.startsWith(path.resolve(this.rootDir) + path.sep)) {
      throw new Error("invalid attachment path");
    }
    await writeFile(filePath, bytes, { flag: "wx" });
    const entry = {
      id,
      name: path.basename(name),
      mimeType,
      size: bytes.length,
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
    if (entry.mimeType.startsWith("audio/")) return { type: "localAudio", path: entry.path };
    return { type: "mention", name: entry.name, path: entry.path };
  }

  async flushIndex() {
    const temporary = `${this.indexPath}.${process.pid}.${randomUUID()}.tmp`;
    await writeFile(temporary, `${JSON.stringify([...this.items.values()], null, 2)}\n`, "utf8");
    await rename(temporary, this.indexPath);
  }
}
