import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile, appendFile } from "node:fs/promises";
import path from "node:path";

const EMPTY_STATE = Object.freeze({
  schemaVersion: 1,
  logicalConversationId: null,
  currentThreadId: null,
  activeTurnId: null,
  protocol: { experimentalDynamicTools: true },
});

export class TimelineStore {
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.eventsPath = path.join(rootDir, "timeline.jsonl");
    this.statePath = path.join(rootDir, "state.json");
    this.events = [];
    this.eventIds = new Set();
    this.state = structuredClone(EMPTY_STATE);
    this.writeChain = Promise.resolve();
  }

  async init() {
    await mkdir(this.rootDir, { recursive: true });
    try {
      const text = await readFile(this.eventsPath, "utf8");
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
      this.state = { ...structuredClone(EMPTY_STATE), ...JSON.parse(await readFile(this.statePath, "utf8")) };
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!this.state.logicalConversationId) {
      await this.updateState({ logicalConversationId: randomUUID() });
    }
    return this;
  }

  append(event) {
    if (!event?.id) throw new Error("timeline event requires a stable id");
    if (this.eventIds.has(event.id)) return Promise.resolve(false);
    const record = { at: new Date().toISOString(), ...event };
    this.eventIds.add(record.id);
    this.events.push(record);
    this.writeChain = this.writeChain.then(() =>
      appendFile(this.eventsPath, `${JSON.stringify(record)}\n`, "utf8"),
    );
    return this.writeChain.then(() => true);
  }

  async updateState(patch) {
    this.state = { ...this.state, ...patch };
    const temporary = `${this.statePath}.${process.pid}.tmp`;
    const body = `${JSON.stringify(this.state, null, 2)}\n`;
    this.writeChain = this.writeChain.then(async () => {
      await writeFile(temporary, body, "utf8");
      await rename(temporary, this.statePath);
    });
    await this.writeChain;
    return this.state;
  }

  findByClientMessageId(clientMessageId) {
    return this.events.find(
      (event) => event.type === "user.message" && event.clientMessageId === clientMessageId,
    );
  }

  snapshot() {
    return {
      state: structuredClone(this.state),
      events: structuredClone(this.events),
    };
  }

  async flush() {
    await this.writeChain;
  }
}
