import { EventEmitter } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { AppServerTransport, threadIdOf, turnIdOf } from "./app-server-transport.mjs";
import {
  archiveEvents,
  archiveIndex,
  buildReplayMessages,
  canonicalEvents,
  toInjectedHistory,
} from "./history-builder.mjs";
import { createDefaultToolRegistry } from "./default-tool-registry.mjs";

const BRANCH_PERMISSION_PROFILE = ":read-only";

export function modelEnvironmentInstructions(workspaceDir) {
  return [
    `当前工作区：${workspaceDir}。当前文件操作以此目录为准，并在命令参数中明确设置 workdir。历史原话里的环境目录只描述当时所在的位置，不改变当前工作区。资料和工具使用当前工作区自己的绑定。`,
    "搜索工具返回读取：调用 tools.web__run 后，返回值若是字符串，直接用 text(result) 输出这段文字；不要把字符串当成含 content 数组的 MCP 返回对象。返回对象时按实际结构读取，不默认所有工具的返回格式相同。脚本没有输出时，先检查返回类型和结果是否漏展示，不把空白输出直接判断为没有搜索结果、索引未更新或网络不可用。",
  ].join("\n\n");
}

function replaySafeToolOutput(result) {
  return (result?.contentItems ?? [])
    .filter((item) => item?.type === "inputText" && typeof item.text === "string")
    .map((item) => item.text)
    .join("\n");
}

function parsedToolArguments(value) {
  if (value && typeof value === "object") return value;
  if (typeof value === "string") return JSON.parse(value);
  return {};
}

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
    libraryStore = null,
    memoryProvider = null,
    toolRegistry = null,
    workspaceDir,
    model = "gpt-5.5",
    effort = "low",
    transportFactory,
    faultInjector = null,
    startupContext = null,
    readinessProfile = null,
    continuity = null,
  } = {}) {
    super();
    this.store = store;
    this.attachmentStore = attachmentStore;
    this.libraryStore = libraryStore;
    this.memoryProvider = memoryProvider;
    this.toolRegistry = toolRegistry ?? createDefaultToolRegistry({ attachmentStore, libraryStore, memoryProvider });
    this.workspaceDir = path.resolve(workspaceDir);
    this.model = model;
    this.effort = effort;
    this.transportFactory = transportFactory ?? ((options) => new AppServerTransport(options));
    this.faultInjector = faultInjector;
    this.startupContext = startupContext ? structuredClone(startupContext) : null;
    this.readinessProfile = readinessProfile;
    this.continuity = continuity;
    this.transport = null;
    this.pendingApprovals = new Map();
    this.deltaOrdinals = new Map();
    this.closing = false;
    this.sendChain = Promise.resolve();
    this.approvalChain = Promise.resolve();
    this.pendingTasks = new Set();
    this.pendingPostCompactionHooks = new Map();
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
    this.#restorePendingPostCompactionHooks();

    const threadId = this.store.state.currentThreadId;
    if (threadId) {
      try {
        const line = this.#line();
        const resumed = await this.transport.request("thread/resume", {
          threadId,
          ...this.#threadConfiguration(line),
        });
        if (line?.kind === "branch" && !this.#branchAttestation(resumed).verified) {
          throw new Error("resumed branch did not attest the required read-only permission profile");
        }
        const read = await this.transport.request("thread/read", { threadId, includeTurns: true });
        await this.continuity?.bind(threadId);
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
    if (this.store.state.transition) await this.#recoverTransition();
    await this.#recoverReadyPostCompactionHooks();
    return this;
  }

  #line(lineId = this.store.state.currentLineId ?? "main") {
    return this.store.state.lines?.[lineId] ?? null;
  }

  async #updateLine(lineId, patch, additionalState = {}) {
    const current = this.#line(lineId);
    if (!current) throw new Error(`unknown line ${lineId}`);
    const lines = {
      ...this.store.state.lines,
      [lineId]: { ...current, ...patch },
    };
    return this.store.updateState({ lines, ...additionalState });
  }

  #threadConfiguration(line = this.#line()) {
    const branch = line?.kind === "branch";
    if (this.readinessProfile) {
      const profile = this.readinessProfile;
      return {
        cwd: this.workspaceDir, ephemeral: false,
        ...(profile.model_environment ? { developerInstructions: modelEnvironmentInstructions(this.workspaceDir) } : {}),
        model: profile.model.name, modelProvider: profile.model.provider,
        allowProviderModelFallback: false,
        approvalPolicy: "never", sandbox: "workspace-write",
        runtimeWorkspaceRoots: [...profile.permissions.writable_roots],
        config: {
          model_reasoning_effort: profile.model.effort,
          "memories.use_memories": false, "memories.generate_memories": false,
          "sandbox_workspace_write.writable_roots": [...profile.permissions.writable_roots],
          "sandbox_workspace_write.network_access": false,
        },
      };
    }
    return {
      cwd: this.workspaceDir,
      ephemeral: false,
      model: line?.model ?? this.model,
      approvalPolicy: branch ? "never" : "untrusted",
      ...(branch
        ? { permissions: BRANCH_PERMISSION_PROFILE }
        : { sandbox: "read-only" }),
      runtimeWorkspaceRoots: [this.workspaceDir],
    };
  }

  #dynamicTools(line = this.#line()) {
    return this.toolRegistry.definitions({ branch: line?.kind === "branch" });
  }

  #branchAttestation(result) {
    const sandbox = result?.sandbox;
    const roots = result?.runtimeWorkspaceRoots ?? [];
    return {
      verified:
        result?.activePermissionProfile?.id === BRANCH_PERMISSION_PROFILE &&
        result?.approvalPolicy === "never" &&
        path.resolve(result?.cwd ?? "") === this.workspaceDir &&
        sandbox?.type === "readOnly" &&
        sandbox?.networkAccess === false &&
        roots.length === 1 &&
        path.resolve(roots[0]) === this.workspaceDir,
      profileId: result?.activePermissionProfile?.id ?? null,
      approvalPolicy: result?.approvalPolicy ?? null,
      cwd: result?.cwd ?? null,
      sandbox,
      roots,
      dynamicToolAllowlist: this.toolRegistry.names({ branch: true }),
    };
  }

  async #injectForegroundHook({ reason, threadId, identity, line = this.#line() }) {
    if (!this.memoryProvider || line?.kind === "branch") return { injected: false, reason: "provider-unavailable-or-branch" };
    const settled = this.store.events.findLast((event) =>
      event.reason === reason &&
      event.identity === identity &&
      new Set(["foreground.hook.injected", "foreground.hook.skipped", "foreground.hook.recovery_suppressed"]).has(event.type),
    );
    if (settled) return { injected: settled.type === "foreground.hook.injected", reason: "already-settled" };
    const latestAttempt = this.store.events.findLast((event) =>
      event.reason === reason && event.identity === identity &&
      new Set(["foreground.hook.injecting", "foreground.hook.failed"]).has(event.type),
    );
    if (latestAttempt?.type === "foreground.hook.injecting") {
      await this.#record({
        id: `foreground-hook:${reason}:${identity}:recovery-suppressed`,
        type: "foreground.hook.recovery_suppressed",
        threadId,
        reason,
        identity,
        message: "A pre-crash injection outcome was ambiguous; duplicate foreground injection was suppressed.",
        frontendOnly: true,
      });
      return { injected: false, reason: "ambiguous-prior-injection-suppressed" };
    }
    const decision = this.memoryProvider.hookPayload(reason);
    if (!decision.inject) {
      await this.#record({
        id: `foreground-hook:${reason}:${identity}:empty`,
        type: "foreground.hook.skipped",
        threadId,
        reason,
        identity,
        providerKind: decision.providerKind,
        frontendOnly: true,
      });
      return { injected: false, reason: "empty-current" };
    }
    const label = reason === "new-thread" ? "new-thread startup" : "post-compaction recovery";
    const text = [
      `<nightg_foreground source="${decision.payload.source}" hook="${label}" revision="${decision.payload.revision}">`,
      "这是 NightG 自写的当前眼前页，仅作为较早背景；当前对话中的新明确表达优先。",
      decision.payload.content,
      "</nightg_foreground>",
    ].join("\n");
    const attempt = this.store.events.filter((event) =>
      event.type === "foreground.hook.failed" && event.reason === reason && event.identity === identity,
    ).length + 1;
    await this.#record({
      id: `foreground-hook:${reason}:${identity}:injecting:${attempt}`,
      type: "foreground.hook.injecting",
      threadId,
      reason,
      identity,
      attempt,
      frontendOnly: true,
    });
    try {
      await this.transport.request("thread/inject_items", {
        threadId,
        items: [{ type: "message", role: "user", content: [{ type: "input_text", text }] }],
      });
    } catch (error) {
      await this.#record({
        id: `foreground-hook:${reason}:${identity}:failed:${attempt}`,
        type: "foreground.hook.failed",
        threadId,
        reason,
        identity,
        attempt,
        message: error.message,
      });
      throw error;
    }
    await this.#record({
      id: `foreground-hook:${reason}:${identity}:${decision.payload.revision}`,
      type: "foreground.hook.injected",
      threadId,
      reason,
      identity,
      source: decision.payload.source,
      revision: decision.payload.revision,
      historyIncluded: false,
      providerKind: decision.providerKind,
    });
    return { injected: true, revision: decision.payload.revision };
  }

  async #schedulePostCompactionHook({ threadId, turnId, identity }) {
    if (this.store.state.activeTurnId === turnId) {
      this.pendingPostCompactionHooks.set(threadId, { threadId, turnId, identity });
      await this.#record({
        id: `foreground-hook:post-compaction:${identity}:pending`,
        type: "foreground.hook.pending",
        threadId,
        turnId,
        reason: "post-compaction",
        identity,
        frontendOnly: true,
      });
      return { injected: false, reason: "wait-for-turn-terminal" };
    }
    return this.#injectForegroundHook({ reason: "post-compaction", threadId, identity });
  }

  #restorePendingPostCompactionHooks() {
    for (const event of this.store.events) {
      if (event.type !== "foreground.hook.pending" || event.reason !== "post-compaction") continue;
      const identity = event.identity ?? event.id.split(":").at(-2);
      const settled = this.store.events.some((candidate) =>
        candidate.reason === "post-compaction" && candidate.identity === identity &&
        new Set(["foreground.hook.injected", "foreground.hook.skipped", "foreground.hook.recovery_suppressed"]).has(candidate.type),
      );
      if (!settled) this.pendingPostCompactionHooks.set(event.threadId, {
        threadId: event.threadId,
        turnId: event.turnId,
        identity,
      });
    }
  }

  async #recoverReadyPostCompactionHooks() {
    for (const [threadId, pending] of [...this.pendingPostCompactionHooks]) {
      if (this.store.state.activeTurnId === pending.turnId) continue;
      this.pendingPostCompactionHooks.delete(threadId);
      await this.#injectForegroundHook({
        reason: "post-compaction",
        threadId,
        identity: pending.identity,
      });
    }
  }

  async prepareThread() { return this.#ensureThread(); }

  async #ensureThread() {
    if (this.store.state.currentThreadId) return this.store.state.currentThreadId;
    const lineId = this.store.state.currentLineId ?? "main";
    const started = await this.transport.request("thread/start", {
      ...this.#threadConfiguration(),
      dynamicTools: this.#dynamicTools(),
      historyMode: this.readinessProfile ? "legacy" : "paginated",
    });
    const threadId = threadIdOf(started);
    if (!threadId) throw new Error("thread/start returned no thread id");
    try {
      if (this.startupContext?.items?.length) {
        await this.transport.request("thread/inject_items", {
          threadId,
          items: structuredClone(this.startupContext.items),
        });
        await this.#record({
          id: `context-bootstrap:${threadId}:${this.startupContext.descriptor.snapshot_id}`,
          type: "context.bootstrap.injected",
          threadId,
          snapshotId: this.startupContext.descriptor.snapshot_id,
          itemCount: this.startupContext.descriptor.item_count,
          nativeCompactionCount: this.startupContext.descriptor.native_compaction_count,
          orderedItemIdsHash: this.startupContext.descriptor.ordered_item_ids_hash,
          payloadHash: this.startupContext.descriptor.payload_hash,
          fixedNReplay: false,
          bodyRecorded: false,
          frontendOnly: true,
        });
      }
      await this.#injectForegroundHook({ reason: "new-thread", threadId, identity: threadId });
      await this.continuity?.bind(threadId);
    } catch (error) {
      await this.transport.request("thread/archive", { threadId }).catch(() => {});
      throw error;
    }
    await this.#updateLine(
      lineId,
      { currentThreadId: threadId, taskStartSequence: this.store.nextSequence },
      { currentThreadId: threadId },
    );
    await this.#record({ id: `thread:${threadId}:mapped`, type: "thread.mapped", threadId, lineId });
    return threadId;
  }

  sendMessage(payload = {}) {
    const operation = this.sendChain.then(() => this.#sendMessage(payload));
    this.sendChain = operation.catch(() => {});
    return operation;
  }

  toolStatus() {
    return this.toolRegistry.status();
  }

  triggerHeartbeat(payload = {}) {
    const operation = this.sendChain.then(() => this.#triggerHeartbeat(payload));
    this.sendChain = operation.catch(() => {});
    return operation;
  }

  async #triggerHeartbeat({ prompt, dueKey = randomUUID(), at = new Date().toISOString() } = {}) {
    const currentLine = this.#line();
    const mainLine = this.#line("main");
    if (currentLine?.kind !== "main") return { triggered: false, reason: "current-line-is-not-main" };
    if (!mainLine?.currentThreadId || this.store.state.currentThreadId !== mainLine.currentThreadId) {
      return { triggered: false, reason: "no-current-main-thread" };
    }
    if (this.store.state.transition) return { triggered: false, reason: "transition-in-progress" };
    if (this.store.state.activeTurnId) return { triggered: false, reason: "turn-active" };
    const text = String(prompt ?? "").trim();
    if (!text) throw new Error("heartbeat prompt is empty");
    const threadId = mainLine.currentThreadId;
    let started;
    try {
      started = await this.transport.request("turn/start", {
        threadId,
        clientUserMessageId: `heartbeat:${dueKey}`,
        cwd: this.workspaceDir,
        model: mainLine.model ?? this.model,
        effort: mainLine.effort ?? this.effort,
        approvalPolicy: "untrusted",
        input: [{ type: "text", text: `<w7_sandbox_heartbeat>${text}</w7_sandbox_heartbeat>`, text_elements: [] }],
      });
    } catch (error) {
      await this.#record({
        id: `heartbeat:${dueKey}:failed`,
        type: "heartbeat.failed",
        threadId,
        dueKey,
        message: error.message,
      });
      throw error;
    }
    const turnId = turnIdOf(started);
    if (!turnId) throw new Error("heartbeat turn/start returned no turn id");
    await this.store.updateState({ activeTurnId: turnId, activeClientMessageId: null });
    await this.#record({
      id: `heartbeat:${dueKey}:triggered`,
      type: "heartbeat.triggered",
      threadId,
      turnId,
      dueKey,
      triggeredAt: at,
      targetLineId: "main",
    });
    await this.#record({
      id: `turn:${turnId}:accepted`,
      type: "turn.accepted",
      threadId,
      turnId,
      heartbeat: true,
    });
    return { triggered: true, threadId, turnId, targetLineId: "main" };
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
    if (this.store.state.transition) throw new Error("a task transition is in progress");
    if (this.store.state.activeTurnId) {
      const error = new Error("a turn is already active; this message was not started");
      error.code = "ACTIVE_TURN";
      throw error;
    }

    const attachments = this.attachmentStore.getMany(attachmentIds);
    if (attachments.length !== attachmentIds.length) throw new Error("one or more attachments do not exist");
    const threadId = await this.#ensureThread();
    const line = this.#line();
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
        model: line?.model ?? this.model,
        effort: line?.effort ?? this.effort,
        approvalPolicy: this.readinessProfile || line?.kind === "branch" ? "never" : "untrusted",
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
    const pendingHook = this.pendingPostCompactionHooks.get(threadId);
    if (pendingHook?.turnId === turnId) {
      this.pendingPostCompactionHooks.delete(threadId);
      await this.#injectForegroundHook({
        reason: "post-compaction",
        threadId,
        identity: pendingHook.identity,
      });
    }
    await this.#record({
      id: `checkpoint:${threadId}:${turnId}`,
      type: "task.checkpoint",
      threadId,
      turnId,
      lastCanonicalSequence: this.store.nextSequence - 1,
    });
  }

  async #injectFault(name, context) {
    if (this.faultInjector) await this.faultInjector(name, context);
  }

  async #recordCompactionStarted({ threadId, turnId, itemId, protocolSource }) {
    const identity = itemId ?? turnId ?? digest({ threadId, protocolSource });
    await this.#record({
      id: `compaction:${threadId}:${identity}:started`,
      type: "compaction.started",
      threadId,
      turnId,
      itemId,
      protocolSource,
      frontendOnly: true,
    });
  }

  async #recordCompactionCompleted({ threadId, turnId, itemId, protocolSource }) {
    const duplicate = this.store.events.find(
      (event) =>
        event.type === "compaction.completed" &&
        event.threadId === threadId &&
        event.turnId === turnId,
    );
    if (duplicate) return false;

    const identity = itemId ?? turnId ?? digest({ threadId, protocolSource });
    const eventId = `compaction:${threadId}:${identity}:completed`;
    await this.#record({
      id: eventId,
      type: "compaction.completed",
      threadId,
      turnId,
      itemId,
      protocolSource,
      frontendOnly: true,
    });

    return true;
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

    if (
      (method === "item/started" || method === "item/completed") &&
      params.item?.type === "contextCompaction"
    ) {
      const phase = method.endsWith("started") ? "started" : "completed";
      if (phase === "started") {
        await this.#recordCompactionStarted({
          threadId,
          turnId,
          itemId: params.item.id ?? null,
          protocolSource: "contextCompaction item",
        });
      } else {
        const recorded = await this.#recordCompactionCompleted({
          threadId,
          turnId,
          itemId: params.item.id ?? null,
          protocolSource: "contextCompaction item",
        });
        if (recorded) {
          await this.#schedulePostCompactionHook({
            threadId,
            turnId,
            identity: params.item.id ?? turnId ?? digest(params),
          });
        }
      }
      return;
    }

    if (method === "thread/compacted") {
      const recorded = await this.#recordCompactionCompleted({
        threadId,
        turnId,
        itemId: null,
        protocolSource: "legacy thread/compacted",
      });
      if (recorded) {
        await this.#schedulePostCompactionHook({
          threadId,
          turnId,
          identity: turnId ?? digest(params),
        });
      }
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
      const { tool, callId, threadId, turnId, arguments: toolArguments } = message.params ?? {};
      const eventId = `tool:${threadId}:${turnId}:${callId}`;
      await this.#record({
        id: `${eventId}:requested`,
        type: "tool.requested",
        threadId,
        turnId,
        tool,
        callId,
        arguments: toolArguments ?? {},
      });
      const branch = this.#line()?.kind === "branch";
      if (branch && this.toolRegistry.has(tool) && !this.toolRegistry.has(tool, { branch: true })) {
        const error = new Error(`tool is not available in a read-only test branch: ${tool}`);
        await this.#record({ id: `${eventId}:blocked`, type: "tool.failed", threadId, turnId, tool, message: error.message });
        response.reject(error);
        return;
      }
      if (!this.toolRegistry.has(tool, { branch })) {
        const error = new Error(`dynamic tool is not registered: ${tool}`);
        await this.#record({ id: `${eventId}:failed`, type: "tool.failed", threadId, turnId, tool, message: error.message });
        response.reject(error);
        return;
      }
      let result;
      try {
        const value = await this.toolRegistry.execute(tool, parsedToolArguments(toolArguments), {
          branch,
          threadId,
          turnId,
          correlationId: callId,
        });
        result = {
          success: true,
          contentItems: [{ type: "inputText", text: typeof value === "string" ? value : JSON.stringify(value) }],
        };
      } catch (error) {
        await this.#record({
          id: `${eventId}:failed`,
          type: "tool.failed",
          threadId,
          turnId,
          tool,
          message: error.message,
        });
        response.reject(error);
        return;
      }
      await this.#record({
        id: `${eventId}:resolved`,
        type: "tool.resolved",
        threadId,
        turnId,
        tool,
        callId,
        success: true,
        replaySafeOutput: replaySafeToolOutput(result),
      });
      response.resolve(result);
      return;
    }

    const approvalMethods = new Set([
      "item/commandExecution/requestApproval",
      "item/fileChange/requestApproval",
      "execCommandApproval",
      "applyPatchApproval",
    ]);
    if (approvalMethods.has(message.method)) {
      if (this.#line()?.kind === "branch") {
        const legacy = message.method === "execCommandApproval" || message.method === "applyPatchApproval";
        response.resolve(
          legacy
            ? { decision: { denied: { rejection: "Read-only test branch" } } }
            : { decision: "decline" },
        );
        await this.#record({
          id: `branch-approval-blocked:${this.transport.sessionId}:${message.id}`,
          type: "approval.resolved",
          approvalId: null,
          decision: "decline",
          reason: "read-only test branch",
        });
        return;
      }
      const approvalId = `approval:${this.transport.sessionId}:${message.id}`;
      this.pendingApprovals.set(approvalId, { message, response });
      await this.#record({ id: approvalId, type: "approval.requested", approvalId, ...approvalSummary(message) });
      return;
    }

    const error = new Error(`unsupported app-server request: ${message.method}`);
    await this.#record({ id: `request-error:${this.transport.sessionId}:${message.id}`, type: "error", message: error.message, recoverable: false });
    response.reject(error);
  }

  resolveApproval(approvalId, decision) {
    const operation = this.approvalChain.then(() => this.#resolveApproval(approvalId, decision));
    this.approvalChain = operation.catch(() => {});
    return operation;
  }

  async #resolveApproval(approvalId, decision) {
    const resolved = this.store.events.findLast(
      (event) => event.type === "approval.resolved" && event.approvalId === approvalId,
    );
    if (resolved) {
      return { approvalId, decision: resolved.decision, alreadyResolved: true };
    }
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
    return { approvalId, decision, alreadyResolved: false };
  }

  async #record(event) {
    const enriched = {
      lineId: event.lineId ?? this.store.state.currentLineId ?? "main",
      taskThreadId: event.taskThreadId ?? event.threadId ?? this.store.state.currentThreadId ?? null,
      ...event,
    };
    const appended = await this.store.append(enriched);
    if (appended) {
      const committed = this.store.events.findLast((entry) => entry.id === enriched.id);
      if (committed) this.emit("event", structuredClone(committed));
    }
    return appended;
  }

  async manualHandoff({ maxRounds = 20 } = {}) {
    return this.#prepareHandoff({
      lineId: this.store.state.currentLineId ?? "main",
      maxRounds,
      trigger: { type: "manual" },
    });
  }

  async #prepareHandoff({ lineId, maxRounds = 20, trigger = { type: "manual" } }) {
    await this.sendChain;
    if (this.store.state.activeTurnId) throw new Error("cannot hand off while a turn is active");
    if ((this.store.state.currentLineId ?? "main") !== lineId) throw new Error("handoff line is not current");
    if (this.store.state.transition) return this.#recoverTransition();
    const sourceThreadId = await this.#ensureThread();
    const replayMessages = this.#buildReplayMessages(lineId, maxRounds);
    if (!replayMessages.length) throw new Error("no completed dialogue is available for handoff");
    const line = this.#line(lineId);
    const canonical = canonicalEvents(this.store.events, lineId);
    const toSequence = canonical.at(-1)?.sequence ?? this.store.nextSequence - 1;
    const transition = {
      id: randomUUID(),
      type: "handoff",
      phase: "prepared",
      lineId,
      sourceThreadId,
      destinationThreadId: null,
      archiveId: randomUUID(),
      fromSequence: line.taskStartSequence ?? 1,
      toSequence,
      maxRounds,
      trigger,
      replaySourceEventIds: replayMessages.flatMap((message) => message.sourceEventIds),
    };
    await this.store.updateState({ transition });
    await this.#record({
      id: `handoff:${transition.id}:prepared`,
      type: "handoff.prepared",
      handoffId: transition.id,
      threadId: sourceThreadId,
      trigger: transition.trigger,
      replaySourceEventIds: transition.replaySourceEventIds,
    });
    return this.#continueHandoff(false);
  }

  #buildReplayMessages(lineId, maxRounds) {
    const line = this.#line(lineId);
    if (line?.kind !== "branch") {
      return buildReplayMessages(this.store.events, { lineId, maxRounds });
    }
    const inherited = this.store.eventsForLine("main", {
      throughSequence: line.memoryRevisionAtFork ?? line.forkSequence,
    });
    const own = this.store.eventsForLine(lineId);
    const normalized = [...inherited, ...own]
      .sort((a, b) => a.sequence - b.sequence)
      .map((event) => ({ ...event, lineId }));
    return buildReplayMessages(normalized, { lineId, maxRounds });
  }

  async #recoverTransition() {
    const transition = this.store.state.transition;
    if (!transition) return null;
    if (transition.type !== "handoff") {
      throw new Error(`unsupported persisted transition ${transition.type}`);
    }
    return this.#continueHandoff(true);
  }

  async #continueHandoff(recovering) {
    let transition = this.store.state.transition;
    if (!transition) return null;

    if (transition.phase === "injecting") {
      if (transition.destinationThreadId) {
        try {
          await this.transport.request("thread/archive", {
            threadId: transition.destinationThreadId,
          });
        } catch {
          // The uncertain destination is never mapped into the logical conversation.
        }
        await this.#record({
          id: `handoff:${transition.id}:destination-abandoned:${transition.destinationThreadId}`,
          type: "handoff.destination_abandoned",
          handoffId: transition.id,
          threadId: transition.destinationThreadId,
          reason: "history injection outcome was uncertain",
        });
      }
      transition = {
        ...transition,
        phase: "prepared",
        destinationThreadId: null,
      };
      await this.store.updateState({ transition });
    }

    if (transition.phase === "prepared") {
      const line = this.#line(transition.lineId);
      const started = await this.transport.request("thread/start", {
        ...this.#threadConfiguration(line),
        dynamicTools: this.#dynamicTools(line),
        historyMode: "paginated",
      });
      const destinationThreadId = threadIdOf(started);
      if (!destinationThreadId) throw new Error("handoff thread/start returned no thread id");
      if (line?.kind === "branch" && !this.#branchAttestation(started).verified) {
        await this.transport.request("thread/archive", { threadId: destinationThreadId }).catch(() => {});
        throw new Error("handoff branch did not attest the required read-only permission profile");
      }
      try {
        await this.#injectForegroundHook({
          reason: "new-thread",
          threadId: destinationThreadId,
          identity: destinationThreadId,
          line,
        });
      } catch (error) {
        await this.transport.request("thread/archive", { threadId: destinationThreadId }).catch(() => {});
        throw error;
      }
      transition = { ...transition, phase: "destination_created", destinationThreadId };
      await this.store.updateState({ transition });
      await this.#record({
        id: `handoff:${transition.id}:destination-created`,
        type: "handoff.destination_created",
        handoffId: transition.id,
        threadId: destinationThreadId,
      });
    }

    if (transition.phase === "destination_created") {
      const sourceIds = new Set(transition.replaySourceEventIds);
      const replayMessages = this.#buildReplayMessages(
        transition.lineId,
        transition.maxRounds,
      ).filter((message) => message.sourceEventIds.some((id) => sourceIds.has(id)));
      const items = await toInjectedHistory(replayMessages, this.attachmentStore);
      transition = { ...transition, phase: "injecting" };
      await this.store.updateState({ transition });
      await this.transport.request("thread/inject_items", {
        threadId: transition.destinationThreadId,
        items,
      });
      await this.#injectFault("afterHandoffHistoryAccepted", {
        handoffId: transition.id,
        destinationThreadId: transition.destinationThreadId,
      });
      transition = { ...transition, phase: "injected" };
      await this.store.updateState({ transition });
    }

    if (transition.phase === "injected") {
      await this.#updateLine(
        transition.lineId,
        {
          currentThreadId: transition.destinationThreadId,
          taskStartSequence: this.store.nextSequence,
        },
        {
          currentThreadId: transition.destinationThreadId,
          activeTurnId: null,
          activeClientMessageId: null,
          transition: { ...transition, phase: "mapped" },
        },
      );
      transition = this.store.state.transition;
    }

    if (transition.phase === "mapped" || transition.phase === "archive_pending") {
      await this.#record({
        id: `archive:${transition.archiveId}:prepared`,
        type: "task.archive",
        archiveId: transition.archiveId,
        lineId: transition.lineId,
        threadId: transition.sourceThreadId,
        fromSequence: transition.fromSequence,
        toSequence: transition.toSequence,
        status: "pending_remote_archive",
      });
      for (const sourceEventId of transition.replaySourceEventIds) {
        await this.#record({
          id: `replay:${transition.id}:${sourceEventId}`,
          type: "context.replay",
          kind: "context_replay",
          handoffId: transition.id,
          sourceEventId,
          sourceThreadId: transition.sourceThreadId,
          replayedForThreadId: transition.destinationThreadId,
          threadId: transition.destinationThreadId,
        });
      }
      await this.#record({
        id: `handoff:${transition.id}:completed`,
        type: "handoff.completed",
        handoffId: transition.id,
        trigger: transition.trigger,
        sourceThreadId: transition.sourceThreadId,
        destinationThreadId: transition.destinationThreadId,
        replayCount: transition.replaySourceEventIds.length,
      });
      await this.store.updateState({ transition: { ...transition, phase: "archive_pending" } });
      transition = this.store.state.transition;
      await this.transport.request("thread/archive", { threadId: transition.sourceThreadId });
      await this.#record({
        id: `archive:${transition.archiveId}:completed`,
        type: "task.archive",
        archiveId: transition.archiveId,
        lineId: transition.lineId,
        threadId: transition.sourceThreadId,
        fromSequence: transition.fromSequence,
        toSequence: transition.toSequence,
        status: "archived",
      });
      await this.store.updateState({ transition: null });
      await this.#record({
        id: `handoff:${transition.id}:settled`,
        type: "handoff.settled",
        handoffId: transition.id,
        lineId: transition.lineId,
        threadId: transition.destinationThreadId,
        frontendOnly: true,
      });
    }

    return {
      handoffId: transition.id,
      sourceThreadId: transition.sourceThreadId,
      destinationThreadId: transition.destinationThreadId,
      recovered: recovering,
    };
  }

  async createBranch({ name = "模型测试", model = this.model, effort = this.effort } = {}) {
    await this.sendChain;
    if (this.store.state.activeTurnId) throw new Error("cannot fork while a turn is active");
    if (this.store.state.transition) throw new Error("cannot fork during a task transition");
    if ((this.store.state.currentLineId ?? "main") !== "main") {
      throw new Error("test branches must fork from the main line");
    }
    const sourceThreadId = await this.#ensureThread();
    const branchId = `branch:${randomUUID()}`;
    const forked = await this.transport.request("thread/fork", {
      threadId: sourceThreadId,
      cwd: this.workspaceDir,
      ephemeral: false,
      model,
      permissions: BRANCH_PERMISSION_PROFILE,
      approvalPolicy: "never",
      runtimeWorkspaceRoots: [this.workspaceDir],
      excludeTurns: true,
    });
    const threadId = threadIdOf(forked);
    if (!threadId) throw new Error("thread/fork returned no thread id");
    const attestation = this.#branchAttestation(forked);
    if (!attestation.verified) {
      await this.transport.request("thread/archive", { threadId }).catch(() => {});
      throw new Error("forked branch did not attest the required read-only permission profile");
    }
    const line = {
      id: branchId,
      kind: "branch",
      name: String(name).trim().slice(0, 80) || "模型测试",
      status: "active",
      currentThreadId: threadId,
      sourceThreadId,
      archiveId: randomUUID(),
      forkSequence: canonicalEvents(this.store.events, "main").at(-1)?.sequence ?? 0,
      memoryRevisionAtFork: this.store.nextSequence - 1,
      taskStartSequence: this.store.nextSequence,
      model,
      effort,
      permissions: {
        profileId: attestation.profileId,
        approvalPolicy: attestation.approvalPolicy,
        cwd: attestation.cwd,
        sandbox: attestation.sandbox.type,
        networkAccess: attestation.sandbox.networkAccess,
        runtimeWorkspaceRoots: attestation.roots,
        dynamicToolAllowlist: attestation.dynamicToolAllowlist,
        verified: true,
      },
    };
    await this.store.updateState({
      lines: { ...this.store.state.lines, [branchId]: line },
    });
    await this.#record({
      id: `branch:${branchId}:created`,
      type: "branch.created",
      lineId: branchId,
      threadId,
      sourceThreadId,
      forkSequence: line.forkSequence,
      memoryRevisionAtFork: line.memoryRevisionAtFork,
      permissionVerified: true,
    });
    return structuredClone(line);
  }

  async switchLine(lineId) {
    await this.sendChain;
    if (this.store.state.activeTurnId) throw new Error("cannot switch lines while a turn is active");
    if (this.store.state.transition) throw new Error("cannot switch lines during a task transition");
    const line = this.#line(lineId);
    if (!line || line.status !== "active") throw new Error("line is not available");
    if (!line.currentThreadId) throw new Error("line has no mapped task");
    const resumed = await this.transport.request("thread/resume", {
      threadId: line.currentThreadId,
      ...this.#threadConfiguration(line),
    });
    if (line.kind === "branch" && !this.#branchAttestation(resumed).verified) {
      throw new Error("resumed branch did not attest the required read-only permission profile");
    }
    await this.store.updateState({
      currentLineId: lineId,
      currentThreadId: line.currentThreadId,
      activeTurnId: null,
      activeClientMessageId: null,
    });
    await this.#record({
      id: `line-switch:${randomUUID()}`,
      type: "line.switched",
      lineId,
      threadId: line.currentThreadId,
    });
    return structuredClone(line);
  }

  async archiveBranch(lineId) {
    const line = this.#line(lineId);
    if (!line || line.kind !== "branch") throw new Error("branch does not exist");
    if (line.status === "archived") return structuredClone(line);
    if (this.store.state.activeTurnId) throw new Error("cannot archive while a turn is active");
    if (this.store.state.currentLineId === lineId) await this.switchLine("main");
    await this.transport.request("thread/archive", { threadId: line.currentThreadId });
    const branchEvents = canonicalEvents(this.store.events, lineId);
    const fromSequence = branchEvents[0]?.sequence ?? this.store.nextSequence;
    const toSequence = branchEvents.at(-1)?.sequence ?? fromSequence - 1;
    await this.#record({
      id: `archive:${line.archiveId}:completed`,
      type: "task.archive",
      archiveId: line.archiveId,
      archiveKind: "branch",
      name: line.name,
      lineId,
      threadId: line.currentThreadId,
      fromSequence,
      toSequence,
      status: "archived",
    });
    await this.#updateLine(lineId, { status: "archived", archivedAt: new Date().toISOString() });
    await this.#record({
      id: `branch:${lineId}:archived`,
      type: "branch.archived",
      lineId,
      threadId: line.currentThreadId,
    });
    return structuredClone(this.#line(lineId));
  }

  lines() {
    return Object.values(this.store.state.lines ?? {}).map((line) => structuredClone(line));
  }

  #eventsForView(lineId = this.store.state.currentLineId ?? "main") {
    const line = this.#line(lineId);
    const own = this.store.eventsForLine(lineId);
    if (line?.kind !== "branch") return own;
    const inherited = canonicalEvents(this.store.events, "main").filter(
      (event) => event.sequence <= line.forkSequence,
    );
    return [...inherited, ...own].sort((a, b) => a.sequence - b.sequence);
  }

  snapshot({ lineId = this.store.state.currentLineId ?? "main", before = Infinity, limit = 250 } = {}) {
    const candidates = this.#eventsForView(lineId).filter((event) => event.sequence < before);
    const events = candidates.slice(-Math.max(1, Math.min(Number(limit) || 250, 500)));
    return {
      state: structuredClone(this.store.state),
      lines: this.lines(),
      events: structuredClone(events),
      cursor: this.store.events.at(-1)?.sequence ?? 0,
      nextBefore: events.length && candidates.length > events.length ? events[0].sequence : null,
      persistence: {
        healthy: !this.store.persistenceError,
        error: this.store.persistenceError?.message ?? null,
      },
    };
  }

  archives({ query = "", cursor = 0, limit = 30 } = {}) {
    const normalized = String(query).trim().toLocaleLowerCase();
    const all = archiveIndex(this.store.events).filter((archive) => {
      if (!normalized) return true;
      return archiveEvents(this.store.events, archive).some((event) =>
        JSON.stringify(event).toLocaleLowerCase().includes(normalized),
      );
    });
    const start = Math.max(0, Number(cursor) || 0);
    const page = all.slice(start, start + Math.max(1, Math.min(Number(limit) || 30, 100)));
    return {
      archives: structuredClone(page),
      nextCursor: start + page.length < all.length ? start + page.length : null,
    };
  }

  archive(archiveId) {
    const archive = archiveIndex(this.store.events).find((entry) => entry.archiveId === archiveId);
    if (!archive) return null;
    return { archive: structuredClone(archive), events: structuredClone(archiveEvents(this.store.events, archive)) };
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
      await this.approvalChain.catch(() => {});
      while (this.pendingTasks.size) {
        await Promise.allSettled([...this.pendingTasks]);
      }
      await this.store.flush();
    }
  }
}
