// Read-only: distinguish the accepted pre-freeze resource copies from later life.
import { createHash } from "node:crypto";
import { readFile, readdir, lstat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(execFileSync("git", ["show", "origin/qichi/archive-ingress-v2-20260927:docs/memory/M7_final_pre_freeze_packaging_manifest_20261004.json"], { cwd: repo, encoding: "utf8", windowsHide: true }));
const control = JSON.parse(await readFile("C:/Users/86130/Documents/NightG-Continuity-A-control/final-pre-freeze-packaging-private.json", "utf8"));
const owner = JSON.parse(await readFile("C:/Users/86130/Documents/NightG-Continuity-A-control/owner.json", "utf8"));
if (owner.test_only !== true || owner.bundle_id !== manifest.live_runtime.bundle_id || owner.root_identity !== manifest.live_runtime.root_identity) throw Error("old copy owner mismatch");
const live = path.resolve(control.live_root);
if (live !== path.resolve("C:/Users/86130/Documents/NightG-Continuity-A")) throw Error("unexpected old copy root");
async function identity(root) {
  const files = [];
  async function visit(current) {
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw Error("frozen source uses a link");
    if (info.isDirectory()) for (const entry of await readdir(current)) await visit(path.join(current, entry));
    else if (info.isFile()) files.push(current);
  }
  await visit(root);
  files.sort((a, b) => path.relative(root, a).localeCompare(path.relative(root, b)));
  const hash = createHash("sha256"); let bytes = 0;
  for (const file of files) {
    const raw = await readFile(file); bytes += raw.byteLength;
    const itemHash = createHash("sha256").update(raw).digest("hex");
    hash.update(`${path.relative(root, file).replaceAll("\\", "/")}\0${raw.byteLength}\0${itemHash}\n`);
  }
  return { file_count: files.length, bytes, tree_sha256: hash.digest("hex") };
}
const resources = [];
for (const frozen of manifest.live_runtime.resources) {
  const target = path.resolve(live, frozen.target_relative_path);
  if (!target.startsWith(`${live}${path.sep}`)) throw Error("resource escapes old copy root");
  const current = await identity(target);
  resources.push({ resource_id: frozen.resource_id, status: current.tree_sha256 === frozen.tree_sha256 && current.file_count === frozen.file_count && current.bytes === frozen.bytes ? "EXACT_FROZEN_COPY" : "CHANGED_SINCE_FREEZE", expected: { file_count: frozen.file_count, bytes: frozen.bytes, tree_sha256: frozen.tree_sha256 }, observed: current });
}
console.log(JSON.stringify({ status: resources.every((item) => item.status === "EXACT_FROZEN_COPY") ? "PASS" : "STOP", contains_private_body: false, read_only: true, source_copy_location: "original pre-freeze staging targets under old M7; no old-life state read", resources }, null, 2));
