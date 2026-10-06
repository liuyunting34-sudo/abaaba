import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { appServerArgs } from "../src/app-server-transport.mjs";
import { createReadinessComposition, reopenReadinessComposition } from "../src/full-stack-m7/composition.mjs";
import { createBodyFreeReadinessProfile, buildRunManifest } from "../src/full-stack-m7/contracts.mjs";
import { reopenReadinessBundle, saveReadinessExternalIdentities } from "../src/full-stack-m7/lifecycle.mjs";
import { attestEffectiveReadinessConfig, attestReadinessThread, FullStackReadinessTransport } from "../src/full-stack-m7/runtime-attestation.mjs";

async function fixture(action) {
  const parent = path.resolve("runtime", "test-tmp");
  await mkdir(parent, { recursive: true });
  const temporary = await mkdtemp(path.join(parent, "readiness-runtime-repair-"));
  try {
    const composition = await createReadinessComposition({ profile: createBodyFreeReadinessProfile({ ownerRoot: path.join(temporary, "run"), seed: temporary }), allowBodyFreeSyntheticProviders: true });
    await action(composition, temporary);
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

test("readiness manifest separates model provider from transport and uses scoped config overrides", () => {
  const profile = createBodyFreeReadinessProfile({ ownerRoot: path.resolve("runtime", "identity-contract") });
  const manifest = buildRunManifest(profile);
  assert.equal(manifest.model.provider, "openai");
  assert.equal(manifest.runtime.transport, "codex-app-server-stdio");
  assert.deepEqual(appServerArgs({ configOverrides: { "memories.use_memories": false } }), ["app-server", "--stdio", "--disable", "hooks", "-c", "memories.use_memories=false"]);
});

test("runtime attestation fails closed on absent or different config/thread facts", () => {
  const profile = createBodyFreeReadinessProfile({ ownerRoot: path.resolve("runtime", "attestation-contract") });
  const config = { model: "gpt-5.6-sol", model_reasoning_effort: "medium", model_provider: "openai", memories: { use_memories: false, generate_memories: false } };
  const effectiveConfig = attestEffectiveReadinessConfig({ profile, response: { config } });
  const response = {
    thread: { id: "thread.synthetic.attestation", modelProvider: "openai" }, model: "gpt-5.6-sol", reasoningEffort: "medium", modelProvider: "openai",
    cwd: profile.roots.workspace, runtimeWorkspaceRoots: profile.permissions.writable_roots, approvalPolicy: "never",
    sandbox: { type: "workspaceWrite", writableRoots: profile.permissions.writable_roots, networkAccess: false },
  };
  assert.equal(attestReadinessThread({ profile, response, effectiveConfig }).runtime_verified, true);
  assert.equal(attestReadinessThread({ profile, response: { ...response, sandbox: { ...response.sandbox, writableRoots: profile.permissions.writable_roots.filter((root) => root !== profile.roots.workspace) } }, effectiveConfig }).status, "PASS");
  for (const patch of [{ model: "other-model" }, { model_provider: "codex-app-server-local" }, { memories: { use_memories: true, generate_memories: false } }, { memories: null }]) {
    assert.throws(() => attestEffectiveReadinessConfig({ profile, response: { config: { ...config, ...patch } } }), /mismatch/);
  }
  for (const patch of [{ reasoningEffort: "low" }, { modelProvider: "other" }, { runtimeWorkspaceRoots: [] }, { sandbox: { type: "readOnly" } }]) {
    assert.throws(() => attestReadinessThread({ profile, response: { ...response, ...patch }, effectiveConfig }), /mismatch/);
  }
});

test("real readiness transport rejects turn/start before any request without runtime attestation", async () => {
  const profile = createBodyFreeReadinessProfile({ ownerRoot: path.resolve("runtime", "unattested-contract") });
  const transport = new FullStackReadinessTransport({ composition: { profile } });
  await assert.rejects(transport.request("turn/start", { threadId: "thread.synthetic.unattested" }), /requires runtime attestation/);
  assert.equal(transport.nextId, 1);
  transport.runtimeAttestations.push({ status: "PASS" });
  await assert.rejects(transport.request("turn/start", { model: "other-model", effort: "medium", approvalPolicy: "never", cwd: profile.roots.workspace }), /cannot override/);
  assert.equal(transport.nextId, 1);
});

test("fresh backend process reopens adapters, dedupes audit, and tears down persisted ownership", async () => fixture(async (composition) => {
  await composition.memory.writeForeground({ actor: "nightg", inputMode: "authored_text", content: "body-free persisted foreground" });
  await composition.attachments.save({ name: "synthetic.txt", mimeType: "text/plain", dataBase64: Buffer.from("body-free").toString("base64") });
  await composition.dropbox.put({ actor: "nightg", name: "dropbox.txt", mimeType: "text/plain", generatedContent: "body-free" });
  await saveReadinessExternalIdentities({ profile: composition.profile, identities: { web_thread_id: "thread.synthetic.reopen", app_server_session_id: "session.synthetic.reopen" } });
  await composition.audit.record({ correlation_id: "shared-restart", coverage_key: "shared-restart", subsystem: "web", route: "start", trigger: "test", terminal_status: "PASS" });
  const child = spawn(process.execPath, [path.resolve("tests/helpers/full-stack-m7-reopen-worker.mjs"), composition.profile.owner_root, JSON.stringify(composition.profile.run), String(process.pid)], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const code = await new Promise((resolve, reject) => { child.on("error", reject); child.on("exit", resolve); });
  assert.equal(code, 0, output);
  assert.match(output, /PROCESS_REOPEN_AUDIT_DEDUPE_TEARDOWN_PASS/);
}));

test("reopen fails closed for mismatched owner/manifest or corrupted audit", async () => fixture(async (composition) => {
  const { profile } = composition;
  const ownerFile = path.join(profile.owner_root, "owner.json");
  const owner = JSON.parse(await readFile(ownerFile, "utf8"));
  await writeFile(ownerFile, JSON.stringify({ ...owner, epoch: owner.epoch + 1 }));
  await assert.rejects(reopenReadinessBundle({ ownerRoot: profile.owner_root }), /identity mismatch/);
  await writeFile(ownerFile, JSON.stringify(owner));
  await assert.rejects(reopenReadinessBundle({ ownerRoot: profile.owner_root, expectedRun: { ...profile.run, run_revision: 2 } }), /identity mismatch/);
  const manifestFile = path.join(profile.owner_root, "run-manifest.json");
  const manifest = JSON.parse(await readFile(manifestFile, "utf8"));
  await writeFile(manifestFile, JSON.stringify({ ...manifest, manifest_hash: "0".repeat(64) }));
  await assert.rejects(reopenReadinessBundle({ ownerRoot: profile.owner_root }), /identity mismatch/);
  await writeFile(manifestFile, JSON.stringify(manifest));
  await composition.audit.record({ correlation_id: "tamper", coverage_key: "tamper", subsystem: "web", route: "start", trigger: "test", terminal_status: "PASS" });
  const auditFile = composition.audit.file;
  await writeFile(auditFile, (await readFile(auditFile, "utf8")).replace('"coverage_key":"tamper"', '"coverage_key":"changed"'));
  await assert.rejects(reopenReadinessComposition({ ownerRoot: profile.owner_root }), /integrity mismatch/);
}));
