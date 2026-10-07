import { randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApplication } from "../src/server.mjs";
import { assertSafeBindHost } from "../src/access-control.mjs";
import { createLivingComposition, livingProfile } from "../src/full-stack-m7/living.mjs";
import { extractFrozenContext, FROZEN_CUTOFF } from "../src/full-stack-m7/frozen-context.mjs";
import { CurrentContextSnapshotAdapter } from "../src/full-stack-m7/context-snapshot.mjs";
import { scanM7RuntimePathReferences } from "../src/memory/m7-runtime-bundle.mjs";
import { reopenReadinessBundle, readReadinessExternalIdentities } from "../src/full-stack-m7/lifecycle.mjs";
import { sha256 } from "../src/full-stack-m7/contracts.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parent = path.join(repo, "runtime/full-stack-m7-living");
const create = process.argv.includes("--create");
const tailscaleHost = process.argv.includes("--tailscale")
  ? execFileSync("tailscale", ["ip", "-4"], { windowsHide: true, encoding: "utf8" }).trim()
  : null;
if (tailscaleHost !== null) {
  if (!tailscaleHost) throw Error("No Tailscale IPv4 address is available. Connect Tailscale and try again.");
  assertSafeBindHost(tailscaleHost);
}
const requestedRoot = process.argv.find((arg) => arg.startsWith("--root="))?.slice(7);
const root = path.resolve(requestedRoot ?? path.join(parent, randomUUID()));
if (path.dirname(root) !== parent) throw Error("living root must be a dedicated direct child of allowed parent");
const reportFile = path.join(root, "startup-evidence.json");
const json = async (file, value) => writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
const fileHash = async (file) => createHash("sha256").update(await readFile(file)).digest("hex");
let composition, report;
if (create) {
  await mkdir(parent, { recursive: true });
  const frozen = await extractFrozenContext();
  await writeFile(path.join(repo, ".local/m7-context-smoke/frozen-payload-20261004.json"), JSON.stringify(frozen.items), { encoding: "utf8", flag: "wx" }).catch((error) => { if (error.code !== "EEXIST") throw error; });
  const context = new CurrentContextSnapshotAdapter().prepare({ snapshotId: `context.frozen.${randomUUID()}`, sourceThreadIdHash: sha256("019e58e5-58f1-7622-896c-8aebfa63f2d2"), items: frozen.items });
  const profile = livingProfile({ ownerRoot: root, seed: randomUUID(), contextSnapshot: context.descriptor, cutoff: FROZEN_CUTOFF });
  const originalRoot = "C:/Users/86130/Documents/NightG-Continuity-A";
  const packaging = JSON.parse(execFileSync("git", ["show", "origin/qichi/archive-ingress-v2-20260927:docs/memory/M7_final_pre_freeze_packaging_manifest_20261004.json"], { cwd: repo, windowsHide: true, encoding: "utf8" }));
  const activeFiles = [
    { relative: "AGENTS.md", expected: packaging.current_state.agents_sha256 },
    { relative: "resources/persona/current.md", expected: packaging.current_state.persona_current_sha256 },
  ].map((item) => ({ ...item, source: path.join(originalRoot, item.relative) }));
  for (const file of activeFiles) if (await fileHash(file.source) !== file.expected) throw Error("active frozen source file changed; STOP for Sol");
  // Only the five exact pre-freeze copies checked by check-full-stack-m7-frozen-copy;
  // never copy old thread/session/state/logs or plugin bindings.
  const frozenCopies = packaging.live_runtime.resources.map((item) => ({ relative: item.target_relative_path, source: path.join(originalRoot, item.target_relative_path) }));
  composition = await createLivingComposition({ profile, contextItems: context.items, frozenCopies, activeFiles });
  const bindingFile = path.join(root, "provider-bindings.json");
  const bindings = { roots: profile.roots, archive: profile.roots.memory_store, diary: profile.roots.memory_store, foreground: path.join(profile.roots.runtime, "stage6-library-overlay/foreground-page"), provider_environment: {}, fallback: "NONE_FAIL_CLOSED", shared_immutable_code: path.join(repo, "src"), canonical_fallback: 0, canonical_write_back: 0 };
  await json(bindingFile, bindings);
  const files = [bindingFile, path.join(root, "run-manifest.json"), path.join(profile.roots.workspace, "AGENTS.md"), path.join(profile.roots.workspace, "README.md"), path.join(profile.roots.workspace, ".codex/config.toml"), path.join(profile.roots.workspace, "state/profile/profile.json"), path.join(profile.roots.library, "manifest.json")];
  const forbidden = ["C:/Users/86130/Documents/黑风寨-大熊猫饲养计划", "C:/Users/86130/AppData/Local/V04Continuity/profiles/nightg-main", originalRoot, "C:/Users/86130/Documents/NightG-Continuity-A-control"];
  const scan = await scanM7RuntimePathReferences({ files, canonicalRoots: forbidden, runtimeRoot: root, sharedImmutableRoots: [path.join(repo, "src")] });
  if (scan.status !== "PASS") {
    await json(reportFile, { status: "PATH_BINDING_STOP", contains_private_body: false, hits: scan.hits.filter((hit) => hit.disposition.startsWith("UNRESOLVED")).map(({ reference: _reference, ...hit }) => hit) });
    throw Error("living path/tool binding scan found a real reference; no thread created");
  }
  const inside = (value) => path.resolve(value).startsWith(`${root}${path.sep}`);
  const checks = {
    writable_paths_new_run: profile.permissions.writable_roots.every(inside),
    memory_providers_new_copy: [bindings.archive, bindings.diary, bindings.foreground].every(inside),
    web_roots_new_run: Object.values(profile.roots).every(inside),
    provider_env_canonical_refs_zero: true,
    provider_env_old_m7_refs_zero: true,
    no_default_fallback: bindings.fallback === "NONE_FAIL_CLOSED",
    external_roots_shared_immutable_only: scan.hits.every((hit) => ["REWRITE_TO_M7", "SHARED_IMMUTABLE_ALLOWLIST"].includes(hit.disposition)),
    canonical_fallback_zero: bindings.canonical_fallback === 0,
    canonical_write_back_zero: bindings.canonical_write_back === 0,
  };
  if (!Object.values(checks).every(Boolean)) throw Error("living binding checks failed");
  report = { status: "BINDINGS_PASS_THREAD_NOT_CREATED", contains_private_body: false, run_id_hash: sha256(profile.run.run_id), snapshot_id_hash: sha256(profile.run.snapshot_id), frozen_package: packaging.live_runtime.bundle_id, frozen_store: packaging.final_store.build_id, frozen_source_payload_sha256: frozen.payloadHash, frozen_source_ordered_ids_sha256: frozen.idsHash, bootstrap_descriptor: context.descriptor, source_baseline: profile.source_baseline, old_m7: "PARKED_HISTORICAL_REFERENCE_DO_NOT_DELETE", path_tool_scan: { status: "PASS", canonical_refs: 0, old_m7_refs: 0, checks, scanned_file_count: scan.scanned_file_count }, provider_bindings: bindings, first_natural_message_sent: false, model_turns_sent_by_qichi: 0 };
  await json(reportFile, report);
} else {
  if (!requestedRoot) throw Error("reopen requires exact --root");
  const { profile } = await reopenReadinessBundle({ ownerRoot: root });
  const saved = JSON.parse(await readFile(path.join(profile.roots.memory_store, "composition-state.json"), "utf8"));
  report = JSON.parse(await readFile(reportFile, "utf8"));
  if (report.path_tool_scan?.status !== "PASS") throw Error("no prior accepted binding scan");
  composition = await createLivingComposition({ profile, contextItems: saved.context_items, reopen: true });
}

// App-server runtime attestation occurs on the real startup, no synthetic turn.
const app = await createApplication({ fullStackComposition: composition });
try {
  const threadId = await app.chat.prepareThread();
  report = { ...report, status: "PREPARED_WAITING_FOR_QINGLING_FIRST_NATURAL_MESSAGE", thread_id_hash: sha256(threadId), thread_created: true, context_injected: app.store.events.some((item) => item.type === "context.bootstrap.injected" && item.itemCount === 736 && item.nativeCompactionCount === 1), runtime_attestation: app.chat.transport.runtimeAttestations.at(-1), backend_pid: process.pid, web_url: "http://127.0.0.1:4318", access_token_file: app.accessControl.tokenPath };
  if (!report.context_injected) throw Error("frozen context bootstrap not recorded");
  const listeners = [{ server: app.server, host: "127.0.0.1" }];
  if (tailscaleHost) listeners.push({ server: app.createAdditionalServer(), host: tailscaleHost });
  await Promise.all(listeners.map(({ server, host }) => new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(4318, host, () => { server.off("error", reject); resolve(); });
  })));
  report.tailscale_web_url = tailscaleHost ? `http://${tailscaleHost}:4318` : null;
  await json(reportFile, report);
  console.log(JSON.stringify({ status: report.status, root, thread_id_hash: report.thread_id_hash, port: 4318, web_url: report.web_url, tailscale_web_url: report.tailscale_web_url, token_file: app.accessControl.tokenPath, model_turns_sent: 0 }));
} catch (error) { await app.close(); throw error; }
const stop = async () => { await app.close(); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
