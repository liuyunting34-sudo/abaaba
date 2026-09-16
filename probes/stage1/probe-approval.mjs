import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient, threadIdOf } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const MARKER = "STAGE1_TOOL_OK";
const approvals = [];

function approvalResponse(request) {
  approvals.push({
    method: request.method,
    hasCommand: Boolean(request.params?.command),
    decisionCount: Array.isArray(request.params?.availableDecisions)
      ? request.params.availableDecisions.length
      : null,
  });
  if (request.method === "item/commandExecution/requestApproval") {
    return { decision: "accept" };
  }
  if (request.method === "execCommandApproval") {
    return { decision: "approved" };
  }
  throw new Error(`unexpected approval request ${request.method}`);
}

function eventCounts(notifications) {
  const counts = {};
  for (const notification of notifications) {
    counts[notification.method] = (counts[notification.method] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

const client = new AppServerClient({
  cwd: fixtureCwd,
  onServerRequest: approvalResponse,
});

try {
  await client.initialize("nightg-stage1-approval");
  const started = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    model: "gpt-5.5",
    approvalPolicy: "untrusted",
  });
  const threadId = threadIdOf(started);
  if (!threadId) throw new Error("thread/start returned no thread id");

  const completedPromise = client.waitForNotification("turn/completed", {
    predicate: (params) => params?.threadId === threadId,
  });
  await client.request("turn/start", {
    threadId,
    cwd: fixtureCwd,
    model: "gpt-5.5",
    effort: "low",
    approvalPolicy: "untrusted",
    input: [
      {
        type: "text",
        text:
          `Use the shell exactly once to run a PowerShell command that only prints ${MARKER}. ` +
          "Do not read or write files and do not access the network. Then briefly confirm completion.",
      },
    ],
  });
  await completedPromise;

  const outputText = client.notifications
    .filter(
      (notification) =>
        notification.method === "item/commandExecution/outputDelta" ||
        notification.method === "item/agentMessage/delta",
    )
    .map((notification) => notification.params?.delta ?? "")
    .join("");

  const report = {
    probe: "stage1-approval",
    fixtureCwd,
    approvalRequests: approvals,
    approvalRoundTripCompleted: approvals.length > 0,
    syntheticToolMarkerObserved: outputText.includes(MARKER),
    eventCounts: eventCounts(client.notifications),
    cleanupDeferred: "Synthetic thread retained temporarily for P10 visibility probe.",
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  client.close();
}
