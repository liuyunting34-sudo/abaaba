import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApplication } from "../src/server.mjs";
import { createReadinessComposition } from "../src/full-stack-m7/composition.mjs";
import { buildRunManifest, createBodyFreeReadinessProfile, sha256, validateReadinessProfile } from "../src/full-stack-m7/contracts.mjs";
import { CurrentContextSnapshotAdapter } from "../src/full-stack-m7/context-snapshot.mjs";
import { executeOwnedTeardown, readReadinessExternalIdentities } from "../src/full-stack-m7/lifecycle.mjs";
import { FullStackReadinessTransport } from "../src/full-stack-m7/runtime-attestation.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parent = path.join(repo, "runtime", "full-stack-m7-native-compaction");
await mkdir(parent, { recursive: true });
if (process.argv[2] === "--retry-cleanup") {
  const retryRoot = path.resolve(process.argv[3] ?? "");
  const relative = path.relative(parent, retryRoot);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("cleanup retry must name a dedicated owned smoke root");
  const evidenceFile = path.join(retryRoot, "evidence", "native-compaction-smoke.json");
  const previous = JSON.parse(await readFile(evidenceFile, "utf8"));
  for (const entry of previous.teardown.filter((item) => item.status !== "PASS")) {
    if (!new Set(["source", "destination"]).has(entry.fixture)) throw new Error("unknown smoke fixture");
    const ownerRoot = path.join(retryRoot, entry.fixture);
    const manifest = JSON.parse(await readFile(path.join(ownerRoot, "run-manifest.json"), "utf8"));
    const profile = validateReadinessProfile({ ...manifest, schema_version: "full-stack-m7-readiness-profile-v1", owner_root: ownerRoot });
    assert.equal(manifest.manifest_hash, buildRunManifest(profile).manifest_hash);
    const owner = JSON.parse(await readFile(path.join(ownerRoot, "owner.json"), "utf8"));
    assert.equal(owner.owner_root_hash, sha256(ownerRoot));
    const receiptFile = path.join(retryRoot, "evidence", `${profile.run.run_id}.teardown.json`);
    const old = JSON.parse(await readFile(receiptFile, "utf8"));
    assert.equal(old.receipt_hash, entry.receipt_hash);
    assert.ok(old.results.filter((item) => item.target_kind === "external").every((item) => new Set(["REMOVED", "NOT_CREATED"]).has(item.status)));
    assert.ok(old.results.filter((item) => item.status === "FAILED").every((item) => item.target_kind === "path" && item.error_code === "EBUSY"));
    await writeFile(`${receiptFile}.partial.json`, `${JSON.stringify(old, null, 2)}\n`, "utf8");
    const alreadyRemoved = (category) => async ({ identity }) => {
      assert.equal(old.results.find((item) => item.category === category)?.identity_hash, sha256(identity));
    };
    const retried = await executeOwnedTeardown({ profile, evidenceDir: path.join(retryRoot, "evidence"), reason: "COMPACTION_SMOKE_RETRY_LOCAL_CLEANUP", externalCleanup: {
      "thread.archive": alreadyRemoved("state.web_thread"), "session.close": alreadyRemoved("state.app_server_session"),
    } });
    entry.initial_status = entry.status;
    entry.initial_receipt_hash = entry.receipt_hash;
    entry.status = retried.status;
    entry.reason = retried.reason;
    entry.receipt_hash = retried.receipt_hash;
  }
  previous.checks.all_fixture_teardown = previous.teardown.every((item) => item.status === "PASS") ? "PASS" : "STOP";
  previous.cleanup_retry_additional_model_calls = 0;
  previous.status = !previous.error && Object.values(previous.checks).every((status) => status === "PASS") ? "PASS" : "STOP";
  await writeFile(evidenceFile, `${JSON.stringify(previous, null, 2)}\n`, "utf8");
  console.log(JSON.stringify(previous, null, 2));
  process.exit(previous.status === "PASS" ? 0 : 1);
}
const root = await mkdtemp(path.join(parent, "body-free-"));
const evidenceDir = path.join(root, "evidence");
const owned = [];
const RAW_COMPACTION = new Set(["compaction", "context_compaction"]);
const evidence = {
  schema_version: "full-stack-m7-native-compaction-smoke-v1", status: "STOP", finding: "FS-M7-READINESS-004",
  exact_model: "gpt-5.6-sol", effort: "medium", actual_model_provider: "openai",
  contains_private_body: false, canonical_access: false, checks: {}, teardown: [],
  recommendation: "STOP_FOR_SOL_REVIEW", local_evidence_root: root,
};

async function waitFor(predicate, label, timeoutMs = 150_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timeout waiting for ${label}`);
}

async function fixture(name, context = null) {
  const composition = await createReadinessComposition({
    profile: createBodyFreeReadinessProfile({ ownerRoot: path.join(root, name), seed: `${path.basename(root)}:${name}`, contextSnapshot: context?.descriptor ?? null }),
    contextItems: context?.items ?? [], allowBodyFreeSyntheticProviders: true,
  });
  const entry = { name, composition, transport: null, app: null, events: [], toolRequests: [] };
  owned.push(entry);
  return entry;
}

function connect(entry) {
  const transport = new FullStackReadinessTransport({ composition: entry.composition, requestTimeoutMs: 60_000 });
  transport.on("notification", (event) => {
    entry.events.push(event);
    if (new Set(["commandExecution", "fileChange", "dynamicToolCall"]).has(event.params?.item?.type)) entry.toolRequests.push(event.params.item.type);
  });
  transport.on("serverRequest", (_event, response) => { entry.toolRequests.push("serverRequest"); response.reject(new Error("native checkpoint smoke permits no tools")); });
  entry.transport = transport;
  return transport;
}

async function close(entry) {
  const child = entry.transport?.child;
  const exited = child ? once(child, "exit") : Promise.resolve();
  if (entry.app) await entry.app.close(); else entry.transport?.close();
  entry.app = null;
  await exited;
}

async function teardown(entry, failed) {
  const { composition } = entry;
  const identities = await readReadinessExternalIdentities(composition.profile);
  if (!entry.transport?.ready) await connect(entry).start();
  const receipt = await executeOwnedTeardown({
    profile: composition.profile, evidenceDir, reason: failed ? "COMPACTION_SMOKE_ROLLBACK" : "COMPACTION_SMOKE_COMPLETE",
    externalCleanup: {
      "thread.archive": async ({ identity }) => {
        assert.equal(identity, identities.web_thread_id);
        await entry.transport.request("thread/archive", { threadId: identity });
      },
      "session.close": async ({ identity }) => {
        assert.equal(identity, entry.transport.sessionId);
        await close(entry);
      },
    },
  });
  return { fixture: entry.name, status: receipt.status, reason: receipt.reason, receipt_hash: receipt.receipt_hash };
}

async function rawCheckpointHistory(source, sourceId, startResult, compactionOffset) {
  // Experimental raw events are an optional direct source; UI lifecycle markers are never a fallback.
  const raw = source.events.slice(compactionOffset)
    .filter((event) => event.params?.threadId === sourceId && event.method.toLowerCase().includes("raw") && RAW_COMPACTION.has(event.params?.item?.type))
    .map((event) => event.params.item);
  if (raw.length) return { items: raw, provenance: "actual app-server raw item notification" };

  // If compaction does not publish raw notifications, read only this smoke's exact rollout.
  const response = await source.transport.request("thread/read", { threadId: sourceId, includeTurns: false });
  assert.equal(response.thread.id, sourceId);
  assert.equal(path.resolve(response.thread.cwd), source.composition.profile.roots.workspace);
  const rolloutPath = response.thread.path ?? startResult.thread.path;
  if (!rolloutPath) throw new Error("actual source thread did not provide its owned rollout path");
  const records = (await readFile(rolloutPath, "utf8")).split(/\r?\n/u).filter(Boolean).map((line) => JSON.parse(line));
  const metadata = records.find((record) => record.type === "session_meta")?.payload;
  assert.equal(metadata?.id, sourceId, "only this synthetic source's rollout may be read");
  assert.equal(path.resolve(metadata.cwd), source.composition.profile.roots.workspace);
  const compacted = records.findLast((record) => record.type === "compacted");
  const history = compacted?.payload?.replacement_history;
  evidence.raw_source_record_shape = { record_types: [...new Set(records.map((record) => record.type))], compacted_payload_keys: Object.keys(compacted?.payload ?? {}), replacement_types: Array.isArray(history) ? history.map((item) => item.type) : [] };
  if (!Array.isArray(history) || !history.some((item) => RAW_COMPACTION.has(item.type) && typeof item.encrypted_content === "string" && item.encrypted_content.length > 0)) {
    throw new Error("native compaction produced no retrievable raw encrypted checkpoint; cannot claim bootstrap PASS");
  }
  return { items: history, provenance: "actual source rollout compacted.payload.replacement_history", rollout_path_hash: sha256(rolloutPath) };
}

let failed = false;
try {
  console.log(`Native compaction body-free evidence root: ${root}`);
  const source = await fixture("source");
  const transport = connect(source);
  await transport.start();
  const profile = source.composition.profile;
  const started = await transport.request("thread/start", {
    cwd: profile.roots.workspace, model: profile.model.name, modelProvider: profile.model.provider,
    approvalPolicy: "never", sandbox: "workspace-write", historyMode: "legacy", ephemeral: false,
    runtimeWorkspaceRoots: profile.permissions.writable_roots, experimentalRawEvents: true,
    config: { model_reasoning_effort: profile.model.effort, "memories.use_memories": false, "memories.generate_memories": false, "sandbox_workspace_write.writable_roots": profile.permissions.writable_roots, "sandbox_workspace_write.network_access": false },
  });
  const sourceId = started.thread.id;
  evidence.source_thread_id_hash = sha256(sourceId);
  await transport.request("thread/inject_items", { threadId: sourceId, items: [
    { id: "synthetic-source-user", type: "message", role: "user", content: [{ type: "input_text", text: "Body-free readiness fixture. The only verification marker is NATIVE_COMPACTION_BOOTSTRAP_OK. There is no personal history or file task." }] },
    { id: "synthetic-source-assistant", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "Synthetic verification marker noted: NATIVE_COMPACTION_BOOTSTRAP_OK.", annotations: [] }] },
  ] });
  const offset = source.events.length;
  await transport.request("thread/compact/start", { threadId: sourceId });
  const terminal = await waitFor(() => source.events.slice(offset).find((event) => event.method === "turn/completed" && event.params.threadId === sourceId), "native compaction terminal");
  assert.equal(terminal.params.turn.status, "completed", "actual compact operation must complete");
  assert.equal(source.toolRequests.length, 0);
  evidence.compaction_ui_marker_observed = source.events.slice(offset).some((event) => event.params?.item?.type === "contextCompaction");
  evidence.checks.actual_thread_compact_start = "PASS";
  console.log("source compaction terminal: PASS");

  const raw = await rawCheckpointHistory(source, sourceId, started, offset);
  const context = new CurrentContextSnapshotAdapter().prepare({ snapshotId: `context.synthetic.native.${sha256(path.basename(root)).slice(0, 20)}`, sourceThreadIdHash: sha256(sourceId), items: raw.items });
  const checkpoints = context.items.filter((item) => RAW_COMPACTION.has(item.type));
  assert.ok(checkpoints.some((item) => typeof item.encrypted_content === "string" && item.encrypted_content.length > 0));
  assert.equal(context.descriptor.native_compaction_count, checkpoints.length);
  assert.ok(context.items.every((item) => item.type !== "contextCompaction"));
  evidence.checkpoint_source = raw.provenance;
  evidence.source_rollout_path_hash = raw.rollout_path_hash ?? null;
  evidence.context_snapshot = context.descriptor;
  evidence.raw_checkpoint_metadata = checkpoints.map((item) => ({ type: item.type, id: item.id ?? null, item_hash: sha256(item), encrypted_content_hash: sha256(item.encrypted_content), encrypted_content_bytes: Buffer.byteLength(item.encrypted_content) }));
  evidence.checks.real_raw_checkpoint_acquired = "PASS";
  evidence.checks.raw_adapter_preserves_checkpoint = "PASS";

  const destination = await fixture("destination", context);
  destination.app = await createApplication({ fullStackComposition: destination.composition, customAccessToken: "native-compaction-body-free-smoke-001", transportFactory: () => connect(destination) });
  const sent = await destination.app.chat.sendMessage({ text: "This is the one body-free bootstrap verification turn. Reply exactly NATIVE_COMPACTION_BOOTSTRAP_OK. Use no tools, files, or agents.", clientMessageId: "client.synthetic.native-compaction" });
  evidence.destination_thread_id_hash = sha256(sent.threadId);
  assert.notEqual(sent.threadId, sourceId);
  const completed = await waitFor(() => destination.app.store.events.find((event) => event.type === "turn.completed" && event.turnId === sent.turnId), "destination terminal");
  assert.equal(completed.status, "completed");
  assert.ok(destination.app.store.events.some((event) => event.type === "assistant.delta"));
  const bootstrap = destination.app.store.events.find((event) => event.type === "context.bootstrap.injected");
  assert.equal(bootstrap?.payloadHash, context.descriptor.payload_hash);
  assert.equal(bootstrap.nativeCompactionCount, checkpoints.length);
  assert.equal(destination.toolRequests.length, 0);
  evidence.checks.fresh_destination_context_injection = "PASS";
  evidence.checks.destination_stream_terminal = "PASS";
  evidence.compact_operations = 1;
  evidence.source_regular_model_turns = 0;
  evidence.destination_model_turns = 1;
  console.log("fresh destination raw-checkpoint bootstrap: PASS");
} catch (error) {
  failed = true;
  evidence.error = error.message;
  evidence.failed_runtime_facts = error.runtimeFacts ?? null;
} finally {
  for (const entry of [...owned].reverse()) {
    try { evidence.teardown.push(await teardown(entry, failed)); }
    catch (error) { failed = true; evidence.teardown.push({ fixture: entry.name, status: "STOP", error: error.message }); }
    await close(entry).catch(() => {});
  }
  evidence.checks.all_fixture_teardown = evidence.teardown.length > 0 && evidence.teardown.every((receipt) => receipt.status === "PASS") ? "PASS" : "STOP";
  evidence.status = !failed && evidence.checks.all_fixture_teardown === "PASS" ? "PASS" : "STOP";
  await mkdir(evidenceDir, { recursive: true });
  await writeFile(path.join(evidenceDir, "native-compaction-smoke.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  // Only body-free metadata and hashes are printed/exported; opaque checkpoint stays out of evidence.
  console.log(JSON.stringify(evidence, null, 2));
  if (evidence.status !== "PASS") process.exitCode = 1;
}
