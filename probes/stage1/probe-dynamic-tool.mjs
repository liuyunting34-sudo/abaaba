import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient, threadIdOf } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const TOOL_NAME = "stage1_fixed_marker";
const TOOL_RESULT = "STAGE1_DYNAMIC_TOOL_RESULT";
const FINAL_REPLY = "STAGE1_DYNAMIC_TOOL_DONE";

const client = new AppServerClient({
  cwd: fixtureCwd,
  requestTimeoutMs: 120_000,
  onServerRequest(message) {
    if (message.method !== "item/tool/call") {
      throw new Error(`unexpected server request: ${message.method}`);
    }
    if (message.params?.tool !== TOOL_NAME) {
      throw new Error(`unexpected dynamic tool: ${message.params?.tool}`);
    }
    return {
      success: true,
      contentItems: [{ type: "inputText", text: TOOL_RESULT }],
    };
  },
});

function agentText(notifications) {
  return notifications
    .filter((entry) => entry.method === "item/agentMessage/delta")
    .map((entry) => entry.params?.delta ?? "")
    .join("")
    .trim();
}

function dynamicItems(notifications, method) {
  return notifications.filter(
    (entry) =>
      entry.method === method &&
      entry.params?.item?.type === "dynamicToolCall" &&
      entry.params?.item?.tool === TOOL_NAME,
  );
}

let threadId = null;
try {
  await client.initialize("nightg-stage1-dynamic-tool", {
    experimentalApi: true,
  });
  const started = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    model: "gpt-5.5",
    approvalPolicy: "never",
    sandbox: "read-only",
    dynamicTools: [
      {
        type: "function",
        name: TOOL_NAME,
        description:
          "Return one fixed synthetic marker. This tool has no side effects and must be called when the user asks for the Stage 1 dynamic-tool probe.",
        inputSchema: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
      },
    ],
  });
  threadId = threadIdOf(started);
  if (!threadId) throw new Error("thread/start returned no thread id");

  const completedPromise = client.waitForNotification("turn/completed", {
    predicate: (params) => params?.threadId === threadId,
    timeoutMs: 120_000,
  });
  await client.request("turn/start", {
    threadId,
    cwd: fixtureCwd,
    model: "gpt-5.5",
    effort: "low",
    approvalPolicy: "never",
    input: [
      {
        type: "text",
        text: `Call ${TOOL_NAME} exactly once. After you receive ${TOOL_RESULT}, reply with exactly ${FINAL_REPLY}. Do not use any other tool.`,
      },
    ],
  });
  const completed = await completedPromise;

  const toolRequests = client.serverRequests.filter(
    (entry) => entry.method === "item/tool/call",
  );
  const startedItems = dynamicItems(client.notifications, "item/started");
  const completedItems = dynamicItems(client.notifications, "item/completed");
  const finalText = agentText(client.notifications);

  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-dynamic-tool",
        experimentalApiRequired: true,
        syntheticThreadOnly: true,
        dynamicToolRequestCount: toolRequests.length,
        requestMatchedExpectedTool:
          toolRequests.length === 1 &&
          toolRequests[0]?.params?.tool === TOOL_NAME,
        dynamicItemStarted: startedItems.length === 1,
        dynamicItemCompleted: completedItems.length === 1,
        dynamicItemCompletedSuccessfully:
          completedItems[0]?.params?.item?.status === "completed" &&
          completedItems[0]?.params?.item?.success === true,
        exactFinalReply: finalText === FINAL_REPLY,
        turnCompletedForSameThread: completed?.params?.threadId === threadId,
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
