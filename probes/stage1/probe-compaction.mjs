import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient, threadIdOf } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd, requestTimeoutMs: 120_000 });

try {
  await client.initialize("nightg-stage1-compaction");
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
  if (!target) throw new Error("no persisted synthetic fixture thread found");
  await client.request("thread/resume", { threadId: target.id });

  const compactedPromise = client.waitForNotification("thread/compacted", {
    predicate: (params) => params?.threadId === target.id,
    timeoutMs: 120_000,
  });
  const started = await client.request("thread/compact/start", {
    threadId: target.id,
  });
  const completed = await compactedPromise;

  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-compaction",
        targetWasPersistedSyntheticThread: Boolean(target.id),
        compactStartAcknowledged: started !== undefined,
        compactedNotificationForSameThread:
          completed?.params?.threadId === threadIdOf({ thread: target }),
        compactedTurnIdPresent:
          typeof completed?.params?.turnId === "string",
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
