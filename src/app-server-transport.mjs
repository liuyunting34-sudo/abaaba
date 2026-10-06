import { EventEmitter } from "node:events";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";

export class RpcError extends Error {
  constructor(message, { code = null, data = null } = {}) {
    super(message);
    this.name = "RpcError";
    this.code = code;
    this.data = data;
  }
}

export class AppServerClosedError extends Error {
  constructor() {
    super("app-server transport closed by the client");
    this.name = "AppServerClosedError";
    this.deliveryUncertain = true;
  }
}

export function appServerArgs({ disableHooks = true, configOverrides = {} } = {}) {
  const args = ["app-server", "--stdio"];
  if (disableHooks) args.push("--disable", "hooks");
  for (const [key, value] of Object.entries(configOverrides)) args.push("-c", `${key}=${JSON.stringify(value)}`);
  return args;
}

export class AppServerTransport extends EventEmitter {
  constructor({ cwd, command = "codex", requestTimeoutMs = 120_000, disableHooks = true, configOverrides = {} } = {}) {
    super();
    this.cwd = cwd;
    this.command = command;
    this.requestTimeoutMs = requestTimeoutMs;
    this.disableHooks = disableHooks;
    this.configOverrides = structuredClone(configOverrides);
    this.sessionId = randomUUID();
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.child = null;
    this.ready = false;
    this.exitError = null;
    this.closing = false;
  }

  async start() {
    if (this.child) return;
    this.child = spawn(this.command, appServerArgs({ disableHooks: this.disableHooks, configOverrides: this.configOverrides }), {
      cwd: this.cwd,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk) => this.#onData(chunk));
    this.child.stderr.setEncoding("utf8");
    this.child.stderr.on("data", (chunk) => {
      const message = chunk.trim();
      if (message) this.emit("diagnostic", { level: "stderr", message });
    });
    this.child.stdin.on("error", () => {});
    this.child.on("exit", (code, signal) => this.#onExit(code, signal));

    const initialized = await this.request("initialize", {
      clientInfo: { name: "nightg-local-chat", version: "0.2.0" },
      capabilities: { experimentalApi: true },
    });
    if (!initialized || typeof initialized !== "object") {
      throw new Error("app-server initialize returned an incompatible response");
    }
    this.notify("initialized");
    this.ready = true;
    this.emit("ready", initialized);
  }

  #onData(chunk) {
    this.buffer += chunk;
    while (true) {
      const newline = this.buffer.indexOf("\n");
      if (newline < 0) return;
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (!line) continue;

      let message;
      try {
        message = JSON.parse(line);
      } catch {
        this.emit("protocolError", new Error("app-server emitted non-JSON stdout"));
        continue;
      }

      if (typeof message.method === "string") {
        if (message.id === undefined || message.id === null) {
          this.emit("notification", message);
        } else {
          this.emit("serverRequest", message, {
            resolve: (result) => this.#send({ id: message.id, result }),
            reject: (error) =>
              this.#send({
                id: message.id,
                error: { code: -32603, message: error?.message ?? "client error" },
              }),
          });
        }
        continue;
      }

      if (message.id === undefined || message.id === null) continue;
      const key = String(message.id);
      const pending = this.pending.get(key);
      if (!pending) continue;
      clearTimeout(pending.timer);
      this.pending.delete(key);
      if (message.error) {
        pending.reject(
          new RpcError(message.error.message ?? "JSON-RPC error", {
            code: message.error.code,
            data: message.error.data,
          }),
        );
      } else {
        pending.resolve(message.result);
      }
    }
  }

  #onExit(code, signal) {
    this.ready = false;
    if (this.closing) return;
    this.exitError = new Error(`app-server exited: code=${code} signal=${signal}`);
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(this.exitError);
    }
    this.pending.clear();
    this.emit("disconnect", this.exitError);
  }

  #send(payload) {
    if (!this.child || this.exitError) {
      throw this.exitError ?? new Error("app-server is not running");
    }
    this.child.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  request(method, params) {
    if (this.exitError) return Promise.reject(this.exitError);
    const id = this.nextId++;
    const payload = { id, method };
    if (params !== undefined) payload.params = params;
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(String(id));
        reject(new Error(`timeout waiting for ${method}`));
      }, this.requestTimeoutMs);
      this.pending.set(String(id), { resolve, reject, timer });
    });
    try {
      this.#send(payload);
    } catch (error) {
      const pending = this.pending.get(String(id));
      if (pending) clearTimeout(pending.timer);
      this.pending.delete(String(id));
      return Promise.reject(error);
    }
    return promise;
  }

  notify(method, params) {
    const payload = { method };
    if (params !== undefined) payload.params = params;
    this.#send(payload);
  }

  close() {
    if (!this.child) return;
    this.closing = true;
    const error = new AppServerClosedError();
    this.exitError = error;
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.pending.clear();
    this.child.stdin.end();
    this.child.kill();
    this.child = null;
    this.ready = false;
  }
}

export function threadIdOf(result) {
  return result?.thread?.id ?? result?.thread?.threadId ?? null;
}

export function turnIdOf(result) {
  return result?.turn?.id ?? result?.turn?.turnId ?? null;
}
