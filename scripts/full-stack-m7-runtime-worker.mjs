import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { once } from "node:events";
import { createApplication } from "../src/server.mjs";
import { createReadinessComposition, reopenReadinessComposition } from "../src/full-stack-m7/composition.mjs";
import { createBodyFreeReadinessProfile, sha256 } from "../src/full-stack-m7/contracts.mjs";
import { CurrentContextSnapshotAdapter } from "../src/full-stack-m7/context-snapshot.mjs";
import { executeOwnedTeardown, readReadinessExternalIdentities, rollbackFailedStartup } from "../src/full-stack-m7/lifecycle.mjs";
import { FullStackReadinessTransport } from "../src/full-stack-m7/runtime-attestation.mjs";

const [stage, rawRoot] = process.argv.slice(2);
if (!new Set(["start", "reopen"]).has(stage) || !rawRoot) throw new Error("worker requires start/reopen and a dedicated smoke root");
const root = path.resolve(rawRoot);
const ownerRoot = path.join(root, "run");
const evidenceDir = path.join(root, "evidence");
const resultFile = path.join(root, `${stage}.json`);
const baselineFile = path.join(root, "baseline.json");
let composition = null;
let app = null;
let transport = null;
let closing = false;
const notifications = [];
const unexpectedTools = [];

async function closeApplication() {
  if (!transport?.child) { if (app) await app.close(); app = null; return; }
  const child = transport.child;
  const exited = once(child, "exit");
  closing = true;
  if (app) await app.close(); else transport.close();
  app = null;
  await exited;
}

async function cleanup(reason) {
  if (!composition) return null;
  const identities = await readReadinessExternalIdentities(composition.profile);
  if (!transport?.ready) {
    transport = new FullStackReadinessTransport({ composition, requestTimeoutMs: 30_000 });
    await transport.start();
  }
  return (reason === "failure" ? rollbackFailedStartup : executeOwnedTeardown)({
    profile: composition.profile, evidenceDir,
    externalCleanup: {
      "thread.archive": async ({ identity }) => {
        assert.equal(identity, identities.web_thread_id);
        await transport.request("thread/archive", { threadId: identity });
      },
      "session.close": async ({ identity }) => {
        assert.equal(identity, transport.sessionId);
        await closeApplication();
      },
    },
  });
}

try {
  let baseline;
  if (stage === "start") {
    const context = new CurrentContextSnapshotAdapter().prepare({
      snapshotId: "context.synthetic.runtime-smoke", sourceThreadIdHash: sha256("body-free smoke source"),
      items: [{ id: "synthetic-context-1", type: "message", role: "user", content: [{ type: "input_text", text: "This is a body-free readiness fixture with no personal history." }] }],
    });
    composition = await createReadinessComposition({
      profile: createBodyFreeReadinessProfile({ ownerRoot, seed: path.basename(root), provider: "openai", contextSnapshot: context.descriptor }),
      contextItems: context.items, allowBodyFreeSyntheticProviders: true,
    });
    await composition.memory.writeForeground({ actor: "nightg", content: "Body-free foreground restart fixture.", inputMode: "authored_text" });
    const attachment = await composition.attachments.save({ name: "synthetic.txt", mimeType: "text/plain", dataBase64: Buffer.from("body-free reopen fixture").toString("base64") });
    await composition.dropbox.put({ actor: "nightg", name: "synthetic-dropbox.txt", mimeType: "text/plain", generatedContent: "body-free reopen dropbox" });
    baseline = { run: composition.profile.run, manifest_hash: composition.manifest.manifest_hash, attachment_id: attachment.id, backend_pid: process.pid };
  } else {
    baseline = JSON.parse(await readFile(baselineFile, "utf8"));
    assert.notEqual(process.pid, baseline.backend_pid);
    composition = await reopenReadinessComposition({ ownerRoot, expectedRun: baseline.run });
    assert.equal(composition.manifest.manifest_hash, baseline.manifest_hash);
    assert.ok(composition.attachments.get(baseline.attachment_id));
    assert.equal(composition.dropbox.list().length, 1);
    assert.equal(composition.memory.foregroundIndex().current.content, "Body-free foreground restart fixture.");
  }

  app = await createApplication({ fullStackComposition: composition, customAccessToken: "full-stack-readiness-runtime-smoke-001", transportFactory: () => {
    transport = new FullStackReadinessTransport({ composition, requestTimeoutMs: 60_000 });
    transport.on("notification", (event) => {
      notifications.push(event);
      if (new Set(["commandExecution", "fileChange", "dynamicToolCall"]).has(event.params?.item?.type)) unexpectedTools.push(event.params.item.type);
    });
    transport.on("serverRequest", (_event, response) => { unexpectedTools.push("serverRequest"); response.reject(new Error("body-free smoke does not permit tool requests")); });
    // Diagnostic text is never persisted: only the final error/status metadata is evidence.
    transport.on("disconnect", (error) => { if (!closing) console.error(error.message); });
    return transport;
  } });
  assert.ok(transport instanceof FullStackReadinessTransport);

  let detail;
  if (stage === "start") {
    const sent = await app.chat.sendMessage({ text: "Body-free readiness smoke. Reply exactly FULL_STACK_RUNTIME_OK. Do not use any tools, access files, or create agents.", clientMessageId: "client.synthetic.runtime-smoke" });
    const deadline = Date.now() + 120_000;
    while (!app.store.events.some((event) => event.type === "turn.completed" && event.turnId === sent.turnId) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
    const terminal = app.store.events.find((event) => event.type === "turn.completed" && event.turnId === sent.turnId);
    assert.equal(terminal?.status, "completed", "real synthetic turn must reach completed");
    assert.ok(app.store.events.some((event) => event.type === "assistant.delta"), "real stream delta is required");
    assert.ok(app.store.events.some((event) => event.type === "context.bootstrap.injected"));
    assert.equal(unexpectedTools.length, 0, "smoke must not use tools");
    const counted = await composition.audit.record({ correlation_id: "smoke.shared.coverage", coverage_key: "smoke.shared.coverage", subsystem: "web", route: "smoke", trigger: "body_free_runtime", terminal_status: "PASS" });
    assert.equal(counted.coverage_counted, true);
    baseline.thread_id = sent.threadId;
    baseline.app_server_pid = transport.child.pid;
    await writeFile(baselineFile, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
    detail = { initialize: "PASS", thread_start: "PASS", context_bootstrap: "PASS", stream_terminal: "PASS", backend_pid: process.pid, app_server_pid: transport.child.pid, runtime_attestation: transport.runtimeAttestations[0] };
    await closeApplication();
  } else {
    assert.equal(app.store.state.currentThreadId, baseline.thread_id);
    assert.equal(app.store.state.activeTurnId, null);
    assert.notEqual(transport.child.pid, baseline.app_server_pid);
    const read = await transport.request("thread/read", { threadId: baseline.thread_id, includeTurns: true });
    assert.ok(read.thread.turns.some((turn) => turn.status === "completed"));
    const duplicate = await composition.audit.record({ correlation_id: "smoke.shared.coverage", coverage_key: "smoke.shared.coverage", subsystem: "memory", route: "smoke-reopen", trigger: "body_free_runtime", terminal_status: "PASS" });
    assert.equal(duplicate.coverage_counted, false);
    assert.equal((await composition.audit.entries()).filter((event) => event.coverage_key === "smoke.shared.coverage" && event.coverage_counted).length, 1);
    const reconnect = app.createAdditionalServer();
    assert.ok(reconnect);
    detail = { process_reopen: "PASS", thread_resume: "PASS", browser_reconnect_surface: "PASS", audit_dedupe_after_reopen: "PASS", run_local_adapters_restored: "PASS", backend_pid: process.pid, app_server_pid: transport.child.pid, runtime_attestation: transport.runtimeAttestations[0] };
    const receipt = await cleanup("complete");
    assert.equal(receipt.status, "PASS");
    detail.teardown = "PASS";
    detail.teardown_receipt_hash = receipt.receipt_hash;
  }
  await writeFile(resultFile, `${JSON.stringify({ status: "PASS", ...detail, contains_private_body: false }, null, 2)}\n`, "utf8");
} catch (error) {
  let rollback = null;
  let rollbackError = null;
  try { rollback = await cleanup("failure"); } catch (failure) { rollbackError = failure.message; }
  await closeApplication().catch(() => {});
  await writeFile(resultFile, `${JSON.stringify({ status: "STOP", error: error.message, runtime_facts: error.runtimeFacts ?? null, rollback, rollback_error: rollbackError, contains_private_body: false }, null, 2)}\n`, "utf8");
  process.exitCode = 1;
}
