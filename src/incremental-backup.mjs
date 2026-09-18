import { createHash, randomUUID } from "node:crypto";
import * as nodeFs from "node:fs/promises";
import path from "node:path";

async function atomicJson(fs, filePath, value) {
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rename(temporary, filePath);
}

async function exists(fs, filePath) {
  try {
    await fs.stat(filePath);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function readJson(fs, filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

function safeConversationId(value) {
  const normalized = String(value ?? "");
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(normalized)) throw new Error("invalid backup conversation id");
  return normalized;
}

async function sha256(fs, filePath) {
  return createHash("sha256").update(await fs.readFile(filePath)).digest("hex");
}

export class IncrementalBackupService {
  constructor(rootDir, { fs = nodeFs } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.fs = fs;
    this.writeChain = Promise.resolve();
    this.lastResult = null;
    this.lastError = null;
  }

  schedule(context) {
    const operation = this.writeChain.then(() => this.backup(context));
    this.writeChain = operation.catch((error) => {
      this.lastError = error;
    });
    return operation;
  }

  async backup({ store, attachmentStore, libraryStore = null }) {
    await store.flush();
    const conversationId = safeConversationId(store.state.logicalConversationId);
    const target = path.join(this.rootDir, conversationId);
    const attachmentDir = path.join(target, "attachments");
    await this.fs.mkdir(attachmentDir, { recursive: true });

    const checkpointPath = path.join(target, "checkpoint.json");
    const checkpoint = await readJson(this.fs, checkpointPath, {
      schemaVersion: 1,
      lastSequence: 0,
      attachmentHashes: [],
      writingOperationFingerprints: [],
    });
    const newEvents = store.events.filter((event) => event.sequence > checkpoint.lastSequence);
    const timelinePath = path.join(target, "timeline.jsonl");
    if (!await exists(this.fs, timelinePath)) await this.fs.writeFile(timelinePath, "", { flag: "wx" });
    if (newEvents.length) {
      await this.fs.appendFile(
        timelinePath,
        newEvents.map((event) => JSON.stringify(event)).join("\n") + "\n",
        "utf8",
      );
    }

    const knownHashes = new Set(checkpoint.attachmentHashes ?? []);
    const attachmentIndex = [];
    let addedAttachments = 0;
    for (const entry of attachmentStore?.items?.values?.() ?? []) {
      const blobName = `${entry.sha256}.blob`;
      const destination = path.join(attachmentDir, blobName);
      if (!knownHashes.has(entry.sha256) || !await exists(this.fs, destination)) {
        await this.fs.copyFile(entry.path, destination);
        if (await sha256(this.fs, destination) !== entry.sha256) throw new Error("attachment backup hash mismatch");
        knownHashes.add(entry.sha256);
        addedAttachments += 1;
      }
      attachmentIndex.push({
        id: entry.id,
        name: entry.name,
        mimeType: entry.mimeType,
        size: entry.size,
        sha256: entry.sha256,
        createdAt: entry.createdAt,
        blob: `attachments/${blobName}`,
      });
    }

    await atomicJson(this.fs, path.join(target, "state.json"), store.state);
    await atomicJson(this.fs, path.join(target, "attachments.json"), attachmentIndex);
    const knownWriting = new Set(checkpoint.writingOperationFingerprints ?? []);
    const newWriting = (libraryStore?.backupRecords?.() ?? []).filter(
      (entry) => entry.fingerprint && !knownWriting.has(entry.fingerprint),
    );
    if (newWriting.length) {
      await this.fs.appendFile(
        path.join(target, "continuity-operations.jsonl"),
        newWriting.map((entry) => JSON.stringify(entry)).join("\n") + "\n",
        "utf8",
      );
      for (const entry of newWriting) knownWriting.add(entry.fingerprint);
    }
    const nextCheckpoint = {
      schemaVersion: 1,
      conversationId,
      lastSequence: store.events.at(-1)?.sequence ?? checkpoint.lastSequence,
      attachmentHashes: [...knownHashes].sort(),
      writingOperationFingerprints: [...knownWriting].sort(),
      backedUpAt: new Date().toISOString(),
    };
    await atomicJson(this.fs, checkpointPath, nextCheckpoint);
    this.lastResult = {
      conversationId,
      addedEvents: newEvents.length,
      addedAttachments,
      addedContinuityOperations: newWriting.length,
      lastSequence: nextCheckpoint.lastSequence,
      backedUpAt: nextCheckpoint.backedUpAt,
    };
    this.lastError = null;
    return this.lastResult;
  }

  async restore(conversationId, destinationDir) {
    const normalizedId = safeConversationId(conversationId);
    const source = path.join(this.rootDir, normalizedId);
    const destination = path.resolve(destinationDir);
    await this.fs.mkdir(destination, { recursive: true });
    if ((await this.fs.readdir(destination)).length) throw new Error("restore destination must be empty");

    const checkpoint = await readJson(this.fs, path.join(source, "checkpoint.json"), null);
    if (!checkpoint) throw new Error("backup checkpoint does not exist");
    const timeline = await this.fs.readFile(path.join(source, "timeline.jsonl"), "utf8");
    const events = timeline.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
    if ((events.at(-1)?.sequence ?? 0) !== checkpoint.lastSequence) {
      throw new Error("backup timeline does not match its checkpoint");
    }
    await this.fs.writeFile(path.join(destination, "timeline.jsonl"), timeline, "utf8");
    await this.fs.copyFile(path.join(source, "state.json"), path.join(destination, "state.json"));

    const attachments = await readJson(this.fs, path.join(source, "attachments.json"), []);
    if (attachments.length) await this.fs.mkdir(path.join(destination, "attachments"), { recursive: true });
    const restoredIndex = [];
    for (const entry of attachments) {
      const sourceBlob = path.join(source, entry.blob);
      const destinationBlob = path.join(destination, "attachments", `${entry.sha256}.blob`);
      await this.fs.copyFile(sourceBlob, destinationBlob);
      if (await sha256(this.fs, destinationBlob) !== entry.sha256) throw new Error("restored attachment hash mismatch");
      const { blob: ignoredBlob, ...metadata } = entry;
      restoredIndex.push({ ...metadata, path: destinationBlob });
    }
    if (attachments.length) {
      await atomicJson(this.fs, path.join(destination, "attachments", "attachments.json"), restoredIndex);
    }
    let continuityOperations = [];
    try {
      continuityOperations = (await this.fs.readFile(path.join(source, "continuity-operations.jsonl"), "utf8"))
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (continuityOperations.length) {
      const operationsDir = path.join(destination, "stage6-library-overlay", "operations");
      await this.fs.mkdir(operationsDir, { recursive: true });
      for (const entry of continuityOperations) {
        const operationId = createHash("sha256").update(String(entry.idempotencyKey)).digest("hex");
        await atomicJson(this.fs, path.join(operationsDir, `${operationId}.json`), entry);
      }
    }
    return {
      conversationId: normalizedId,
      eventCount: events.length,
      attachmentCount: attachments.length,
      continuityOperationCount: continuityOperations.length,
      lastSequence: checkpoint.lastSequence,
    };
  }

  status() {
    return {
      lastResult: this.lastResult,
      lastError: this.lastError?.message ?? null,
    };
  }

  async flush() {
    await this.writeChain;
    if (this.lastError) throw this.lastError;
  }
}
