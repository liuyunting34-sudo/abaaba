import { EventEmitter } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { AppServerTransport, threadIdOf, turnIdOf } from "./app-server-transport.mjs";

const SYNTHETIC_TOOL = {
  type: "function",
  name: "stage2_fixed_marker",
  description:
    "Return a fixed Stage 2 marker. This synthetic tool has no file, network, or external side effects.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 20);
}

function visibleItem(item) {
  if (!item || typeof item !== "object") return { type: "unknown" };
  const result = { type: item.type ?? "unknown", id: item.id ?? null };
  if (item.type === "dynamicToolCall") {
    Object.assign(result, {
      tool: item.tool,
      status: item.status,
      success: item.success,
    });
  }
  if (item.type === "commandExecution") {
    Object.assign(result, { command: item.command, status: item.status, exitCode: item.exitCode });
  }
  if (item.type === "fileChange") Object.assign(result, { status: item.status, changes: item.changes });
  return result;
}

function approvalSummary(message) {
  const params = message.params ?? {};
  return {
    method: message.method,
    command: params.command ?? null,
    cwd: params.cwd ?? null,
    reason: params.reason ?? null,
    availableDecisions: params.availableDecisions ?? null,
    threadId: params.threadId ?? null,
    turnId: params.turnId ?? null,
    itemId: params.itemId ?? null,
  };
}

export class ChatService extends EventEmitter {
  constructor({ store, attachmentStore, workspaceDir, model = "gpt-5.5", effort = "low", transportFactory } = {}) {
    super();
    this.store = store;
    this.attachmentStore = attachmentStore;
    this.workspaceDir = path.resolve(workspaceDir);
    this.model = model;
    this.effort = effort;
    this.transportFactory = transportFactory ?? ((options) => new AppServerTransport(options));
    this.transport = null;
    this.pendingApprovals = new Map();
    this.deltaOrdinals = new Map();
    this.closing = false;
    this.sendChain = Promise.resolve();
    this.pendingTasks = new Set();
  }

  async init() {
    this.transport = this.transportFactory({ cwd: this.workspaceDir });
    this.transport.on("notification", (message) => {
      if (!this.closing) this.#track(this.#handleNotification(message));
    });
    this.transport.on("serverRequest", (message, response) => {
      if (this.closing) response.reject(new Error("chat service is closing"));
      else this.#track(this.#handleServerRequest(message, response), response);
    });
    this.transport.on("protocolError", (error) => {
      if (!this.closing) this.#track(this.#recordInternalError(error));
    });
    this.transport.on("disconnect", (error) => {
      if (!this.closing) this.#track(this.#recordInternalError(error, "app-server.disconnect"));
    });
    this.transport.on("diagnostic", (diagnostic) => this.emit("diagnostic", diagnostic));
    await this.transport.start();

    const threadId = this.store.state.currentThreadId;
    if (threadId) {
      try {
        await this.transport.request("thread/resume", { threadId });
        const read = await this.transport.request("thread/read", { threadId, includeTurns: true });
        if (this.store.state.activeTurnId) {
          const active = read?.thread?.turns?.find((turn) => turn.id === this.store.state.activeTurnId);
          if (!active || active.status !== "inProgress") {
            await this.store.updateState({ activeTurnId: null });
          } else {
            await this.#record({
              id: `recovery:${threadId}:${active.id}`,
              type: "error",
              threadId,
              turnId: active.id,
              message: "The previous backend stopped while this turn was active. The turn was not resubmitted.",
              recoverable: true,
            });
            await this.store.updateState({ activeTurnId: null });
          }
        }
      } catch (error) {
        await this.#record({
          id: `resume-error:${threadId}:${digest(error.message)}`,
          type: "error",
          threadId,
          message: `Unable to resume the persisted task: ${error.message}`,
          recoverable: false,
        });
        throw error;
      }
    }
    return this;
  }

  async #ensureThread() {
    if (this.store.state.currentThreadId) return this.store.state.currentThreadId;
    const started = await this.transport.request("thread/start", {
      cwd: this.workspaceDir,
      ephemeral: false,
      model: this.model,
      approvalPolicy: "untrusted",
      sandbox: "read-only",
      dynamicTools: [SYNTHETIC_TOOL],
    });
    const threadId = threadIdOf(started);
    if (!threadId) throw new Error("thread/start returned no thread id");
    await this.store.updateState({ currentThreadId: threadId });
    await this.#record({ id: `thread:${threadId}:mapped`, type: "thread.mapped", threadId });
    return threadId;
  }

  sendMessage(payload = {}) {
    const operation = this.sendChain.then(() => this.#sendMessage(payload));
    this.sendChain = operation.catch(() => {});
    return operation;
  }

  async #sendMessage({ text = "", attachmentIds = [], clientMessageId = randomUUID() } = {}) {
    text = String(text).trim();
    if (!text && !attachmentIds.length) throw new Error("message is empty");
    const previous = this.store.findByClientMessageId(clientMessageId);
    if (previous) return { duplicate: true, event: previous };
    if (this.store.state.activeTurnId) throw new Error("a turn is already active");

    const attachments = this.attachmentStore.getMany(attachmentIds);
    if (attachments.length !== attachmentIds.length) throw new Error("one or more attachments do not exist");
    const threadId = await this.#ensureThread();
    const userEvent = {
      id: `user:${clientMessageId}`,
      type: "user.message",
      clientMessageId,
      threadId,
      text,
      attachments: attachments.map(({ id, name, mimeType, size }) => ({ id, name, mimeType, size })),
    };
    await this.#record(userEvent);

    const input = [];
    if (text) input.push({ type: "text", text, text_elements: [] });
    input.push(...attachments.map((entry) => this.attachmentStore.toUserInput(entry)));
    try {
      const started = await this.transport.request("turn/start", {
        threadId,
        clientUserMessageId: clientMessageId,
        cwd: this.workspaceDir,
        model: this.model,
        effort: this.effort,
        approvalPolicy: "untrusted",
        input,
      });
      const turnId = turnIdOf(started);
      if (!turnId) throw new Error("turn/start returned no turn id");
      await this.store.updateState({ activeTurnId: turnId });
      await this.#record({ id: `turn:${turnId}:accepted`, type: "turn.accepted", threadId, turnId });
      return { duplicate: false, threadId, turnId, clientMessageId };
    } catch (error) {
      await this.#record({
        id: `turn-start-error:${clientMessageId}`,
        type: "error",
        threadId,
        message: error.message,
        recoverable: true,
      });
      throw error;
    }
  }

  async #handleNotification(message) {
    const { method, params = {} } = message;
    const threadId = params.threadId ?? this.store.state.currentThreadId;
    const turnId = params.turnId ?? params.turn?.id ?? null;
    if (threadId && this.store.state.currentThreadId && threadId !== this.store.state.currentThreadId) return;

    if (method === "item/agentMessage/delta") {
      const key = `${threadId}:${turnId}:${params.itemId}:delta`;
      const ordinal = (this.deltaOrdinals.get(key) ?? 0) + 1;
      this.deltaOrdinals.set(key, ordinal);
      await this.#record({
        id: `delta:${this.transport.sessionId}:${key}:${ordinal}`,
        type: "assistant.delta",
        threadId,
        turnId,
        itemId: params.itemId,
        ordinal,
        delta: params.delta ?? "",
      });
      return;
    }

    if (method === "item/started" || method === "item/completed") {
      const phase = method.endsWith("started") ? "started" : "completed";
      const item = visibleItem(params.item);
      await this.#record({
        id: `item:${threadId}:${turnId}:${item.id ?? digest(params.item)}:${phase}`,
        type: `item.${phase}`,
        threadId,
        turnId,
        item,
      });
      return;
    }

    if (method === "turn/completed") {
      if (this.store.state.activeTurnId === turnId) await this.store.updateState({ activeTurnId: null });
      await this.#record({
        id: `turn:${threadId}:${turnId}:completed`,
        type: "turn.completed",
        threadId,
        turnId,
        status: params.turn?.status ?? "completed",
        error: params.turn?.error ?? null,
      });
      return;
    }

    if (method === "error") {
      await this.#record({
        id: `error:${threadId}:${turnId}:${digest(params)}`,
        type: "error",
        threadId,
        turnId,
        message: params.error?.message ?? "Unknown app-server error",
        willRetry: Boolean(params.willRetry),
        recoverable: Boolean(params.willRetry),
      });
      return;
    }

    if (method === "warning" || method === "deprecationNotice" || method === "configWarning") {
      await this.#record({
        id: `notice:${method}:${digest(params)}`,
        type: "notice",
        level: method,
        message: params.message ?? params.summary ?? JSON.stringify(params),
      });
    }
  }

  async #handleServerRequest(message, response) {
    if (message.method === "item/tool/call") {
      const { tool, callId, threadId, turnId } = message.params ?? {};
      const eventId = `tool:${threadId}:${turnId}:${callId}`;
      await this.#record({ id: `${eventId}:requested`, type: "tool.requested", threadId, turnId, tool });
      if (tool !== SYNTHETIC_TOOL.name) {
        const error = new Error(`dynamic tool is not registered: ${tool}`);
        await this.#record({ id: `${eventId}:failed`, type: "tool.failed", threadId, turnId, tool, message: error.message });
        response.reject(error);
        return;
      }
      const result = {
        success: true,
        contentItems: [{ type: "inputText", text: "STAGE2_DYNAMIC_TOOL_RESULT" }],
      };
      response.resolve(result);
      await this.#record({ id: `${eventId}:resolved`, type: "tool.resolved", threadId, turnId, tool, success: true });
      return;
    }

    const approvalMethods = new Set([
      "item/commandExecution/requestApproval",
      "item/fileChange/requestApproval",
      "execCommandApproval",
      "applyPatchApproval",
    ]);
    if (approvalMethods.has(message.method)) {
      const approvalId = `approval:${this.transport.sessionId}:${message.id}`;
      this.pendingApprovals.set(approvalId, { message, response });
      await this.#record({ id: approvalId, type: "approval.requested", approvalId, ...approvalSummary(message) });
      return;
    }

    const error = new Error(`unsupported app-server request: ${message.method}`);
    await this.#record({ id: `request-error:${this.transport.sessionId}:${message.id}`, type: "error", message: error.message, recoverable: false });
    response.reject(error);
  }

  async resolveApproval(approvalId, decision) {
    const pending = this.pendingApprovals.get(approvalId);
    if (!pending) throw new Error("approval is no longer pending");
    if (!new Set(["accept", "decline"]).has(decision)) throw new Error("invalid approval decision");
    const legacy = pending.message.method === "execCommandApproval" || pending.message.method === "applyPatchApproval";
    const result = legacy
      ? { decision: decision === "accept" ? "approved" : { denied: { rejection: "Declined by user" } } }
      : { decision };
    pending.response.resolve(result);
    this.pendingApprovals.delete(approvalId);
    await this.#record({ id: `${approvalId}:resolved`, type: "approval.resolved", approvalId, decision });
    return { approvalId, decision };
  }

  async #record(event) {
    const appended = await this.store.append(event);
    if (appended) this.emit("event", event);
    return appended;
  }

  async #recordInternalError(error, kind = "adapter.error") {
    await this.#record({
      id: `${kind}:${this.transport?.sessionId ?? "none"}:${digest(error?.message ?? error)}`,
      type: "error",
      message: error?.message ?? String(error),
      recoverable: false,
    });
  }

  #track(promise, response = null) {
    const task = Promise.resolve(promise)
      .catch(async (error) => {
        if (response) response.reject(error);
        else if (!this.closing) {
          try {
            await this.#recordInternalError(error);
          } catch {
            // A failed error-recording path must not create an unhandled loop.
          }
        }
      })
      .finally(() => this.pendingTasks.delete(task));
    this.pendingTasks.add(task);
    return task;
  }

  async close() {
    this.closing = true;
    this.transport?.close();
    await this.sendChain.catch(() => {});
    while (this.pendingTasks.size) {
      await Promise.allSettled([...this.pendingTasks]);
    }
    await this.store.flush();
  }
}
