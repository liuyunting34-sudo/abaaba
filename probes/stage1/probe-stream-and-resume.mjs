import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient, threadIdOf } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const EXPECTED = "STAGE1_STREAM_OK";

function turnIdOf(result) {
  return result?.turn?.id ?? result?.turn?.turnId ?? null;
}

function notificationThreadId(params) {
  return params?.threadId ?? params?.thread?.id ?? null;
}

function eventCounts(notifications) {
  const counts = {};
  for (const notification of notifications) {
    counts[notification.method] = (counts[notification.method] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function agentText(notifications) {
  return notifications
    .filter((notification) => notification.method === "item/agentMessage/delta")
    .map((notification) => notification.params?.delta ?? "")
    .join("");
}

let threadId;
let turnId;
let firstSession;
const first = new AppServerClient({ cwd: fixtureCwd });
try {
  await first.initialize("nightg-stage1-stream-a");
  const started = await first.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    model: "gpt-5.5",
  });
  threadId = threadIdOf(started);
  if (!threadId) throw new Error("thread/start returned no thread id");

  const completedPromise = first.waitForNotification("turn/completed", {
    predicate: (params) => notificationThreadId(params) === threadId,
  });
  const turnStarted = await first.request("turn/start", {
    threadId,
    cwd: fixtureCwd,
    model: "gpt-5.5",
    effort: "low",
    input: [
      {
        type: "text",
        text: `Reply with exactly ${EXPECTED}. Do not use tools.`,
      },
    ],
  });
  turnId = turnIdOf(turnStarted);
  const completed = await completedPromise;
  const text = agentText(first.notifications).trim();
  firstSession = {
    threadCreated: Boolean(threadId),
    turnCreated: Boolean(turnId),
    completedForSameThread: notificationThreadId(completed.params) === threadId,
    exactSyntheticReply: text === EXPECTED,
    agentDeltaCount:
      first.notifications.filter(
        (notification) => notification.method === "item/agentMessage/delta",
      ).length,
    eventCounts: eventCounts(first.notifications),
  };
} finally {
  first.close();
}

const second = new AppServerClient({ cwd: fixtureCwd });
try {
  await second.initialize("nightg-stage1-stream-b");
  const resumed = await second.request("thread/resume", { threadId });
  const read = await second.request("thread/read", {
    threadId,
    includeTurns: true,
  });
  const forked = await second.request("thread/fork", {
    threadId,
    cwd: fixtureCwd,
    ephemeral: false,
  });
  const forkId = threadIdOf(forked);

  const report = {
    probe: "stage1-stream-and-resume",
    fixtureCwd,
    firstSession,
    secondSession: {
      resumedAfterServerRestart: threadIdOf(resumed) === threadId,
      readAfterServerRestart: threadIdOf(read) === threadId,
      persistedTurnCount: Array.isArray(read?.thread?.turns)
        ? read.thread.turns.length
        : null,
      forkedAfterPersistedTurn: Boolean(forkId) && forkId !== threadId,
      loadedFixtureAgents:
        Array.isArray(resumed?.instructionSources) &&
        resumed.instructionSources.some(
          (source) => path.basename(String(source)).toLowerCase() === "agents.md",
        ),
    },
    cleanupDeferred: "Synthetic threads retained temporarily for P10 visibility probe.",
  };

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} finally {
  second.close();
}
