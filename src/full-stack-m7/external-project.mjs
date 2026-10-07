import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFile, writeFile, readdir, lstat } from "node:fs/promises";
import { createLivingComposition, livingProfile } from "./living.mjs";
import { CurrentContextSnapshotAdapter } from "./context-snapshot.mjs";
import { extractFrozenContext, FROZEN_CUTOFF } from "./frozen-context.mjs";
import { reopenReadinessBundle } from "./lifecycle.mjs";
import { sha256 } from "./contracts.mjs";
import { scanM7RuntimePathReferences } from "../memory/m7-runtime-bundle.mjs";

export const EXTERNAL_PROJECT = path.resolve("C:/Users/86130/Documents/灯下");
export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OLD_SOURCE = path.resolve("C:/Users/86130/Documents/NightG-Continuity-A");
export const saveJson = (file, data) => writeFile(file, `${JSON.stringify(data, null, 2)}\n`, "utf8");

export function requireExternalProject(root) {
  if (!root || !path.isAbsolute(root) || path.resolve(root) !== EXTERNAL_PROJECT) throw Error("project must be the exact authorized external absolute path");
  return EXTERNAL_PROJECT;
}

export async function assembleExternalProject(root) {
  requireExternalProject(root);
  const frozen = await extractFrozenContext();
  const context = new CurrentContextSnapshotAdapter().prepare({ snapshotId: `context.frozen.${randomUUID()}`, sourceThreadIdHash: sha256("019e58e5-58f1-7622-896c-8aebfa63f2d2"), items: frozen.items });
  const profile = livingProfile({ ownerRoot: root, seed: randomUUID(), contextSnapshot: context.descriptor, cutoff: FROZEN_CUTOFF, neutralRoom: true });
  const packaging = JSON.parse(execFileSync("git", ["show", "origin/qichi/archive-ingress-v2-20260927:docs/memory/M7_final_pre_freeze_packaging_manifest_20261004.json"], { cwd: REPO, encoding: "utf8", windowsHide: true }));
  const activeFiles = [
    { relative: "AGENTS.md", expected: packaging.current_state.agents_sha256 },
    { relative: "resources/persona/current.md", expected: packaging.current_state.persona_current_sha256 },
  ].map(item => ({ ...item, source: path.join(OLD_SOURCE, item.relative) }));
  for (const file of activeFiles) {
    if (createHash("sha256").update(await readFile(file.source)).digest("hex") !== file.expected) throw Error("frozen active source changed: STOP for Sol");
  }
  const frozenCopies = packaging.live_runtime.resources.map(item => ({ relative: item.target_relative_path, source: path.join(OLD_SOURCE, item.target_relative_path) }));
  const composition = await createLivingComposition({ profile, contextItems: context.items, frozenCopies, activeFiles });
  const bindings = {
    roots: profile.roots, archive: profile.roots.memory_store, diary: profile.roots.memory_store,
    foreground: path.join(profile.roots.runtime, "stage6-library-overlay/foreground-page"),
    daily_context: path.join(profile.roots.workspace, "state/conversation-intervals"), provider_environment: {},
    fallback: "NONE_FAIL_CLOSED", canonical_write_back: 0, old_m7_write_back: 0,
  };
  await saveJson(path.join(root, "provider-bindings.json"), bindings);
  await saveJson(path.join(root, "startup-evidence.json"), {
    status: "ASSEMBLED_NO_THREAD", contains_private_body: false,
    frozen_package: packaging.live_runtime.bundle_id, frozen_store: packaging.final_store.build_id,
    frozen_source_payload_sha256: frozen.payloadHash, frozen_source_ordered_ids_sha256: frozen.idsHash,
    model_turns_sent_by_qichi: 0, first_natural_message_sent: false,
  });
  return composition;
}

// One active-binding pass before the functional thread. No history text scan.
export async function checkExternalBindings(composition) {
  const { profile, continuity } = composition;
  const root = requireExternalProject(profile.owner_root);
  const reportFile = path.join(root, "active-binding-check.json");
  try { await readFile(reportFile); throw Error("active binding check already recorded; do not repeat"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const inside = value => path.resolve(value).startsWith(`${root}${path.sep}`);
  const settings = JSON.parse(await readFile(continuity.settingsFile, "utf8"));
  if (!Object.values(profile.roots).every(inside) || !profile.permissions.writable_roots.every(inside) ||
      ![settings.archive_dir, settings.library_dir, settings.event_log].every(inside) ||
      profile.permissions.canonical_write_back !== 0 || profile.permissions.canonical_fallback !== 0 || settings.session_id !== null) throw Error("active binding escaped external project or inherited a session");
  async function noLinks(current) {
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw Error("link/junction in new project: STOP for Sol");
    if (info.isDirectory()) for (const entry of await readdir(current)) await noLinks(path.join(current, entry));
  }
  await noLinks(root);
  const files = [path.join(root, "provider-bindings.json"), path.join(root, "run-manifest.json"),
    path.join(profile.roots.workspace, ".codex/config.toml"), path.join(profile.roots.workspace, ".codex/hooks.json"),
    continuity.settingsFile, path.join(profile.roots.workspace, "state/profile/profile.json"), path.join(profile.roots.library, "manifest.json")];
  const scan = await scanM7RuntimePathReferences({ files, canonicalRoots: [OLD_SOURCE, "C:/Users/86130/Documents/NightG-Continuity-A-control", "C:/Users/86130/Documents/黑风寨-大熊猫饲养计划", "C:/Users/86130/AppData/Local/V04Continuity/profiles/nightg-main"], runtimeRoot: root, sharedImmutableRoots: [path.dirname(continuity.pythonExe)] });
  if (scan.status !== "PASS") throw Error("active binding has an outside reference: STOP for Sol");
  const result = { status: "PASS", roots: profile.roots, canonical_writeback: 0, old_m7_writeback: 0, no_links: true, fallback: "NONE_FAIL_CLOSED", source: "one pre-functional active-binding check", contains_private_body: false };
  await saveJson(reportFile, result);
  return result;
}

export async function reopenExternalProject(root) {
  requireExternalProject(root);
  const { profile } = await reopenReadinessBundle({ ownerRoot: root });
  const saved = JSON.parse(await readFile(path.join(root, profile.model_environment.context_state_relative), "utf8"));
  return createLivingComposition({ profile, contextItems: saved.context_items, reopen: true });
}
