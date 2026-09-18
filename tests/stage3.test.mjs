import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { TimelineStore } from "../src/timeline-store.mjs";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";

class Stage3Remote {
  constructor() {
    this.nextThread = 1;
    this.nextTurn = 1;
    this.threads = new Map();
    this.turnStarts = [];
    this.corruptBranchResumeAttestation = false;
  }
}

class Stage3Transport extends EventEmitter {
  constructor(remote) {
    super();
    this.remote = remote;
    this.sessionId = `stage3-${Math.random()}`;
    this.ready = false;
  }

  async start() { this.ready = true; }

  async request(method, params) {
    if (method === "thread/start") {
      const id = `stage3-thread-${this.remote.nextThread++}`;
      const thread = { id, turns: [], injectedItems: [], archived: false };
      this.remote.threads.set(id, thread);
      return { thread: { id } };
    }
    if (method === "thread/resume") {
      const thread = this.remote.threads.get(params.threadId);
      if (!thread) throw new Error("thread not found");
      return {
        thread: structuredClone(thread),
        ...(params.permissions
          ? {
              activePermissionProfile: {
                id: this.remote.corruptBranchResumeAttestation ? ":workspace" : params.permissions,
              },
              approvalPolicy: params.approvalPolicy,
              cwd: params.cwd,
              sandbox: { type: "readOnly", networkAccess: false },
              runtimeWorkspaceRoots: structuredClone(params.runtimeWorkspaceRoots),
            }
          : {}),
      };
    }
    if (method === "thread/read") {
      const thread = this.remote.threads.get(params.threadId);
      return { thread: structuredClone(thread) };
    }
    if (method === "thread/inject_items") {
      const thread = this.remote.threads.get(params.threadId);
      thread.injectedItems.push(...structuredClone(params.items));
      return {};
    }
    if (method === "thread/archive") {
      const thread = this.remote.threads.get(params.threadId);
      if (thread) thread.archived = true;
      return {};
    }
    if (method === "thread/fork") {
      const source = this.remote.threads.get(params.threadId);
      const id = `stage3-thread-${this.remote.nextThread++}`;
      this.remote.threads.set(id, {
        id,
        turns: structuredClone(source.turns),
        injectedItems: structuredClone(source.injectedItems),
        archived: false,
      });
      return {
        thread: { id },
        activePermissionProfile: { id: params.permissions },
        approvalPolicy: params.approvalPolicy,
        cwd: params.cwd,
        sandbox: { type: "readOnly", networkAccess: false },
        runtimeWorkspaceRoots: structuredClone(params.runtimeWorkspaceRoots),
      };
    }
    if (method === "turn/start") {
      this.remote.turnStarts.push(structuredClone(params));
      const thread = this.remote.threads.get(params.threadId);
      const id = `stage3-turn-${this.remote.nextTurn++}`;
      thread.turns.push({
        id,
        status: "inProgress",
        items: [{ type: "userMessage", clientId: params.clientUserMessageId }],
      });
      return { turn: { id } };
    }
    if (method === "turn/interrupt") {
      const thread = this.remote.threads.get(params.threadId);
      const turn = thread?.turns.find((entry) => entry.id === params.turnId);
      if (turn) turn.status = "interrupted";
      return {};
    }
    throw new Error(`unexpected method ${method}`);
  }

  complete(threadId, turnId, text = "synthetic answer") {
    const thread = this.remote.threads.get(threadId);
    const turn = thread.turns.find((entry) => entry.id === turnId);
    this.emit("notification", {
      method: "item/agentMessage/delta",
      params: { threadId, turnId, itemId: `assistant-${turnId}`, delta: text },
    });
    turn.status = "completed";
    this.emit("notification", {
      method: "turn/completed",
      params: { threadId, turn: structuredClone(turn) },
    });
  }

  close() { this.ready = false; }
}

async function callSyntheticTool(service, { threadId, turnId, callId = "stage3-tool-call" }) {
  return new Promise((resolve, reject) => {
    service.transport.emit(
      "serverRequest",
      {
        id: callId,
        method: "item/tool/call",
        params: {
          threadId,
          turnId,
          callId,
          tool: "stage2_fixed_marker",
          arguments: {},
        },
      },
      { resolve, reject },
    );
  });
}

async function callAttachmentTool(service, { threadId, turnId }, attachmentId) {
  return new Promise((resolve, reject) => {
    service.transport.emit(
      "serverRequest",
      {
        id: "stage3-attachment-tool-call",
        method: "item/tool/call",
        params: {
          threadId,
          turnId,
          callId: "stage3-attachment-tool-call",
          tool: "read_local_attachment",
          arguments: { attachment_id: attachmentId },
        },
      },
      { resolve, reject },
    );
  });
}

async function waitFor(predicate, timeoutMs = 2_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for stage 3 state");
}

async function constructService(root, remote, options = {}) {
  const store = await new TimelineStore(path.join(root, "state")).init();
  const attachmentStore = await new AttachmentStore(path.join(root, "attachments")).init();
  let transport;
  const chat = await new ChatService({
    store,
    attachmentStore,
    workspaceDir: path.join(root, "workspace"),
    transportFactory: () => (transport = new Stage3Transport(remote)),
    faultInjector: options.faultInjector,
  });
  return { store, attachmentStore, chat, transport };
}

async function makeService(root, remote, options = {}) {
  const service = await constructService(root, remote, options);
  await service.chat.init();
  service.transport = service.chat.transport;
  return service;
}

async function persistCurrentBranch(root, remote) {
  const service = await makeService(root, remote);
  await completeMessage(service, { text: "prepare restart branch", clientMessageId: "prepare-restart" });
  const branch = await service.chat.createBranch({ name: "Restart branch", model: "synthetic-astra" });
  await service.chat.switchLine(branch.id);
  await service.chat.close();
  return branch;
}

async function completeMessage(service, payload, answer = "synthetic answer", beforeComplete = null) {
  const sent = await service.chat.sendMessage(payload);
  if (beforeComplete) await beforeComplete(sent);
  service.transport.complete(sent.threadId, sent.turnId, answer);
  await waitFor(() => service.store.state.activeTurnId === null);
  await waitFor(() => service.store.deliveryFor(payload.clientMessageId)?.state === "completed");
  return sent;
}

test("three manual handoffs preserve canonical history, replay sources, attachments, archives, and search", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-handoff-"));
  try {
    const remote = new Stage3Remote();
    const service = await makeService(root, remote);
    const attachment = await service.attachmentStore.save({
      name: "handoff-note.txt",
      mimeType: "text/plain",
      dataBase64: Buffer.from("stage 3 attachment").toString("base64"),
    });

    const sourceThreadIds = [];
    for (let index = 0; index < 3; index += 1) {
      const sent = await completeMessage(
        service,
        {
          text: index < 2 ? "same words are still separate events" : "third handoff",
          attachmentIds: index === 0 ? [attachment.id] : [],
          clientMessageId: `handoff-client-${index}`,
        },
        `answer ${index}`,
        index === 0
          ? async (turn) => {
              await callSyntheticTool(service, turn);
              const result = await callAttachmentTool(service, turn, attachment.id);
              assert.match(result.contentItems[0].text, /stage 3 attachment/);
            }
          : null,
      );
      sourceThreadIds.push(sent.threadId);
      const result = await service.chat.manualHandoff({ maxRounds: 20 });
      assert.notEqual(result.destinationThreadId, result.sourceThreadId);
      assert.equal(remote.threads.get(result.sourceThreadId).archived, true);
      assert.equal(service.store.state.transition, null);
    }

    const mainUsers = service.store.events.filter(
      (event) => (event.lineId ?? "main") === "main" && event.type === "user.message",
    );
    assert.equal(mainUsers.length, 3);
    assert.notEqual(mainUsers[0].id, mainUsers[1].id);
    assert.equal(
      service.store.events.filter((event) => event.kind === "context_replay").every(
        (event) => mainUsers.some((source) => source.id === event.sourceEventId) ||
          service.store.events.some((source) => source.id === event.sourceEventId),
      ),
      true,
    );
    assert.equal(service.chat.snapshot().events.some((event) => event.kind === "context_replay"), false);
    assert.equal(service.chat.archives().archives.length, 3);
    assert.equal(service.chat.archives({ query: "third handoff" }).archives.length, 1);

    const secondThread = remote.threads.get(sourceThreadIds[1]);
    const firstInjectedUser = secondThread.injectedItems.find((item) => item.role === "user");
    const injectedReference = firstInjectedUser.content.find(
      (part) => part.type === "input_text" && part.text.includes("<local_attachment>"),
    );
    assert.ok(injectedReference);
    assert.equal(firstInjectedUser.content.some((part) => part.type === "input_text"), true);
    const originalReference = remote.turnStarts[0].input.find(
      (part) => part.type === "text" && part.text.includes("<local_attachment>"),
    );
    assert.ok(originalReference);
    assert.equal(injectedReference.text, originalReference.text);
    assert.ok(secondThread.injectedItems.some(
      (item) => item.type === "function_call" && item.name === "stage2_fixed_marker",
    ));
    assert.ok(secondThread.injectedItems.some(
      (item) => item.type === "function_call_output" && item.output === "STAGE2_DYNAMIC_TOOL_RESULT",
    ));
    assert.ok(secondThread.injectedItems.some(
      (item) => item.type === "function_call" && item.name === "read_local_attachment",
    ));
    assert.ok(secondThread.injectedItems.some(
      (item) => item.type === "function_call_output" && item.output.includes("stage 3 attachment"),
    ));
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("an uncertain handoff injection abandons that destination and recovers to a fresh task", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-recover-"));
  try {
    const remote = new Stage3Remote();
    let fail = true;
    const first = await makeService(root, remote, {
      faultInjector(name) {
        if (name === "afterHandoffHistoryAccepted" && fail) {
          fail = false;
          throw new Error("synthetic crash after history injection");
        }
      },
    });
    await completeMessage(first, { text: "recover handoff", clientMessageId: "recover-handoff" });
    await assert.rejects(first.chat.manualHandoff(), /synthetic crash/);
    const uncertainThreadId = first.store.state.transition.destinationThreadId;
    assert.equal(first.store.state.transition.phase, "injecting");
    first.chat.closing = true;
    first.transport.close();
    await first.store.flush();

    const second = await makeService(root, remote);
    assert.equal(remote.threads.get(uncertainThreadId).archived, true);
    assert.notEqual(second.store.state.currentThreadId, uncertainThreadId);
    assert.equal(second.store.state.transition, null);
    assert.ok(
      second.store.events.some(
        (event) => event.type === "handoff.destination_abandoned" && event.threadId === uncertainThreadId,
      ),
    );
    await second.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a current read-only branch re-attests successfully during process restart", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-branch-restart-ok-"));
  try {
    const remote = new Stage3Remote();
    const branch = await persistCurrentBranch(root, remote);
    const restarted = await makeService(root, remote);
    assert.equal(restarted.store.state.currentLineId, branch.id);
    assert.equal(restarted.store.state.currentThreadId, branch.currentThreadId);
    await restarted.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a current branch restart fails closed when resume attestation is widened", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-branch-restart-denied-"));
  try {
    const remote = new Stage3Remote();
    await persistCurrentBranch(root, remote);
    remote.corruptBranchResumeAttestation = true;
    const restarted = await constructService(root, remote);
    await assert.rejects(
      restarted.chat.init(),
      /resumed branch did not attest the required read-only permission profile/,
    );
    assert.equal(restarted.store.state.currentLineId.startsWith("branch:"), true);
    await restarted.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a read-only model branch switches repeatedly, stays isolated, and archives without merging", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage3-branch-"));
  try {
    const remote = new Stage3Remote();
    const service = await makeService(root, remote);
    await completeMessage(service, { text: "main before fork", clientMessageId: "main-before" });
    const branch = await service.chat.createBranch({ name: "Astra", model: "synthetic-astra" });
    assert.equal(branch.permissions.verified, true);
    assert.equal(branch.permissions.profileId, ":read-only");
    assert.equal(branch.permissions.approvalPolicy, "never");
    assert.equal(branch.permissions.sandbox, "readOnly");
    assert.equal(branch.permissions.networkAccess, false);
    assert.deepEqual(branch.permissions.dynamicToolAllowlist, [
      "stage2_fixed_marker",
      "read_local_attachment",
    ]);

    await service.chat.switchLine(branch.id);
    await completeMessage(service, { text: "branch only", clientMessageId: "branch-message" });
    assert.equal(remote.turnStarts.at(-1).approvalPolicy, "never");
    let blockedWrite;
    service.transport.emit(
      "serverRequest",
      {
        id: "branch-write-attempt",
        method: "item/fileChange/requestApproval",
        params: {
          threadId: branch.currentThreadId,
          turnId: "synthetic-branch-turn",
          itemId: "synthetic-file-change",
        },
      },
      {
        resolve(value) { blockedWrite = value; },
        reject(error) { throw error; },
      },
    );
    await waitFor(() => blockedWrite !== undefined);
    assert.deepEqual(blockedWrite, { decision: "decline" });
    await service.chat.switchLine("main");
    assert.equal(
      service.chat.snapshot({ lineId: "main" }).events.some(
        (event) => event.type === "user.message" && event.text === "branch only",
      ),
      false,
    );
    assert.equal(
      service.chat.snapshot({ lineId: branch.id }).events.some(
        (event) => event.type === "user.message" && event.text === "branch only",
      ),
      true,
    );

    await service.chat.switchLine(branch.id);
    await service.chat.switchLine("main");
    const archived = await service.chat.archiveBranch(branch.id);
    assert.equal(archived.status, "archived");
    assert.equal(remote.threads.get(branch.currentThreadId).archived, true);
    assert.equal(service.store.state.currentLineId, "main");
    const branchArchive = service.chat.archives().archives.find(
      (archive) => archive.archiveId === branch.archiveId,
    );
    assert.equal(branchArchive.archiveKind, "branch");
    assert.equal(
      service.chat.archive(branch.archiveId).events.some(
        (event) => event.type === "user.message" && event.text === "branch only",
      ),
      true,
    );
    await service.chat.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
