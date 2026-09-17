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

async function settleWithin(promise, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve(promise).then(
        (value) => ({ status: "fulfilled", value }),
        (error) => ({ status: "rejected", error }),
      ),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve({ status: "timeout" }), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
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
  constructor({
    store,
    attachmentStore,
    workspaceDir,
    model = "gpt-5.5",
    effort = "low",
    transportFactory,
    faultInjector = null,
  } = {}) {
    super();
    this.store = store;
    this.attachmentStore = attachmentStore;
    this.workspaceDir = path.resolve(workspaceDir);
    this.model = model;
    this.effort = effort;
    this.transportFactory = transportFactory ?? ((options) => new AppServerTransport(options));
    this.faultInjector = faultInjector;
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
      const notifiedTurnId = message.params?.turnId ?? message.params?.turn?.id ?? null;
      const closingActiveTerminal =
        message.method === "turn/completed" &&
        notifiedTurnId === this.store.state.activeTurnId;
      if (!this.closing || closingActiveTerminal) {
        this.#track(this.#handleNotification(message));
      }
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
        const turns = read?.thread?.turns ?? [];
        await this.#reconcileDeliveries(threadId, turns);
        const activeTurnId = this.store.state.activeTurnId;
        if (activeTurnId) {
          const active = turns.find((turn) => turn.id === activeTurnId);
          if (!active) {
            await this.#record({
              id: `recovery-missing:${threadId}:${activeTurnId}`,
              type: "error",
              threadId,
              turnId: activeTurnId,
              message: "The persisted active turn was not present in thread/read. Sending remains fail-closed.",
              recoverable: false,
            });
          } else if (active.status !== "inProgress") {
            await this.#commitTerminalTurn(threadId, active);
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
    if (previous) {
      const previousAttachmentIds = (previous.attachments ?? []).map((entry) => entry.id);
      if (
        previous.text !== text ||
        JSON.stringify(previousAttachmentIds) !== JSON.stringify(attachmentIds)
      ) {
        throw new Error("clientMessageId was already used for a different payload");
      }
    }
    let delivery = this.store.deliveryFor(clientMessageId);
    if (delivery?.state === "bound" || delivery?.state === "completed") {
      return {
        duplicate: true,
        event: previous,
        deliveryState: delivery.state,
        turnId: delivery.turnId,
      };
    }
    if (delivery?.state === "starting" || delivery?.state === "uncertain") {
      delivery = await this.#reconcileOneDelivery(clientMessageId);
      if (delivery?.state === "bound" || delivery?.state === "completed") {
        return {
          duplicate: true,
          event: previous,
          deliveryState: delivery.state,
          turnId: delivery.turnId,
        };
      }
      throw new Error(
        `delivery state for ${clientMessageId} is uncertain; restart/reconciliation did not find a matching turn`,
      );
    }
    if (this.store.state.activeTurnId) throw new Error("a turn is already active");

    const attachments = this.attachmentStore.getMany(attachmentIds);
    if (attachments.length !== attachmentIds.length) throw new Error("one or more attachments do not exist");
    const threadId = await this.#ensureThread();
    if (!previous) {
      const userEvent = {
        id: `user:${clientMessageId}`,
        type: "user.message",
        clientMessageId,
        threadId,
        text,
        attachments: attachments.map(({ id, name, mimeType, size }) => ({ id, name, mimeType, size })),
      };
      await this.#record(userEvent);
      await this.#recordDelivery(clientMessageId, "recorded", { threadId });
    }

    const input = [];
    if (text) input.push({ type: "text", text, text_elements: [] });
    input.push(...attachments.map((entry) => this.attachmentStore.toUserInput(entry)));

    const attempt = this.store.events.filter(
      (event) =>
        event.type === "message.delivery" &&
        event.clientMessageId === clientMessageId &&
        event.state === "starting",
    ).length + 1;
    await this.#recordDelivery(clientMessageId, "starting", { threadId, attempt });

    let started;
    try {
      started = await this.transport.request("turn/start", {
        threadId,
        clientUserMessageId: clientMessageId,
        cwd: this.workspaceDir,
        model: this.model,
        effort: this.effort,
        approvalPolicy: "untrusted",
        input,
      });
    } catch (error) {
      const state = error?.name === "RpcError" ? "failed" : "uncertain";
      await this.#recordDelivery(clientMessageId, state, {
        threadId,
        attempt,
        error: error.message,
      });
      await this.#record({
        id: `turn-start-error:${clientMessageId}:${attempt}`,
        type: "error",
        threadId,
        message: error.message,
        recoverable: state === "failed",
      });
      throw error;
    }

    const turnId = turnIdOf(started);
    if (!turnId) {
      const error = new Error("turn/start returned no turn id");
      await this.#recordDelivery(clientMessageId, "uncertain", {
        threadId,
        attempt,
        error: error.message,
      });
      throw error;
    }
    await this.#injectFault("afterTurnStartAccepted", { clientMessageId, threadId, turnId });
    await this.#recordDelivery(clientMessageId, "bound", { threadId, turnId, attempt });
    await this.store.updateState({ activeTurnId: turnId, activeClientMessageId: clientMessageId });
    await this.#record({
      id: `turn:${turnId}:accepted`,
      type: "turn.accepted",
      threadId,
      turnId,
      clientMessageId,
    });
    await this.#convergeTerminalAfterBinding(threadId, turnId, clientMessageId);
    return {
      duplicate: false,
      threadId,
      turnId,
      clientMessageId,
      deliveryState: this.store.deliveryFor(clientMessageId)?.state ?? "bound",
    };
  }

  async #recordDelivery(clientMessageId, state, details = {}) {
    const suffix = [state, details.turnId, details.attempt].filter((value) => value !== undefined).join(":");
    await this.#record({
      id: `delivery:${clientMessageId}:${suffix}`,
      type: "message.delivery",
      clientMessageId,
      state,
      ...details,
    });
    return this.store.deliveryFor(clientMessageId);
  }

  #findTurnByClientId(turns, clientMessageId) {
    return turns.find((turn) =>
      turn.items?.some(
        (item) => item.type === "userMessage" && item.clientId === clientMessageId,
      ),
    );
  }

  async #reconcileOneDelivery(clientMessageId) {
    const threadId = this.store.state.currentThreadId;
    if (!threadId) return this.store.deliveryFor(clientMessageId);
    const read = await this.transport.request("thread/read", { threadId, includeTurns: true });
    const turn = this.#findTurnByClientId(read?.thread?.turns ?? [], clientMessageId);
    if (turn) await this.#commitTurnBinding(threadId, clientMessageId, turn);
    return this.store.deliveryFor(clientMessageId);
  }

  async #reconcileDeliveries(threadId, turns) {
    const clientIds = new Set(
      this.store.events
        .filter((event) => event.type === "user.message")
        .map((event) => event.clientMessageId),
    );
    for (const clientMessageId of clientIds) {
      const delivery = this.store.deliveryFor(clientMessageId);
      if (delivery?.state === "completed" || delivery?.state === "failed") continue;
      const turn = this.#findTurnByClientId(turns, clientMessageId);
      if (turn) await this.#commitTurnBinding(threadId, clientMessageId, turn);
    }
  }

  async #commitTurnBinding(threadId, clientMessageId, turn) {
    const delivery = this.store.deliveryFor(clientMessageId);
    if (delivery?.state !== "bound" && delivery?.state !== "completed") {
      await this.#recordDelivery(clientMessageId, "bound", {
        threadId,
        turnId: turn.id,
        recovered: true,
      });
    }
    if (turn.status === "inProgress") {
      if (this.store.state.activeTurnId && this.store.state.activeTurnId !== turn.id) {
        throw new Error(
          `reconciliation found turn ${turn.id}, but ${this.store.state.activeTurnId} is already active`,
        );
      }
      if (this.store.state.activeTurnId !== turn.id) {
        await this.store.updateState({
          activeTurnId: turn.id,
          activeClientMessageId: clientMessageId,
        });
      }
      await this.#convergeTerminalAfterBinding(threadId, turn.id, clientMessageId);
      return;
    }
    await this.#commitTerminalTurn(threadId, turn, clientMessageId);
  }

  async #convergeTerminalAfterBinding(threadId, turnId, clientMessageId) {
    const terminal = this.store.events.find(
      (event) => event.type === "turn.completed" && event.turnId === turnId,
    );
    if (!terminal) return false;
    await this.#commitTerminalTurn(
      threadId,
      { id: turnId, status: terminal.status, error: terminal.error },
      clientMessageId,
    );
    return true;
  }

  async #commitTerminalTurn(threadId, turn, explicitClientMessageId = null) {
    const turnId = turn.id;
    await this.#record({
      id: `turn:${threadId}:${turnId}:completed`,
      type: "turn.completed",
      threadId,
      turnId,
      status: turn.status ?? "completed",
      error: turn.error ?? null,
    });
    const clientMessageId =
      explicitClientMessageId ??
      this.store.deliveryForTurn(turnId)?.clientMessageId ??
      (this.store.state.activeTurnId === turnId
        ? this.store.state.activeClientMessageId
        : null);
    if (clientMessageId) {
      await this.#recordDelivery(clientMessageId, "completed", {
        threadId,
        turnId,
        status: turn.status ?? "completed",
      });
    }
    await this.#injectFault("afterTerminalCommitted", { threadId, turnId, clientMessageId });
    if (this.store.state.activeTurnId === turnId) {
      await this.store.updateState({ activeTurnId: null, activeClientMessageId: null });
    }
  }

  async #injectFault(name, context) {
    if (this.faultInjector) await this.faultInjector(name, context);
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
      await this.#commitTerminalTurn(threadId, params.turn ?? { id: turnId, status: "completed" });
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
    if (this.closing) return;
    this.closing = true;
    const activeTurnId = this.store.state.activeTurnId;
    try {
      if (activeTurnId && this.transport?.ready) {
        const threadId = this.store.state.currentThreadId;
        const interruptResult = await settleWithin(this.transport.request("turn/interrupt", {
          threadId,
          turnId: activeTurnId,
        }), 2_000);

        let terminal = this.store.events.find(
          (event) => event.type === "turn.completed" && event.turnId === activeTurnId,
        );
        if (!terminal && interruptResult.status === "fulfilled") {
          const readResult = await settleWithin(
            this.transport.request("thread/read", { threadId, includeTurns: true }),
            2_000,
          );
          if (readResult.status === "fulfilled") {
            const turn = readResult.value?.thread?.turns?.find((entry) => entry.id === activeTurnId);
            if (turn && turn.status !== "inProgress") terminal = turn;
          }
        }

        if (terminal) {
          await this.#commitTerminalTurn(threadId, {
            id: activeTurnId,
            status: terminal.status,
            error: terminal.error ?? null,
          });
        } else {
          await this.#record({
            id: `shutdown-interrupt-uncertain:${activeTurnId}`,
            type: "error",
            threadId,
            turnId: activeTurnId,
            message:
              "Shutdown interrupt was not confirmed by a terminal turn; active state is preserved for restart reconciliation.",
            recoverable: true,
          });
        }
      }
    } finally {
      this.transport?.close();
      await this.sendChain.catch(() => {});
      while (this.pendingTasks.size) {
        await Promise.allSettled([...this.pendingTasks]);
      }
      await this.store.flush();
    }
  }
}
