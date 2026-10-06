import { EventEmitter } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createApplication } from "../server.mjs";
import { createBodyFreeReadinessProfile, sha256 } from "./contracts.mjs";
import { CurrentContextSnapshotAdapter } from "./context-snapshot.mjs";
import { createReadinessComposition } from "./composition.mjs";
import { executeOwnedTeardown, initializeReadinessBundle, rollbackFailedStartup } from "./lifecycle.mjs";

class ReadinessTransport extends EventEmitter {
  constructor({ sessionId, threadId = "thread.synthetic.fullstack" }) {
    super();
    this.sessionId = sessionId;
    this.threadId = threadId;
    this.ready = false;
    this.turnOrdinal = 0;
    this.turns = [];
    this.injected = [];
  }
  async start() { this.ready = true; }
  async request(method, params) {
    if (method === "thread/start") return { thread: { id: this.threadId } };
    if (method === "thread/resume") return { thread: { id: params.threadId } };
    if (method === "thread/read") return { thread: { id: params.threadId, turns: this.turns.map((turn) => structuredClone(turn)) } };
    if (method === "thread/inject_items") { this.injected.push(structuredClone(params)); return { accepted: true }; }
    if (method === "turn/start") {
      const turn = { id: `turn.synthetic.${++this.turnOrdinal}`, status: "inProgress" };
      this.turns.push(turn);
      return { turn: { id: turn.id } };
    }
    if (method === "turn/interrupt") {
      const turn = this.turns.find((entry) => entry.id === params.turnId);
      if (turn) turn.status = "interrupted";
      return { turn: structuredClone(turn) };
    }
    if (method === "thread/archive") return { archived: true };
    throw new Error(`unexpected readiness transport method: ${method}`);
  }
  complete(turnId) {
    const turn = this.turns.find((entry) => entry.id === turnId);
    if (turn) turn.status = "completed";
    this.emit("notification", { method: "turn/completed", params: { threadId: this.threadId, turn: structuredClone(turn) } });
  }
  close() { this.ready = false; }
}

const waitFor = async (predicate, timeoutMs = 2_000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("timed out waiting for readiness state transition");
};

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export async function runBodyFreeReadinessDryRun({ allowedRoot, seed = "full-stack-m7-readiness-20261006" }) {
  const root = path.resolve(allowedRoot);
  const evidenceDir = path.join(root, "evidence");
  await mkdir(evidenceDir, { recursive: true });

  const context = new CurrentContextSnapshotAdapter().prepare({
    snapshotId: `context.synthetic.${sha256(`${seed}:snapshot`).slice(0, 20)}`,
    sourceThreadIdHash: sha256(`${seed}:source-thread`),
    items: [
      { id: "synthetic-user-1", type: "message", role: "user", content: [{ type: "input_text", text: "body-free synthetic turn" }] },
      { id: "synthetic-assistant-1", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "body-free synthetic reply", annotations: [] }] },
      { id: "synthetic-compaction-1", type: "compaction", encrypted_content: "body-free-native-compaction-fixture" },
      { id: "synthetic-developer-ignored", type: "message", role: "developer", content: [{ type: "input_text", text: "must not migrate" }] },
    ],
  });
  const profile = createBodyFreeReadinessProfile({ ownerRoot: path.join(root, "run"), seed, contextSnapshot: context.descriptor });
  const composition = await createReadinessComposition({
    profile,
    contextItems: context.items,
    allowBodyFreeSyntheticProviders: true,
  });
  const checks = [];
  const check = async (name, action) => {
    try {
      const detail = await action();
      checks.push({ name, status: "PASS", detail: detail ?? null });
      await composition.audit.record({ correlation_id: `dryrun.${name}`, coverage_key: `dryrun.${name}`, subsystem: "integration", route: name, trigger: "body_free_dry_run", terminal_status: "PASS" });
      return detail;
    } catch (error) {
      checks.push({ name, status: "FAILED", error: error.message });
      await composition.audit.record({ correlation_id: `dryrun.${name}`, coverage_key: `dryrun.${name}`, subsystem: "integration", route: name, trigger: "body_free_dry_run", terminal_status: "FAILED", finding_id: "FULLSTACK-DRYRUN-FAILURE" });
      throw error;
    }
  };

  let app = null;
  let lastTransport = null;
  try {
    await check("startup", async () => composition.attestation.status);
    await check("provider_tool_routing", async () => {
      const search = await composition.registry.execute("search_archive_history", { request_ref: "synthetic-r1", query: "synthetic" }, { correlationId: "route.archive", turnId: "turn.synthetic.route" });
      await composition.registry.execute("read_archive_history_segment", { request_ref: "synthetic-r3", locator_id: search.candidates[0].locator_id }, { correlationId: "route.archive.read", turnId: "turn.synthetic.route" });
      const diary = await composition.registry.execute("view_daily_context_ranges", { request_ref: "synthetic-r2", date: "2026-10-06", focus: "synthetic" }, { correlationId: "route.diary", turnId: "turn.synthetic.route" });
      await composition.registry.execute("read_daily_context_ranges", { request_ref: "synthetic-r2-read", range_id: diary.candidates[0].range_id, scope: "explicit_diary_read" }, { correlationId: "route.diary.read", turnId: "turn.synthetic.route" });
      return { archive: true, diary: true };
    });
    await check("ordinary_attachment", async () => {
      const entry = await composition.attachments.save({ name: "synthetic.txt", mimeType: "text/plain", dataBase64: Buffer.from("body-free synthetic attachment").toString("base64") });
      const read = await composition.registry.execute("read_local_attachment", { attachment_id: entry.id }, { correlationId: "attachment.read", turnId: "turn.synthetic.attachment" });
      if (!read.content.includes("body-free synthetic")) throw new Error("ordinary attachment was not readable");
      return { attachment_id_hash: sha256(entry.id) };
    });
    await check("dropbox_separation", async () => {
      const entry = await composition.registry.execute("put_dropbox_content", { name: "synthetic-dropbox.txt", mime_type: "text/plain", content: "body-free synthetic dropbox" }, { correlationId: "dropbox.put", turnId: "turn.synthetic.dropbox" });
      const listed = await composition.registry.execute("list_dropbox_items", {}, { correlationId: "dropbox.list", turnId: "turn.synthetic.dropbox" });
      if (!listed.items.some((item) => item.id === entry.id) || composition.profile.roots.dropbox === composition.profile.roots.attachments) throw new Error("dropbox lifecycle is not separate");
      return { dropbox_item_id_hash: sha256(entry.id) };
    });
    await composition.registry.execute("write_current_foreground_page", { content: "body-free synthetic foreground" }, { correlationId: "foreground.write", turnId: "turn.synthetic.foreground" });

    const firstTransport = new ReadinessTransport({ sessionId: "session.synthetic.1" });
    lastTransport = firstTransport;
    await check("web_profile_start", async () => {
      app = await createApplication({ fullStackComposition: composition, transportFactory: () => firstTransport, customAccessToken: "full-stack-readiness-token-001" });
      return {
        profile_kind: "full_stack_m7_readiness",
        model: app.chat.model,
        effort: app.chat.effort,
        provider_identity: app.memoryProvider.identity,
        sandbox_provider_used: false,
      };
    });
    await check("send_stream", async () => {
      const attachmentId = composition.attachments.getMany([])[0]?.id ?? [...composition.attachments.items.keys()][0];
      const sent = await app.chat.sendMessage({ text: "body-free synthetic send", attachmentIds: attachmentId ? [attachmentId] : [], clientMessageId: "client.synthetic.1" });
      const turnId = sent.turnId;
      firstTransport.emit("notification", { method: "item/agentMessage/delta", params: { threadId: firstTransport.threadId, turnId, itemId: "item.synthetic.1", delta: "synthetic stream" } });
      firstTransport.emit("notification", { method: "item/completed", params: { threadId: firstTransport.threadId, turnId, item: { id: "compaction.synthetic.1", type: "contextCompaction" } } });
      firstTransport.complete(turnId);
      await waitFor(() => app.store.state.activeTurnId === null);
      if (!app.store.events.some((event) => event.type === "assistant.delta") || !app.store.events.some((event) => event.type === "compaction.completed")) throw new Error("stream or compaction event was not persisted");
      const bootstrap = app.store.events.find((event) => event.type === "context.bootstrap.injected");
      const contextInjection = firstTransport.injected.find((entry) => entry.items.some((item) => new Set(["compaction", "context_compaction"]).has(item.type)));
      if (!bootstrap || !contextInjection || bootstrap.fixedNReplay !== false || bootstrap.bodyRecorded !== false) throw new Error("current context snapshot was not injected with native compaction preserved");
      return { stream: true, compaction: true, context_bootstrap: true };
    });
    await app.close();
    app = null;

    await check("restart_reconnect", async () => {
      const secondTransport = new ReadinessTransport({ sessionId: "session.synthetic.2", threadId: firstTransport.threadId });
      lastTransport = secondTransport;
      secondTransport.turns = firstTransport.turns.map((turn) => structuredClone(turn));
      const restarted = await createApplication({ fullStackComposition: composition, transportFactory: () => secondTransport, customAccessToken: "full-stack-readiness-token-001" });
      if (restarted.store.state.currentThreadId !== firstTransport.threadId) throw new Error("backend restart did not resume the synthetic thread");
      const browserReconnectSurface = restarted.createAdditionalServer();
      if (!browserReconnectSurface) throw new Error("browser reconnect surface is unavailable");
      await restarted.close();
      return { backend_restart: true, browser_reconnect: true };
    });

    await check("shared_audit_correlation", async () => {
      const correlation = "correlation.synthetic.shared";
      const web = await composition.audit.record({ correlation_id: correlation, coverage_key: correlation, subsystem: "web", route: "send", trigger: "synthetic", terminal_status: "PASS" });
      const memory = await composition.audit.record({ correlation_id: correlation, coverage_key: correlation, subsystem: "memory", route: "R1", trigger: "synthetic", terminal_status: "PASS" });
      if (web.coverage_counted !== true || memory.coverage_counted !== false) throw new Error("shared event was counted twice");
      return { duplicate_coverage_prevented: true };
    });

    await check("startup_failure_rollback", async () => {
      const failedProfile = createBodyFreeReadinessProfile({ ownerRoot: path.join(root, "failed-startup"), seed: `${seed}:failed` });
      await initializeReadinessBundle(failedProfile);
      const receipt = await rollbackFailedStartup({ profile: failedProfile, evidenceDir });
      if (receipt.status !== "PASS") throw new Error("failed startup rollback did not complete");
      return { receipt_hash: receipt.receipt_hash };
    });

    await composition.audit.record({ correlation_id: "dryrun.teardown", coverage_key: "dryrun.teardown", subsystem: "integration", route: "teardown", trigger: "body_free_dry_run", terminal_status: "STARTED" });
    const auditEntries = await composition.audit.entries();
    const externalCleanupState = { thread_archived: false, session_closed: false };
    const teardown = await executeOwnedTeardown({
      profile: composition.profile,
      evidenceDir,
      externalIdentities: {
        web_thread_id: firstTransport.threadId,
        app_server_session_id: lastTransport.sessionId,
      },
      externalCleanup: {
        "thread.archive": async ({ identity }) => {
          if (identity !== firstTransport.threadId) throw new Error("thread ownership mismatch");
          externalCleanupState.thread_archived = true;
        },
        "session.close": async ({ identity }) => {
          if (identity !== lastTransport.sessionId) throw new Error("session ownership mismatch");
          externalCleanupState.session_closed = true;
        },
      },
    });
    if (!externalCleanupState.thread_archived || !externalCleanupState.session_closed) throw new Error("external teardown did not close thread and session");
    checks.push({ name: "teardown", status: teardown.status === "PASS" ? "PASS" : "FAILED", detail: { receipt_hash: teardown.receipt_hash } });
    const status = checks.every((entry) => entry.status === "PASS") && teardown.status === "PASS" ? "PASS" : "STOP";
    const evidence = {
      schema_version: "full-stack-m7-readiness-evidence-v1",
      evidence_scope: "SYNTHETIC_INTERNAL_COMPOSITION_ONLY",
      actual_app_server_verified: false,
      status,
      run_id: profile.run.run_id,
      run_revision: profile.run.run_revision,
      epoch: profile.run.epoch,
      manifest_hash: composition.manifest.manifest_hash,
      startup_attestation: composition.attestation,
      context_snapshot: profile.context_snapshot,
      checks,
      audit_event_count: auditEntries.length,
      audit_integrity_hash: sha256(auditEntries),
      teardown_receipt_hash: teardown.receipt_hash,
      observations: ["M7-LIVE-RECALL-001 natural post-restart confirmation remains unobserved and non-blocking"],
      contains_private_body: false,
      recommendation: status === "PASS" ? "READINESS_PASS_STOP_FOR_FORMAL_RELEASE" : "STOP_FIX_READINESS",
    };
    const evidenceFile = path.join(evidenceDir, `${profile.run.run_id}.readiness.json`);
    await writeJson(evidenceFile, evidence);
    return { status, evidence, evidenceFile };
  } catch (error) {
    if (app) await app.close().catch(() => {});
    const receipt = await rollbackFailedStartup({ profile: composition.profile, evidenceDir }).catch(() => null);
    return {
      status: "STOP",
      error: error.message,
      rollback_receipt_hash: receipt?.receipt_hash ?? null,
      checks,
    };
  }
}
