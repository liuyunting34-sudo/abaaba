import test from "node:test";
import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { syncCodexRolloutIngress } from "../src/memory/codex-rollout-ingress.mjs";
import { analyzeArchiveExchanges } from "../src/memory/m2-archive.mjs";

const THREAD = "019e58e5-58f1-7622-896c-8aebfa63f2d2";
const meta = () => ({ timestamp: "2026-01-01T00:00:00.000Z", type: "session_meta", payload: { id: THREAD } });
const item = (id, turnId, itemType, text, phase = null) => ({
  timestamp: "2026-01-01T00:00:01.000Z", type: "event_msg",
  payload: { type: "item_completed", thread_id: THREAD, turn_id: turnId, item: {
    type: itemType, id, ...(itemType === "AgentMessage" ? { phase } : {}),
    content: [{ type: itemType === "AgentMessage" ? "Text" : "text", text }],
  } },
});
const hidden = () => ({ timestamp: "2026-01-01T00:00:00.500Z", type: "response_item", payload: { type: "reasoning", summary: ["hidden"] } });
const lines = (...rows) => `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`;

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "codex-rollout-ingress-"));
  const sessionsRoot = path.join(root, "sessions"), stateRoot = path.join(root, "state"), folder = path.join(sessionsRoot, "2026", "01", "01");
  await mkdir(folder, { recursive: true });
  const first = path.join(folder, `rollout-2026-01-01T00-00-00-${THREAD}.jsonl`);
  await writeFile(first, lines(meta(), hidden(), item("user-0001", "turn-1", "UserMessage", "问一"), item("assistant-0001", "turn-1", "AgentMessage", "答一", "final_answer")), "utf8");
  return { root, sessionsRoot, stateRoot, first };
}

test("Codex rollout ingress builds a stable visible baseline and then appends only delta", async () => {
  const value = await fixture();
  try {
    let result = await syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD });
    assert.equal(result.state.message_count, 2);
    assert.equal(result.delta_message_count, 2);
    assert.deepEqual(result.copy.messages.map(({ role, text }) => ({ role, text })), [{ role: "user", text: "问一" }, { role: "assistant", text: "答一" }]);
    assert.equal(result.copy.messages[0].id, `codex:${THREAD}:user-0001`);
    assert(!JSON.stringify(result.copy).includes("hidden"));

    result = await syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD });
    assert.equal(result.delta_message_count, 0);
    await appendFile(value.first, lines(item("user-0002", "turn-2", "UserMessage", "问二"), item("assistant-0002", "turn-2", "AgentMessage", "答二", "commentary")), "utf8");
    result = await syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD });
    assert.equal(result.delta_message_count, 2);
    assert.equal(result.state.message_count, 4);
    assert.equal(result.copy.messages.at(-1).id, `codex:${THREAD}:assistant-0002`);
  } finally { await rm(value.root, { recursive: true, force: true }); }
});

test("Codex rollout ingress fails closed when a verified record changes or reorders", async () => {
  const value = await fixture();
  try {
    await syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD });
    const body = await readFile(value.first, "utf8");
    await writeFile(value.first, body.replace("问一", "改一"), "utf8");
    await assert.rejects(() => syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD }), /verified prefix changed/);
  } finally { await rm(value.root, { recursive: true, force: true }); }
});

test("Codex rollout ingress fails closed when a known container disappears", async () => {
  const value = await fixture();
  try {
    await syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD });
    await unlink(value.first);
    await assert.rejects(() => syncCodexRolloutIngress({ sessionsRoot: value.sessionsRoot, stateRoot: value.stateRoot, threadId: THREAD }), /no Codex rollout files|deleted or reordered/);
  } finally { await rm(value.root, { recursive: true, force: true }); }
});

test("Codex exchange analysis preserves consecutive user sends in one answered exchange", () => {
  const messages = [
    { id: "u1", role: "user" }, { id: "u2", role: "user" }, { id: "a1", role: "assistant" },
    { id: "u3", role: "user" }, { id: "u4", role: "user" },
  ];
  const result = analyzeArchiveExchanges(messages, { allow_consecutive_users: true });
  assert.deepEqual(result.units, [[0, 3]]);
  assert.equal(result.complete_after, 3);
  assert.deepEqual(result.incomplete_tail.message_ids, ["u3", "u4"]);
  assert.throws(() => analyzeArchiveExchanges(messages), /has no assistant response/);
});
