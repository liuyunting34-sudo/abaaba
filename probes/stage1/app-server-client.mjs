import { spawn } from "node:child_process";

export class AppServerClient {
  constructor({ cwd, requestTimeoutMs = 20_000, onServerRequest = null, disableHooks = true } = {}) {
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.notifications = [];
    this.notificationWaiters = [];
    this.requestTimeoutMs = requestTimeoutMs;
    this.onServerRequest = onServerRequest;
    this.serverRequests = [];
    this.exitError = null;
    this.exitPromise = new Promise((resolve) => {
      this.resolveExit = resolve;
    });
    const args = ["app-server", "--stdio"];
    if (disableHooks) args.push("--disable", "hooks");
    this.child = spawn("codex", args, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });

    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", (chunk) => this.#onData(chunk));
    this.child.stderr.setEncoding("utf8");
    this.child.stderr.on("data", (chunk) => {
      const text = chunk.trim();
      if (text) process.stderr.write(`[app-server] ${text}\n`);
    });
    this.child.stdin.on("error", () => {
      // The exit handler below owns the durable disconnect state.
    });
    this.child.on("exit", (code, signal) => {
      const error = new Error(`app-server exited: code=${code} signal=${signal}`);
      this.exitError = error;
      for (const { reject, timer } of this.pending.values()) {
        clearTimeout(timer);
        reject(error);
      }
      this.pending.clear();
      this.resolveExit({ code, signal });
    });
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
        process.stderr.write("[probe] ignored non-JSON stdout line\n");
        continue;
      }

      if (typeof message.method === "string") {
        if (message.id === undefined || message.id === null) {
          this.notifications.push(message);
          const remaining = [];
          for (const waiter of this.notificationWaiters) {
            if (
              waiter.method === message.method &&
              (!waiter.predicate || waiter.predicate(message.params))
            ) {
              clearTimeout(waiter.timer);
              waiter.resolve(message);
            } else {
              remaining.push(waiter);
            }
          }
          this.notificationWaiters = remaining;
          continue;
        }

        this.serverRequests.push(message);
        Promise.resolve(
          this.onServerRequest
            ? this.onServerRequest(message)
            : Promise.reject(new Error(`unhandled server request ${message.method}`)),
        )
          .then((result) => {
            this.child.stdin.write(`${JSON.stringify({ id: message.id, result })}\n`);
          })
          .catch((error) => {
            this.child.stdin.write(
              `${JSON.stringify({
                id: message.id,
                error: { code: -32603, message: error?.message ?? "client error" },
              })}\n`,
            );
          });
        continue;
      }

      if (message.id === undefined || message.id === null) continue;
      const pending = this.pending.get(String(message.id));
      if (!pending) continue;
      clearTimeout(pending.timer);
      this.pending.delete(String(message.id));
      if (message.error) {
        const error = new Error(message.error.message ?? "JSON-RPC error");
        error.name = "RpcError";
        error.rpcCode = message.error.code;
        error.rpcData = message.error.data;
        pending.reject(error);
      } else {
        pending.resolve(message.result);
      }
    }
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
    this.child.stdin.write(`${JSON.stringify(payload)}\n`);
    return promise;
  }

  waitForExit() {
    return this.exitPromise;
  }

  notify(method, params) {
    const payload = { method };
    if (params !== undefined) payload.params = params;
    this.child.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  waitForNotification(method, { predicate, timeoutMs = 120_000 } = {}) {
    const existing = this.notifications.find(
      (notification) =>
        notification.method === method &&
        (!predicate || predicate(notification.params)),
    );
    if (existing) return Promise.resolve(existing);

    return new Promise((resolve, reject) => {
      const waiter = { method, predicate, resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.notificationWaiters = this.notificationWaiters.filter(
          (candidate) => candidate !== waiter,
        );
        reject(new Error(`timeout waiting for notification ${method}`));
      }, timeoutMs);
      this.notificationWaiters.push(waiter);
    });
  }

  async initialize(name, capabilities = null) {
    const result = await this.request("initialize", {
      clientInfo: { name, version: "0.1.0" },
      capabilities,
    });
    this.notify("initialized");
    return result;
  }

  close() {
    for (const waiter of this.notificationWaiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("app-server client closed"));
    }
    this.notificationWaiters = [];
    this.child.stdin.end();
    this.child.kill();
  }
}

export function threadIdOf(result) {
  return result?.thread?.id ?? result?.thread?.threadId ?? null;
}
