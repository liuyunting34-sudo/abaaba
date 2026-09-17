import path from "node:path";
import { fileURLToPath } from "node:url";
import { AppServerClient, threadIdOf } from "../stage1/app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "..", "stage1", "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd });
const createdThreadIds = [];

function summarizeThread(result) {
  const thread = result?.thread ?? result;
  return {
    id: threadIdOf(result) ?? thread?.id ?? null,
    cwd: thread?.cwd ?? null,
    sandbox: result?.sandbox ?? thread?.sandbox ?? null,
    activePermissionProfile:
      result?.activePermissionProfile ?? thread?.activePermissionProfile ?? null,
    runtimeWorkspaceRoots:
      result?.runtimeWorkspaceRoots ?? thread?.runtimeWorkspaceRoots ?? null,
    rolloutPath: thread?.path ?? thread?.rolloutPath ?? null,
    turnCount: thread?.turns?.length ?? null,
  };
}

async function readRolloutText(result) {
  const rolloutPath = summarizeThread(result).rolloutPath;
  if (!rolloutPath) throw new Error("thread response did not expose a rollout path");
  const response = await client.request("fs/readFile", { path: rolloutPath });
  return Buffer.from(response.dataBase64, "base64").toString("utf8");
}

try {
  await client.initialize("nightg-stage3-static-probe", { experimentalApi: true });

  const source = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    sandbox: "workspace-write",
    approvalPolicy: "untrusted",
    runtimeWorkspaceRoots: [fixtureCwd],
    historyMode: "paginated",
  });
  const sourceThreadId = threadIdOf(source);
  if (!sourceThreadId) throw new Error("source thread/start returned no id");
  createdThreadIds.push(sourceThreadId);

  const replayItems = [
    {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text: "STAGE3_HANDOFF_USER_MARKER" }],
    },
    {
      type: "message",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: "STAGE3_HANDOFF_ASSISTANT_MARKER", annotations: [] }],
    },
  ];
  await client.request("thread/inject_items", { threadId: sourceThreadId, items: replayItems });

  const sourceRead = await client.request("thread/read", {
    threadId: sourceThreadId,
    includeTurns: true,
  });
  const sourceText = await readRolloutText(sourceRead);

  const destination = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    sandbox: "read-only",
    approvalPolicy: "never",
    runtimeWorkspaceRoots: [fixtureCwd],
    historyMode: "paginated",
  });
  const destinationThreadId = threadIdOf(destination);
  if (!destinationThreadId) throw new Error("destination thread/start returned no id");
  createdThreadIds.push(destinationThreadId);
  await client.request("thread/inject_items", { threadId: destinationThreadId, items: replayItems });
  const destinationRead = await client.request("thread/read", {
    threadId: destinationThreadId,
    includeTurns: true,
  });
  const destinationText = await readRolloutText(destinationRead);

  const branch = await client.request("thread/fork", {
    threadId: sourceThreadId,
    cwd: fixtureCwd,
    ephemeral: false,
    sandbox: "read-only",
    approvalPolicy: "never",
    runtimeWorkspaceRoots: [fixtureCwd],
    excludeTurns: true,
  });
  const branchThreadId = threadIdOf(branch);
  if (!branchThreadId) throw new Error("thread/fork returned no id");
  createdThreadIds.push(branchThreadId);
  const branchRead = await client.request("thread/read", {
    threadId: branchThreadId,
    includeTurns: false,
  });
  const branchText = await readRolloutText(branchRead);
  const report = {
    probe: "stage3-handoff-and-branch-static",
    modelCalls: 0,
    source: summarizeThread(sourceRead),
    destination: summarizeThread(destinationRead),
    branchAtFork: summarizeThread(branch),
    branchAfterRead: summarizeThread(branchRead),
    markersVisibleInStoredHistory: {
      sourceUser: sourceText.includes("STAGE3_HANDOFF_USER_MARKER"),
      sourceAssistant: sourceText.includes("STAGE3_HANDOFF_ASSISTANT_MARKER"),
      destinationUser: destinationText.includes("STAGE3_HANDOFF_USER_MARKER"),
      destinationAssistant: destinationText.includes("STAGE3_HANDOFF_ASSISTANT_MARKER"),
      branchInheritedUser: branchText.includes("STAGE3_HANDOFF_USER_MARKER"),
      branchInheritedAssistant: branchText.includes("STAGE3_HANDOFF_ASSISTANT_MARKER"),
    },
  };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  for (const threadId of createdThreadIds.reverse()) {
    try {
      await client.request("thread/archive", { threadId });
    } catch {
      // Best-effort cleanup for isolated synthetic threads.
    }
  }
  client.close();
}
