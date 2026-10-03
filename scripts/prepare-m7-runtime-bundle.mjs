import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createM7RuntimeBundleSkeleton, defineM7PathMap, defineM7ResourceInventory, repoSafeM7ResourceInventory } from "../src/memory/m7-runtime-bundle.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const local = (...parts) => path.join(repo, ".local", "m7-precutover", ...parts);
const docs = (...parts) => path.join(repo, "docs", "memory", ...parts);
const NIGHTG = "C:\\Users\\86130\\Documents\\黑风寨-大熊猫饲养计划";
const QICHI = "C:\\Users\\86130\\Documents\\黑风寨养熊基地";
const V04_PROFILE = "C:\\Users\\86130\\AppData\\Local\\V04Continuity\\profiles\\nightg-main";
const BUNDLE_ID = "m7.bundle.20261004.pre-freeze.001";
const allowedRoot = local("runtime-bundles"), bundleRoot = path.join(allowedRoot, BUNDLE_ID);
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
async function observe(sourcePath) {
  const info = await stat(sourcePath), base = { exists: true, source_kind: info.isDirectory() ? "directory" : "file" };
  if (info.isFile()) { const raw = await readFile(sourcePath); return { ...base, bytes: raw.byteLength, sha256: sha256(raw) }; }
  return { ...base, immediate_entry_count: (await readdir(sourcePath)).length };
}
async function resource(resource_id, classification, source_path = null, bundle_target = null, notes = null) {
  return { resource_id, classification, ...(source_path ? { source_path, observation: await observe(source_path) } : {}), ...(bundle_target ? { bundle_target } : {}), ...(notes ? { notes } : {}) };
}

const resources = [
  await resource("nightg/project-readme", "M7_LOCAL_READONLY_COPY", path.join(NIGHTG, "README.md"), "workspace/README.md", "rewrite canonical absolute paths to logical M7 resources"),
  await resource("nightg/agents-current", "M7_LOCAL_READONLY_COPY", path.join(NIGHTG, "AGENTS.md"), "workspace/AGENTS.md"),
  await resource("nightg/project-config", "M7_LOCAL_READONLY_COPY", path.join(NIGHTG, ".codex", "config.toml"), "workspace/.codex/config.toml"),
  await resource("nightg/project-hooks", "DISABLED_OR_TEST_OBJECT_ONLY", path.join(NIGHTG, ".codex", "hooks.json"), null, "canonical hook hardcodes current session and canonical co-reading roots; generate an M7-local replacement"),
  await resource("nightg/life-archive", "M7_LOCAL_MUTABLE", path.join(NIGHTG, "NightG记忆库"), "workspace/NightG记忆库"),
  await resource("nightg/dropbox", "M7_LOCAL_MUTABLE", path.join(NIGHTG, "黑风寨递物箱"), "data/dropbox"),
  await resource("nightg/house-games", "M7_LOCAL_MUTABLE", path.join(NIGHTG, "黑风寨小屋游戏"), "workspace/黑风寨小屋游戏", "preserve the relative image link into the M7-local NightG记忆库 copy"),
  await resource("nightg/temporary-games", "M7_LOCAL_MUTABLE", path.join(NIGHTG, "临时试玩"), "workspace/临时试玩"),
  await resource("qichi/v04-library", "M7_LOCAL_MUTABLE", path.join(QICHI, "AI人格连续系统", "06_资料库"), "data/v04-library"),
  await resource("qichi/v04-capability-map", "M7_LOCAL_READONLY_COPY", path.join(QICHI, "AI人格连续系统", "00_方案", "V0.4_桌面端单入口能力地图_20260715.md"), "workspace/resources/guidance/v04-capability-map.md"),
  await resource("qichi/current-handoff", "M7_LOCAL_READONLY_COPY", path.join(QICHI, "AI人格连续系统", "06_资料库", "05_承接材料", "当前轻量承接包.md"), "workspace/resources/handoff/current.md"),
  await resource("qichi/migration-v5", "M7_LOCAL_READONLY_COPY", path.join(QICHI, "AI人格连续系统", "06_资料库", "05_承接材料", "NightG迁移文档_v5.0.md"), "workspace/resources/handoff/migration-v5.md"),
  await resource("qichi/persona-current-manifest", "M7_LOCAL_READONLY_COPY", path.join(QICHI, "AI人格连续系统", "06_资料库", "09_AI自我记录", "人格自述", "当前人格自述.json"), "workspace/resources/persona/current-manifest.json"),
  await resource("qichi/coreading-state", "M7_LOCAL_MUTABLE", path.join(QICHI, "自生日常游戏世界", "runtime-data", "formal-coreading"), "state/tools/coreading"),
  await resource("qichi/coreading-library", "M7_LOCAL_READONLY_COPY", path.join(QICHI, "自生日常游戏世界", "assets", "coreading-library"), "workspace/resources/coreading-library"),
  await resource("profile/v04-nightg-main", "DISABLED_OR_TEST_OBJECT_ONLY", V04_PROFILE, null, "canonical profile hardcodes both projects, current visible-history session, and canonical archive path; derive an M7 profile"),
  await resource("code/v04-continuity", "SHARED_IMMUTABLE_CODE", "C:\\Users\\86130\\plugins\\v04-continuity", null, "share executable code only; bind an M7-local profile"),
  await resource("code/nightg-coreading", "SHARED_IMMUTABLE_CODE", "C:\\Users\\86130\\plugins\\nightg-coreading", null, "stdio process; roots are explicit arguments; no fixed port"),
  await resource("code/gemini-media-adapter", "DISABLED_OR_TEST_OBJECT_ONLY", path.join(QICHI, "AI人格连续系统", "05_原型工具", "openrouter_gemini_mcp"), null, "current code hardcodes canonical 给NightG; parameterize an M7 delivery root before enablement; do not copy API secret"),
  await resource("external/openrouter-gemini", "EXTERNAL_LIVE_CAPABILITY", null, null, "OPENROUTER_API_KEY remains external environment configuration"),
  await resource("external/galatea-garden", "EXTERNAL_LIVE_CAPABILITY"),
  await resource("external/rhysen", "EXTERNAL_LIVE_CAPABILITY"),
  await resource("external/lutopia", "EXTERNAL_LIVE_CAPABILITY"),
  await resource("external/nightg-virtual-base", "EXTERNAL_LIVE_CAPABILITY"),
];

const navigation_edges = [
  ["nightg/project-readme", "nightg/agents-current", "MAP_TO_M7"],
  ["nightg/project-readme", "nightg/life-archive", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "nightg/dropbox", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "nightg/house-games", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "nightg/temporary-games", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "qichi/v04-library", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "qichi/current-handoff", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "qichi/migration-v5", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "qichi/persona-current-manifest", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-readme", "external/galatea-garden", "EXTERNAL_CAPABILITY"],
  ["nightg/project-readme", "external/rhysen", "EXTERNAL_CAPABILITY"],
  ["nightg/project-readme", "external/lutopia", "EXTERNAL_CAPABILITY"],
  ["nightg/project-readme", "external/nightg-virtual-base", "EXTERNAL_CAPABILITY"],
  ["qichi/v04-library", "qichi/v04-capability-map", "REWRITE_TO_LOGICAL_RESOURCE"],
  ["nightg/project-hooks", "qichi/coreading-state", "DISABLE"],
  ["nightg/project-hooks", "qichi/coreading-library", "DISABLE"],
  ["code/gemini-media-adapter", "external/openrouter-gemini", "EXTERNAL_CAPABILITY"],
].map(([from, to, disposition]) => ({ from, to, disposition }));

const findings = [
  { finding_id: "M7-PATH-001", status: "MUST_REWRITE", fact: "NightG README contains canonical absolute paths into the Qichi project", action: "M7 README uses logical resource names and bundle-relative paths" },
  { finding_id: "M7-PATH-002", status: "MUST_REPLACE", fact: "NightG hooks.json binds the current session and canonical co-reading data/library roots", action: "generate an M7-only hook config with M7 state and snapshot library roots" },
  { finding_id: "M7-PATH-003", status: "MUST_DERIVE_PROFILE", fact: "V0.4 nightg-main profile binds canonical project/library/archive/session paths", action: "derive a run-local profile; never reuse nightg-main" },
  { finding_id: "M7-PATH-004", status: "READY_FOR_ISOLATED_ROOT", fact: "dropbox currently contains content directories only; no local daemon/port/lock/cache was observed there", action: "use M7-local inbox/outbox/work/cache and inspect adapter config before enablement" },
  { finding_id: "M7-PATH-005", status: "EXTERNAL_SECRET", fact: "Gemini media adapter consumes OPENROUTER_API_KEY from the environment", action: "keep the secret external; do not write it into bundle files" },
  { finding_id: "M7-PATH-006", status: "MUST_PARAMETERIZE_OR_DISABLE", fact: "Gemini media server and both Python bridges hardcode the canonical 给NightG directory", action: "bind an M7-local delivery root before enabling the tool; otherwise keep it disabled" },
];

const inventory = defineM7ResourceInventory({ resources, navigation_edges, findings });
const pathMap = defineM7PathMap({ paths: {
  runtime_root: ".", workspace_root: "workspace", data_root: "data",
  agents_current: "workspace/AGENTS.md", agents_history: "workspace/resources/agents/history",
  persona_current: "workspace/resources/persona/current.md", persona_history: "workspace/resources/persona/history",
  foreground_current: "data/foreground/current.json", foreground_history: "data/foreground/history",
  diary_root: "data/v04-library/01_日记", ledger_root: "workspace/NightG记忆库/黑风寨小账本.md",
  memory_root: "data/memory", dropbox_root: "data/dropbox", dropbox_inbox: "data/dropbox/inbox",
  dropbox_outbox: "data/dropbox/outbox", dropbox_work: "data/dropbox/work", dropbox_cache: "data/dropbox/cache",
  tool_state_root: "state/tools", tmp_root: "tmp", log_root: "logs",
} });

await mkdir(allowedRoot, { recursive: true });
const bundle = await createM7RuntimeBundleSkeleton({ allowedRoot, bundleRoot, bundleId: BUNDLE_ID, pathMap, resourceInventory: inventory });
const privateOutput = local("resource-inventory", "private-resource-inventory.json");
await mkdir(path.dirname(privateOutput), { recursive: true }); await writeFile(privateOutput, `${JSON.stringify(inventory, null, 2)}\n`, "utf8");
const safe = repoSafeM7ResourceInventory(inventory);
const report = {
  schema_version: "m7-resource-path-bundle-readiness-v1", bundle_id: BUNDLE_ID, inventory: safe,
  path_map: pathMap, bundle: { test_only: true, relative_root: path.relative(repo, bundle.bundle_root), resource_count: bundle.resource_count, source_copy_performed: false, branch_point_frozen: false, m7_started: false },
  dropbox: { independent_root_created: true, inbox_created: true, outbox_created: true, work_created: true, cache_created: true, canonical_dropbox_reused: false },
  secrets: { copied_into_bundle: false, provider_key_source: "EXTERNAL_ENVIRONMENT_ONLY" },
  gates: { RESOURCE_PATH_INVENTORY_COMPLETE: true, PATH_MAP_SKELETON_READY: true, SOURCE_SNAPSHOT_COPIES_FINALIZED: false, FULL_INTEGRATION_AUDIT_STARTED: false, BRANCH_POINT_FROZEN: false, M7_STARTED: false },
};
report.evidence_hash = sha256(Buffer.from(JSON.stringify(report)));
await writeFile(docs("M7_resource_path_inventory_and_bundle_readiness_20261004.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ bundle_id: BUNDLE_ID, resources: resources.length, findings: findings.length, bundle_root: bundle.bundle_root, source_copy_performed: false, m7_started: false }, null, 2));
