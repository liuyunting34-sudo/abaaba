import { randomUUID } from "node:crypto";
import * as nodeFs from "node:fs/promises";
import path from "node:path";

const EMPTY_STATE = Object.freeze({
  schemaVersion: 2,
  logicalConversationId: null,
  currentThreadId: null,
  activeTurnId: null,
  activeClientMessageId: null,
  protocol: { experimentalDynamicTools: true },
});

export class PersistenceUnavailableError extends Error {
  constructor(cause) {
    super(`timeline persistence is unavailable: ${cause?.message ?? cause}`);
    this.name = "PersistenceUnavailableError";
    this.cause = cause;
  }
}

export class TimelineStore {
  constructor(rootDir, { fs = nodeFs } = {}) {
    this.rootDir = rootDir;
    this.fs = fs;
    this.eventsPath = path.join(rootDir, "timeline.jsonl");
    this.statePath = path.join(rootDir, "state.json");
    this.events = [];
    this.eventIds = new Set();
    this.pendingIds = new Map();
    this.state = structuredClone(EMPTY_STATE);
    this.writeChain = Promise.resolve();
    this.persistenceError = null;
  }

  async init() {
    await this.fs.mkdir(this.rootDir, { recursive: true });
    try {
      const text = await this.fs.readFile(this.eventsPath, "utf8");
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (!event?.id || this.eventIds.has(event.id)) continue;
        this.eventIds.add(event.id);
        this.events.push(event);
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    try {
      this.state = {
        ...structuredClone(EMPTY_STATE),
        ...JSON.parse(await this.fs.readFile(this.statePath, "utf8")),
      };
      this.state.schemaVersion = EMPTY_STATE.schemaVersion;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!this.state.logicalConversationId) {
      await this.updateState({ logicalConversationId: randomUUID() });
    }
    return this;
  }

  #enqueueWrite(operation) {
    const queued = this.writeChain.then(async () => {
      if (this.persistenceError) throw new PersistenceUnavailableError(this.persistenceError);
      return operation();
    });
    this.writeChain = queued.catch((error) => {
      if (!this.persistenceError) this.persistenceError = error;
    });
    return queued;
  }

  append(event) {
    if (!event?.id) throw new Error("timeline event requires a stable id");
    if (this.eventIds.has(event.id)) return Promise.resolve(false);
    if (this.pendingIds.has(event.id)) {
      return this.pendingIds.get(event.id).then(() => false);
    }
    if (this.persistenceError) {
      return Promise.reject(new PersistenceUnavailableError(this.persistenceError));
    }

    const record = { at: new Date().toISOString(), ...event };
    const pending = this.#enqueueWrite(async () => {
      await this.fs.appendFile(this.eventsPath, `${JSON.stringify(record)}\n`, "utf8");
      this.eventIds.add(record.id);
      this.events.push(record);
      return true;
    }).finally(() => this.pendingIds.delete(record.id));
    this.pendingIds.set(record.id, pending);
    return pending;
  }

  updateState(patch) {
    if (this.persistenceError) {
      return Promise.reject(new PersistenceUnavailableError(this.persistenceError));
    }
    return this.#enqueueWrite(async () => {
      const nextState = { ...this.state, ...patch, schemaVersion: EMPTY_STATE.schemaVersion };
      const temporary = `${this.statePath}.${process.pid}.${randomUUID()}.tmp`;
      const body = `${JSON.stringify(nextState, null, 2)}\n`;
      await this.fs.writeFile(temporary, body, "utf8");
      await this.fs.rename(temporary, this.statePath);
      this.state = nextState;
      return structuredClone(this.state);
    });
  }

  findByClientMessageId(clientMessageId) {
    return this.events.find(
      (event) => event.type === "user.message" && event.clientMessageId === clientMessageId,
    );
  }

  deliveryFor(clientMessageId) {
    return this.events.findLast(
      (event) => event.type === "message.delivery" && event.clientMessageId === clientMessageId,
    );
  }

  deliveryForTurn(turnId) {
    return this.events.findLast(
      (event) => event.type === "message.delivery" && event.turnId === turnId,
    );
  }

  hasTerminalEvent(turnId) {
    return this.events.some(
      (event) => event.type === "turn.completed" && event.turnId === turnId,
    );
  }

  snapshot() {
    return {
      state: structuredClone(this.state),
      events: structuredClone(this.events),
      persistence: {
        healthy: !this.persistenceError,
        error: this.persistenceError?.message ?? null,
      },
    };
  }

  async flush() {
    await this.writeChain;
    if (this.persistenceError) throw new PersistenceUnavailableError(this.persistenceError);
  }
}
