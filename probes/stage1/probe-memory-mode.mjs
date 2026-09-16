import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd });

try {
  await client.initialize("nightg-stage1-memory-mode", {
    experimentalApi: true,
  });
  const listed = await client.request("thread/list", {
    cwd: fixtureCwd,
    limit: 100,
    sortKey: "updated_at",
  });
  const target = (listed?.data ?? [])[0];
  if (!target?.id) throw new Error("no synthetic fixture thread found");
  await client.request("thread/resume", { threadId: target.id });
  const result = await client.request("thread/memoryMode/set", {
    threadId: target.id,
    mode: "enabled",
  });

  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-memory-mode",
        syntheticThreadOnly: true,
        enableRequestAccepted: result !== undefined,
        contentRecallTested: false,
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
