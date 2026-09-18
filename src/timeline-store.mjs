import { randomUUID } from "node:crypto";
import * as nodeFs from "node:fs/promises";
import path from "node:path";

const EMPTY_STATE = Object.freeze({
  schemaVersion: 4,
  logicalConversationId: null,
  currentLineId: "main",
  currentThreadId: null,
  activeTurnId: null,
  activeClientMessageId: null,
  lines: {},
  transition: null,
  automation: {
    autoHandoffAfterCompaction: false,
    pendingAutoHandoff: null,
  },
  protocol: { experimentalDynamicTools: true },
});

function initialMainLine(currentThreadId = null) {
  return {
    id: "main",
    kind: "main",
    name: "主线",
    status: "active",
    currentThreadId,
    taskStartSequence: 1,
    model: null,
    effort: null,
  };
}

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
        const parsed = JSON.parse(line);
        const event = {
          sequence: parsed.sequence ?? this.events.length + 1,
          ...parsed,
        };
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
      this.state.automation = {
        ...structuredClone(EMPTY_STATE.automation),
        ...(this.state.automation ?? {}),
      };
      this.state.schemaVersion = EMPTY_STATE.schemaVersion;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!this.state.logicalConversationId) {
      await this.updateState({ logicalConversationId: randomUUID() });
    }
    if (!this.state.lines?.main) {
      const main = initialMainLine(this.state.currentThreadId);
      await this.updateState({
        currentLineId: this.state.currentLineId ?? "main",
        lines: { ...(this.state.lines ?? {}), main },
      });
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

    const pending = this.#enqueueWrite(async () => {
      const record = {
        at: new Date().toISOString(),
        sequence: this.events.length + 1,
        ...event,
      };
      await this.fs.appendFile(this.eventsPath, `${JSON.stringify(record)}\n`, "utf8");
      this.eventIds.add(record.id);
      this.events.push(record);
      return true;
    }).finally(() => this.pendingIds.delete(event.id));
    this.pendingIds.set(event.id, pending);
    return pending;
  }

  updateState(patch) {
    if (this.persistenceError) {
      return Promise.reject(new PersistenceUnavailableError(this.persistenceError));
    }
    return this.#enqueueWrite(async () => {
      const resolvedPatch = typeof patch === "function"
        ? patch(structuredClone(this.state))
        : patch;
      const nextState = {
        ...this.state,
        ...(resolvedPatch ?? {}),
        schemaVersion: EMPTY_STATE.schemaVersion,
      };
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

  get nextSequence() {
    return this.events.length + 1;
  }

  get currentLine() {
    return this.state.lines?.[this.state.currentLineId] ?? this.state.lines?.main ?? null;
  }

  eventsForLine(lineId, { includeReplay = false, throughSequence = Infinity } = {}) {
    return this.events.filter((event) => {
      const eventLineId = event.lineId ?? "main";
      if (eventLineId !== lineId || event.sequence > throughSequence) return false;
      if (!includeReplay && event.kind === "context_replay") return false;
      return true;
    });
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
