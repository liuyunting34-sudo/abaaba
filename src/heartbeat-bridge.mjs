import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

async function atomicJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, filePath);
}

export class HeartbeatBridge {
  constructor(rootDir, { now = () => new Date(), trigger } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.configPath = path.join(this.rootDir, "config.json");
    this.statePath = path.join(this.rootDir, "state.json");
    this.now = now;
    this.trigger = trigger;
    this.config = null;
    this.state = { lastDueKey: null, lastResult: null };
  }

  async init() {
    await mkdir(this.rootDir, { recursive: true });
    try {
      this.config = JSON.parse(await readFile(this.configPath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      this.config = {
        schemaVersion: 1,
        enabled: false,
        dueAt: null,
        prompt: "这是 W7 sandbox heartbeat 的显式测试触发。请只在当前逻辑主框内自由决定是否行动。",
      };
      await atomicJson(this.configPath, this.config);
    }
    try {
      this.state = JSON.parse(await readFile(this.statePath, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await atomicJson(this.statePath, this.state);
    }
    this.#validateConfig();
    return this;
  }

  #validateConfig() {
    if (
      this.config?.schemaVersion !== 1 ||
      typeof this.config.enabled !== "boolean" ||
      (this.config.dueAt !== null && Number.isNaN(Date.parse(this.config.dueAt))) ||
      typeof this.config.prompt !== "string" ||
      !this.config.prompt.trim()
    ) {
      throw new Error("W7 heartbeat sandbox config is invalid");
    }
  }

  async setTestConfig(config) {
    this.config = { schemaVersion: 1, ...config };
    this.#validateConfig();
    await atomicJson(this.configPath, this.config);
    return this.status();
  }

  async triggerDue({ at = this.now(), force = false } = {}) {
    this.#validateConfig();
    if (!this.config.enabled) return { triggered: false, reason: "disabled" };
    const due = this.config.dueAt ? new Date(this.config.dueAt) : null;
    if (!force && !due) return { triggered: false, reason: "not-scheduled" };
    if (!force && at.valueOf() < due.valueOf()) return { triggered: false, reason: "not-due" };
    const dueKey = force ? `explicit:${at.toISOString()}` : `due:${due.toISOString()}`;
    if (!force && this.state.lastDueKey === dueKey) return { triggered: false, reason: "already-triggered" };
    if (typeof this.trigger !== "function") throw new Error("W7 heartbeat bridge has no runtime target");
    const result = await this.trigger({ prompt: this.config.prompt, dueKey, at: at.toISOString() });
    this.state = { lastDueKey: dueKey, lastResult: result, updatedAt: this.now().toISOString() };
    await atomicJson(this.statePath, this.state);
    return result;
  }

  status() {
    return {
      provider: "w7_sandbox_explicit_clock",
      enabled: this.config.enabled,
      dueAt: this.config.dueAt,
      realSchedulerRunning: false,
      targetPolicy: "existing-current-main-thread-only",
      lastResult: this.state.lastResult,
    };
  }
}
