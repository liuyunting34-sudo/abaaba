import { readFile } from "node:fs/promises";

function lineOf(event) {
  return event.lineId ?? "main";
}

function completedDeliveryByClient(events, lineId) {
  const result = new Map();
  for (const event of events) {
    if (lineOf(event) !== lineId || event.type !== "message.delivery") continue;
    if (event.state === "completed" && event.turnId) result.set(event.clientMessageId, event);
  }
  return result;
}

export function buildReplayMessages(events, { lineId = "main", maxRounds = 20 } = {}) {
  const deliveries = completedDeliveryByClient(events, lineId);
  const terminalTurns = new Set(
    events
      .filter((event) => lineOf(event) === lineId && event.type === "turn.completed")
      .map((event) => event.turnId),
  );
  const deltasByTurn = new Map();
  for (const event of events) {
    if (lineOf(event) !== lineId || event.type !== "assistant.delta") continue;
    const bucket = deltasByTurn.get(event.turnId) ?? [];
    bucket.push(event);
    deltasByTurn.set(event.turnId, bucket);
  }

  const rounds = [];
  for (const event of events) {
    if (lineOf(event) !== lineId || event.type !== "user.message") continue;
    const delivery = deliveries.get(event.clientMessageId);
    if (!delivery || !terminalTurns.has(delivery.turnId)) continue;
    const assistantDeltas = deltasByTurn.get(delivery.turnId) ?? [];
    rounds.push([
      {
        role: "user",
        text: event.text ?? "",
        attachments: event.attachments ?? [],
        sourceEventIds: [event.id],
        turnId: delivery.turnId,
      },
      ...(assistantDeltas.length
        ? [{
            role: "assistant",
            text: assistantDeltas.map((entry) => entry.delta ?? "").join(""),
            attachments: [],
            sourceEventIds: assistantDeltas.map((entry) => entry.id),
            turnId: delivery.turnId,
          }]
        : []),
    ]);
  }
  return rounds.slice(-Math.max(1, maxRounds)).flat();
}

async function attachmentContent(attachmentStore, reference) {
  const entry = attachmentStore.get(reference.id);
  if (!entry) return null;
  const data = (await readFile(entry.path)).toString("base64");
  const url = `data:${entry.mimeType};base64,${data}`;
  if (entry.mimeType.startsWith("image/")) {
    return { type: "input_image", image_url: url, detail: "auto" };
  }
  return {
    type: "input_file",
    file_data: url,
    filename: entry.name,
  };
}

export async function toInjectedHistory(messages, attachmentStore) {
  const items = [];
  for (const message of messages) {
    if (message.role === "assistant") {
      items.push({
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: message.text, annotations: [] }],
      });
      continue;
    }

    const content = [];
    if (message.text) content.push({ type: "input_text", text: message.text });
    for (const reference of message.attachments ?? []) {
      const attachment = await attachmentContent(attachmentStore, reference);
      if (attachment) content.push(attachment);
    }
    if (content.length) items.push({ type: "message", role: "user", content });
  }
  return items;
}

export function canonicalEvents(events, lineId = "main") {
  return events.filter((event) => {
    if (lineOf(event) !== lineId || event.kind === "context_replay") return false;
    return event.type === "user.message" || event.type === "assistant.delta" ||
      event.type === "tool.requested" || event.type === "tool.resolved" ||
      event.type === "item.started" || event.type === "item.completed" ||
      event.type === "approval.requested" || event.type === "approval.resolved" ||
      event.type === "error";
  });
}

export function archiveIndex(events) {
  const latest = new Map();
  for (const event of events) {
    if (event.type !== "task.archive") continue;
    latest.set(event.archiveId, event);
  }
  return [...latest.values()].sort((a, b) => b.toSequence - a.toSequence);
}

export function archiveEvents(events, archive) {
  return canonicalEvents(events, archive.lineId).filter(
    (event) => event.sequence >= archive.fromSequence && event.sequence <= archive.toSequence,
  );
}
