import { createHash, randomUUID } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, writeFile } from "node:fs/promises";
import path from "node:path";

function inside(root, candidate) {
  return candidate === root || candidate.startsWith(`${root}${path.sep}`);
}

function explicitChild(root, candidate, label) {
  if (!path.isAbsolute(root) || !path.isAbsolute(candidate)) {
    throw new Error(`${label} requires explicit absolute paths`);
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(candidate);
  if (resolved === resolvedRoot || !inside(resolvedRoot, resolved)) {
    throw new Error(`${label} must stay inside the explicit W8 isolation root`);
  }
  return resolved;
}

async function physicalChild(root, candidate, label) {
  const physicalRoot = await realpath(root);
  const physicalCandidate = await realpath(candidate);
  if (physicalCandidate === physicalRoot || !inside(physicalRoot, physicalCandidate)) {
    throw new Error(`${label} physically escapes the W8 isolation root`);
  }
  return physicalCandidate;
}

async function emptyOrMissing(directory) {
  try {
    return (await readdir(directory)).length === 0;
  } catch (error) {
    if (error.code === "ENOENT") return true;
    throw error;
  }
}

function assertSeparated(left, right) {
  if (inside(left, right) || inside(right, left)) {
    throw new Error("W8 runtime and backup roots must not overlap");
  }
}

async function sha256(filePath) {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

async function atomicJson(filePath, value) {
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, filePath);
}

async function copyRuntimeTree(sourceRoot, destinationRoot) {
  const files = [];
  const omittedDerivedCaches = [];
  async function visit(relative = "") {
    const source = path.join(sourceRoot, relative);
    const stat = await lstat(source);
    if (stat.isSymbolicLink()) throw new Error(`W8 snapshot refuses symbolic links: ${relative || "."}`);
    if (stat.isDirectory()) {
      if (relative && path.basename(relative) === "derived-cache") {
        omittedDerivedCaches.push(relative.split(path.sep).join("/"));
        return;
      }
      await mkdir(path.join(destinationRoot, relative), { recursive: true });
      for (const name of (await readdir(source)).sort()) await visit(path.join(relative, name));
      return;
    }
    if (!stat.isFile()) throw new Error(`W8 snapshot refuses non-file runtime entry: ${relative}`);
    const destination = path.join(destinationRoot, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(source, destination);
    files.push({ path: relative.split(path.sep).join("/"), size: stat.size, sha256: await sha256(destination) });
  }
  await visit();
  return { files, omittedDerivedCaches };
}

async function verifyManifestFiles(root, files) {
  for (const entry of files) {
    const relative = String(entry.path).split("/").join(path.sep);
    const filePath = path.resolve(root, relative);
    if (!inside(path.resolve(root), filePath)) throw new Error("W8 snapshot manifest path escapes its root");
    if (await sha256(filePath) !== entry.sha256) throw new Error(`W8 snapshot hash mismatch: ${entry.path}`);
  }
}

async function rebaseKnownIndexes(runtimeRoot) {
  const rebased = [];
  const indexes = [
    {
      name: "ordinary-attachments",
      file: path.join(runtimeRoot, "attachments", "attachments.json"),
      map: (entry) => ({ ...entry, path: path.join(runtimeRoot, "attachments", `${entry.sha256}.blob`) }),
    },
    {
      name: "handoff-box",
      file: path.join(runtimeRoot, "w7-sandbox", "handoff-box", "items.json"),
      map: (entry) => ({ ...entry, path: path.join(runtimeRoot, "w7-sandbox", "handoff-box", "blobs", `${entry.id}.blob`) }),
    },
  ];
  for (const index of indexes) {
    let entries;
    try {
      entries = JSON.parse(await readFile(index.file, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    if (!Array.isArray(entries)) throw new Error(`W8 restored ${index.name} index is invalid`);
    const mapped = entries.map(index.map);
    for (const entry of mapped) {
      const physical = path.resolve(entry.path);
      if (!inside(path.resolve(runtimeRoot), physical)) throw new Error(`W8 restored ${index.name} path escapes runtime`);
      const stat = await lstat(physical);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`W8 restored ${index.name} blob is invalid`);
    }
    await atomicJson(index.file, mapped);
    rebased.push(index.name);
  }
  return rebased;
}

export async function backupW8Runtime({ isolationRoot, runtimeRoot, sandboxRoot, backupRoot, runtimeActive } = {}) {
  if (runtimeActive !== false) throw new Error("W8 test-only backup requires an explicitly stopped runtime");
  const isolation = path.resolve(isolationRoot);
  const runtime = explicitChild(isolation, runtimeRoot, "W8 runtime root");
  const sandbox = explicitChild(runtime, sandboxRoot, "W8 sandbox root");
  const backup = explicitChild(isolation, backupRoot, "W8 backup target");
  assertSeparated(runtime, backup);
  await physicalChild(isolation, runtime, "W8 runtime root");
  await physicalChild(runtime, sandbox, "W8 sandbox root");
  if (!await emptyOrMissing(backup)) throw new Error("W8 backup target must be empty");
  await mkdir(backup, { recursive: true });
  await physicalChild(isolation, backup, "W8 backup target");
  const payloadRoot = path.join(backup, "runtime");
  const copied = await copyRuntimeTree(runtime, payloadRoot);
  const manifest = {
    schemaVersion: 1,
    kind: "w8_test_only_runtime_snapshot",
    sandboxRelativePath: path.relative(runtime, sandbox).split(path.sep).join("/"),
    files: copied.files,
    omittedDerivedCaches: copied.omittedDerivedCaches,
    realNightGData: false,
    m7Runtime: false,
  };
  await atomicJson(path.join(backup, "manifest.json"), manifest);
  return structuredClone(manifest);
}

export async function restoreW8Runtime({ isolationRoot, backupRoot, targetRuntimeRoot, targetSandboxRoot, targetRuntimeActive } = {}) {
  if (targetRuntimeActive !== false) throw new Error("W8 test-only restore requires an explicitly stopped target runtime");
  const isolation = path.resolve(isolationRoot);
  const backup = explicitChild(isolation, backupRoot, "W8 backup source");
  const target = explicitChild(isolation, targetRuntimeRoot, "W8 restore target");
  const targetSandbox = explicitChild(target, targetSandboxRoot, "W8 restored sandbox root");
  assertSeparated(target, backup);
  await physicalChild(isolation, backup, "W8 backup source");
  if (!await emptyOrMissing(target)) throw new Error("W8 restore target must be empty");
  const manifest = JSON.parse(await readFile(path.join(backup, "manifest.json"), "utf8"));
  if (manifest?.schemaVersion !== 1 || manifest.kind !== "w8_test_only_runtime_snapshot" || !Array.isArray(manifest.files)) {
    throw new Error("W8 snapshot manifest is invalid");
  }
  const expectedSandbox = path.resolve(target, String(manifest.sandboxRelativePath).split("/").join(path.sep));
  if (expectedSandbox !== targetSandbox) throw new Error("W8 restore sandbox path does not match the snapshot manifest");
  const payloadRoot = path.join(backup, "runtime");
  await verifyManifestFiles(payloadRoot, manifest.files);
  await mkdir(target, { recursive: true });
  for (const entry of manifest.files) {
    const relative = String(entry.path).split("/").join(path.sep);
    const destination = path.join(target, relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(payloadRoot, relative), destination);
  }
  await verifyManifestFiles(target, manifest.files);
  const rebasedIndexes = await rebaseKnownIndexes(target);
  for (const relative of manifest.omittedDerivedCaches ?? []) {
    await mkdir(path.join(target, String(relative).split("/").join(path.sep)), { recursive: true });
  }
  await physicalChild(isolation, target, "W8 restore target");
  await physicalChild(target, targetSandbox, "W8 restored sandbox root");
  return {
    fileCount: manifest.files.length,
    sandboxRoot: targetSandbox,
    rebuiltDerivedCaches: [...(manifest.omittedDerivedCaches ?? [])],
    rebasedIndexes,
  };
}
