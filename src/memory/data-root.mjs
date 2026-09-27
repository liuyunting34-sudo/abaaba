import { mkdir, realpath } from "node:fs/promises";
import path from "node:path";

export const MEMORY_DATA_LAYOUT = Object.freeze({
  canonical: Object.freeze({
    archive: "canonical/archive",
    publicDiary: "canonical/public-diary",
    agentsCurrent: "canonical/agents/current",
    agentsHistory: "canonical/agents/history",
    foregroundCurrent: "canonical/foreground/current",
    foregroundHistory: "canonical/foreground/history",
  }),
  derived: Object.freeze({
    root: "derived",
  }),
  control: Object.freeze({
    operations: "control/operations",
    checkpoints: "control/checkpoints",
    objectIndex: "control/object-index",
    lifecycle: "control/lifecycle",
    deletionMarkers: "control/deletion-markers",
    proposals: "control/proposals",
    diaryActiveSegmentation: "control/diary-active-segmentation",
    incidentalActiveReview: "control/incidental-active-review",
    incidentalEvents: "control/incidental-events",
    r3SourceOpenReceipts: "control/r3-source-open-receipts",
  }),
  syntheticReplicas: Object.freeze({
    backup: "synthetic-replicas/backup",
    historicalCopy: "synthetic-replicas/historical-copy",
  }),
});

function requireExplicitPath(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label} must be explicitly configured`);
  }
  return path.resolve(value);
}

function inside(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

export function resolveMemoryDataRoot({ dataRoot, allowedRoot }) {
  const allowed = requireExplicitPath(allowedRoot, "memory allowed root");
  const root = requireExplicitPath(dataRoot, "memory data root");
  if (!inside(allowed, root)) {
    throw new Error("memory data root escapes the configured allowed root");
  }
  return { dataRoot: root, allowedRoot: allowed };
}

export async function initMemoryDataRoot(options) {
  const resolved = resolveMemoryDataRoot(options);
  const physicalAllowed = await realpath(resolved.allowedRoot);
  let existingAncestor = resolved.dataRoot;
  while (true) {
    try {
      const physicalAncestor = await realpath(existingAncestor);
      if (!inside(physicalAllowed, physicalAncestor)) throw new Error("memory data root escapes the configured allowed root through a link");
      break;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      const parent = path.dirname(existingAncestor);
      if (parent === existingAncestor) throw error;
      existingAncestor = parent;
    }
  }
  const relativeDirs = [
    ...Object.values(MEMORY_DATA_LAYOUT.canonical),
    MEMORY_DATA_LAYOUT.derived.root,
    ...Object.values(MEMORY_DATA_LAYOUT.control),
    ...Object.values(MEMORY_DATA_LAYOUT.syntheticReplicas),
  ];
  for (const relativeDir of relativeDirs) {
    await mkdir(path.join(resolved.dataRoot, relativeDir), { recursive: true });
  }
  return {
    ...resolved,
    layout: structuredClone(MEMORY_DATA_LAYOUT),
  };
}

export function resolveInsideMemoryRoot(rootDir, relativePath) {
  const root = path.resolve(rootDir);
  if (typeof relativePath !== "string" || !relativePath.trim() || path.isAbsolute(relativePath)) {
    throw new Error("memory relative path must be non-empty and relative");
  }
  const target = path.resolve(root, relativePath);
  if (!inside(root, target)) throw new Error("memory path escapes the data root");
  return target;
}
