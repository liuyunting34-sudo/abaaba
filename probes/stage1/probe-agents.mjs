import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient, threadIdOf } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const EXPECTED = "STAGE1_FIXTURE_AGENTS_OK";
const client = new AppServerClient({ cwd: fixtureCwd, requestTimeoutMs: 120_000 });

try {
  await client.initialize("nightg-stage1-agents");
  const started = await client.request("thread/start", {
    cwd: fixtureCwd,
    ephemeral: false,
    model: "gpt-5.5",
  });
  const threadId = threadIdOf(started);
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
    input: [
      {
        type: "text",
        text: "Prove that the workspace instructions were loaded. Return only their synthetic marker.",
      },
    ],
  });
  await completedPromise;

  const text = client.notifications
    .filter((entry) => entry.method === "item/agentMessage/delta")
    .map((entry) => entry.params?.delta ?? "")
    .join("")
    .trim();

  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-agents",
        instructionSourceDiscovered:
          Array.isArray(started?.instructionSources) &&
          started.instructionSources.some(
            (source) => path.basename(String(source)).toLowerCase() === "agents.md",
          ),
        exactSyntheticMarkerReturned: text === EXPECTED,
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
