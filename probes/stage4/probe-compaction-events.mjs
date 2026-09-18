import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient } from "../stage1/app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "..", "stage1", "fixtures");
const client = new AppServerClient({
  cwd: fixtureCwd,
  requestTimeoutMs: 45_000,
  disableHooks: true,
});
let createdThreadId = null;

function matchingNotifications(threadId) {
  return client.notifications.filter((message) => message.params?.threadId === threadId);
}

try {
  await client.initialize("nightg-stage4-compaction-events", { experimentalApi: true });
  const listed = await client.request("thread/list", {
    cwd: fixtureCwd,
    limit: 100,
    sortKey: "updated_at",
  });

  let target = null;
  for (const candidate of listed?.data ?? []) {
    const read = await client.request("thread/read", {
      threadId: candidate.id,
      includeTurns: true,
    });
    if ((read?.thread?.turns?.length ?? 0) > 0) {
      target = read.thread;
      break;
    }
  }
  if (!target) {
    const started = await client.request("thread/start", {
      cwd: fixtureCwd,
      ephemeral: false,
      model: "gpt-5.5",
      approvalPolicy: "never",
      sandbox: "read-only",
      runtimeWorkspaceRoots: [fixtureCwd],
      historyMode: "paginated",
    });
    createdThreadId = started?.thread?.id;
    if (!createdThreadId) throw new Error("synthetic thread/start returned no thread id");
    const filler = "这是用于压缩协议验证的合成文本，不包含真实资料。".repeat(80);
    const items = [];
    for (let index = 0; index < 24; index += 1) {
      items.push({
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: `合成轮次 ${index + 1}：${filler}` }],
      });
      items.push({
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: `合成回答 ${index + 1}：${filler}`, annotations: [] }],
      });
    }
    await client.request("thread/inject_items", { threadId: createdThreadId, items });
    target = { id: createdThreadId };
  }
  await client.request("thread/resume", { threadId: target.id });
  await client.request("thread/compact/start", { threadId: target.id });

  const deadline = Date.now() + 30_000;
  let observed = matchingNotifications(target.id);
  while (
    Date.now() < deadline &&
    !observed.some(
      (message) =>
        (message.method === "item/completed" &&
          message.params?.item?.type === "contextCompaction") ||
        message.method === "thread/compacted",
    )
  ) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    observed = matchingNotifications(target.id);
  }

  process.stdout.write(`${JSON.stringify({
    probe: "stage4-compaction-events",
    hooksDisabledForProbe: true,
    compactStartAcknowledged: true,
    contextCompactionStarted: observed.some(
      (message) =>
        message.method === "item/started" &&
        message.params?.item?.type === "contextCompaction",
    ),
    contextCompactionCompleted: observed.some(
      (message) =>
        message.method === "item/completed" &&
        message.params?.item?.type === "contextCompaction",
    ),
    legacyThreadCompacted: observed.some((message) => message.method === "thread/compacted"),
    observedMethods: [...new Set(observed.map((message) => message.method))].sort(),
  }, null, 2)}\n`);
} finally {
  if (createdThreadId) {
    await client.request("thread/archive", { threadId: createdThreadId }).catch(() => {});
  }
  client.close();
}
