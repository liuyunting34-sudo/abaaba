const PROCESS_TYPES = new Set([
  "tool.requested",
  "tool.resolved",
  "tool.failed",
  "approval.requested",
  "approval.resolved",
  "compaction.started",
  "compaction.completed",
  "error",
  "notice",
]);

const NON_PROCESS_ITEM_TYPES = new Set([
  "agentMessage",
  "contextCompaction",
  "userMessage",
]);

const ITEM_LABELS = new Map([
  ["commandExecution", "命令执行"],
  ["fileChange", "文件修改"],
  ["webSearch", "网页搜索"],
  ["dynamicToolCall", "工具调用"],
]);

function isVisibleProcess(event) {
  if (PROCESS_TYPES.has(event.type)) return true;
  if (!new Set(["item.started", "item.completed"]).has(event.type)) return false;
  const itemType = event.item?.type;
  return typeof itemType === "string" && !NON_PROCESS_ITEM_TYPES.has(itemType);
}

function publicItemText(event) {
  const itemType = event.item?.type ?? "unknown";
  const label = ITEM_LABELS.get(itemType) ?? `公开过程（${itemType}）`;
  return `${label} · ${event.type === "item.started" ? "正在进行" : "已完成"}`;
}

function turnBucket(map, event) {
  if (!event.turnId) return null;
  if (!map.has(event.turnId)) {
    map.set(event.turnId, {
      kind: "turn",
      id: event.turnId,
      at: event.at,
      process: [],
      response: "",
      completed: false,
    });
  }
  return map.get(event.turnId);
}

export function buildTimelineBlocks(events) {
  const turns = new Map();
  for (const event of events) {
    const turn = turnBucket(turns, event);
    if (!turn) continue;
    if (event.type === "assistant.delta") turn.response += event.delta ?? "";
    if (isVisibleProcess(event)) turn.process.push(event);
    if (event.type === "turn.completed") turn.completed = true;
  }

  const blocks = [];
  const emittedTurns = new Set();
  for (const event of events) {
    if (event.type === "user.message") {
      blocks.push({ kind: "user", id: event.id, text: event.text ?? "", attachments: event.attachments ?? [], at: event.at });
      continue;
    }
    if (event.turnId && turns.has(event.turnId)) {
      if (!emittedTurns.has(event.turnId)) {
        blocks.push(turns.get(event.turnId));
        emittedTurns.add(event.turnId);
      }
      continue;
    }
    if (isVisibleProcess(event)) {
      blocks.push({ kind: "process", id: event.id, process: [event], completed: true, at: event.at });
    }
  }
  return blocks;
}

export function processEventText(event, resolvedApprovals = new Map()) {
  if (event.type === "tool.requested") return `工具调用：${event.tool} · 正在运行`;
  if (event.type === "tool.resolved") return `工具调用：${event.tool} · 已完成`;
  if (event.type === "tool.failed") return `工具调用：${event.tool} · 失败：${event.message}`;
  if (event.type === "approval.requested") {
    const resolved = resolvedApprovals.get(event.approvalId);
    return resolved ? `审核已处理：${resolved.decision}` : `等待审核：${event.command ?? event.method}`;
  }
  if (event.type === "approval.resolved") return `审核已处理：${event.decision}`;
  if (event.type === "compaction.started") return "正在压缩…";
  if (event.type === "compaction.completed") return "压缩已完成";
  if (event.type === "error") return `错误：${event.message}`;
  if (event.type === "notice") return event.message ?? "运行提示";
  if (event.type === "item.started" || event.type === "item.completed") return publicItemText(event);
  return "过程事件";
}
