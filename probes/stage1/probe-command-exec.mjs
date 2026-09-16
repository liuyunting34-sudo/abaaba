import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd });

try {
  await client.initialize("nightg-stage1-command-exec", {
    experimentalApi: true,
  });
  const result = await client.request("command/exec", {
    command: [
      "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Write-Output 'STAGE1_COMMAND_EXEC_OK'",
    ],
    cwd: fixtureCwd,
    permissionProfile: ":workspace",
    timeoutMs: 10_000,
  });

  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-command-exec",
        permissionProfile: ":workspace",
        exitCode: result?.exitCode ?? null,
        markerSeen: result?.stdout?.trim() === "STAGE1_COMMAND_EXEC_OK",
        stderrEmpty: !result?.stderr,
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
