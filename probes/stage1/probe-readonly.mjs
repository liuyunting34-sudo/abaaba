import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const REQUEST_TIMEOUT_MS = 15_000;

class AppServerClient {
  constructor() {
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.child = spawn("codex", ["app-server", "--stdio"], {
      cwd: fixtureCwd,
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
    this.child.on("exit", (code, signal) => {
      const error = new Error(`app-server exited: code=${code} signal=${signal}`);
      for (const { reject, timer } of this.pending.values()) {
        clearTimeout(timer);
        reject(error);
      }
      this.pending.clear();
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
      }
      else pending.resolve(message.result);
    }
  }

  request(method, params) {
    const id = this.nextId++;
    const payload = { id, method };
    if (params !== undefined) payload.params = params;
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(String(id));
        reject(new Error(`timeout waiting for ${method}`));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(String(id), { resolve, reject, timer });
    });
    this.child.stdin.write(`${JSON.stringify(payload)}\n`);
    return promise;
  }

  notify(method, params) {
    const payload = { method };
    if (params !== undefined) payload.params = params;
    this.child.stdin.write(`${JSON.stringify(payload)}\n`);
  }

  close() {
    this.child.stdin.end();
    this.child.kill();
  }
}

function keysOf(value) {
  return value && typeof value === "object" ? Object.keys(value).sort() : [];
}

function summarizeModels(result) {
  const data = Array.isArray(result?.data) ? result.data : [];
  return {
    available: true,
    count: data.length,
    ids: data
      .map((item) => item?.id ?? item?.model ?? item?.slug)
      .filter((value) => typeof value === "string"),
    paginated: Boolean(result?.nextCursor),
  };
}

function summarizeRateLimits(result) {
  return {
    available: true,
    topLevelFields: keysOf(result),
    // Account-specific percentages and reset timestamps are deliberately omitted.
  };
}

function summarizeDiagnostics(result) {
  return {
    available: true,
    topLevelFields: keysOf(result),
    gaugeCount: Array.isArray(result?.gauges) ? result.gauges.length : null,
    // PID, paths, and process details are deliberately omitted.
  };
}

function summarizeThreadList(result) {
  const data = Array.isArray(result?.data) ? result.data : [];
  return {
    available: true,
    countForFixtureCwd: data.length,
    paginated: Boolean(result?.nextCursor),
    // Thread IDs, titles, and content are deliberately omitted.
  };
}

function sanitizeErrorMessage(message) {
  if (typeof message !== "string") return null;
  return message
    .replace(/[A-Za-z]:\\[^\s"']+/g, "<absolute-path>")
    .replace(/\\\\[^\s"']+/g, "<network-path>")
    .slice(0, 300);
}

async function safely(label, operation, summarize) {
  try {
    return summarize(await operation());
  } catch (error) {
    return {
      available: false,
      errorClass: error?.name ?? error?.constructor?.name ?? "Error",
      rpcCode: error?.rpcCode ?? null,
      message: sanitizeErrorMessage(error?.message),
      label,
    };
  }
}

const client = new AppServerClient();
try {
  const initialized = await client.request("initialize", {
    clientInfo: {
      name: "nightg-stage1-readonly-probe",
      version: "0.1.0",
    },
    capabilities: null,
  });
  client.notify("initialized");

  const report = {
    probe: "stage1-readonly-handshake",
    fixtureCwd,
    initialize: {
      available: true,
      responseFields: keysOf(initialized),
    },
    diagnostics: await safely(
      "server/diagnostics",
      () => client.request("server/diagnostics", {}),
      summarizeDiagnostics,
    ),
    models: await safely(
      "model/list",
      () => client.request("model/list", { limit: 100, includeHidden: false }),
      summarizeModels,
    ),
    rateLimits: await safely(
      "account/rateLimits/read",
      () => client.request("account/rateLimits/read"),
      summarizeRateLimits,
    ),
    fixtureThreads: await safely(
      "thread/list",
      () =>
        client.request("thread/list", {
          cwd: fixtureCwd,
          limit: 20,
          useStateDbOnly: true,
        }),
      summarizeThreadList,
    ),
  };

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  client.close();
}
