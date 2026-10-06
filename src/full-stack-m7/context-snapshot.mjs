import { sha256 } from "./contracts.mjs";

const COMPACTION_TYPES = new Set(["compaction", "contextCompaction"]);
const FORBIDDEN = new Set(["reasoning", "dynamicToolCall", "commandExecution", "fileChange", "function_call", "function_call_output"]);

export class CurrentContextSnapshotAdapter {
  prepare({ snapshotId, sourceThreadIdHash, items }) {
    if (!snapshotId || !/^[a-f0-9]{64}$/u.test(String(sourceThreadIdHash)) || !Array.isArray(items)) throw new Error("current context snapshot input is incomplete");
    const prepared = [];
    for (const item of items) {
      if (!item || typeof item !== "object" || !item.id || !item.type) throw new Error("current context item is malformed");
      if (FORBIDDEN.has(item.type) || (item.type === "message" && item.role === "developer")) continue;
      const eligibleMessage = item.type === "message" && new Set(["user", "assistant"]).has(item.role);
      if (!eligibleMessage && !COMPACTION_TYPES.has(item.type)) throw new Error(`unsupported current model-visible item type: ${item.type}`);
      prepared.push(structuredClone(item));
    }
    const ids = prepared.map((item) => item.id);
    return {
      items: prepared,
      descriptor: {
        snapshot_id: String(snapshotId),
        source_thread_id_hash: String(sourceThreadIdHash),
        ordered_item_ids_hash: sha256(ids),
        payload_hash: sha256(prepared),
        item_count: prepared.length,
        native_compaction_count: prepared.filter((item) => COMPACTION_TYPES.has(item.type)).length,
        body_included: false,
        native_structure_preserved: true,
        fixed_n_replay: false,
      },
    };
  }
}
