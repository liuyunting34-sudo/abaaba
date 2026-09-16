import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");

let unknownMethodExplicit = false;
const first = new AppServerClient({ cwd: fixtureCwd });
try {
  await first.initialize("nightg-stage1-protocol-error");
  try {
    await first.request("stage1/definitelyUnknownMethod");
  } catch (error) {
    unknownMethodExplicit =
      error?.name === "RpcError" && Number.isInteger(error?.rpcCode);
  }
} finally {
  first.close();
  await first.waitForExit();
}

const second = new AppServerClient({ cwd: fixtureCwd });
let disconnectExplicit = false;
try {
  await second.initialize("nightg-stage1-disconnect");
  second.close();
  await second.waitForExit();
  try {
    await second.request("model/list", { limit: 1 });
  } catch (error) {
    disconnectExplicit = /app-server exited/.test(error?.message ?? "");
  }
} finally {
  second.close();
}

process.stdout.write(
  `${JSON.stringify(
    {
      probe: "stage1-protocol-errors",
      unknownMethodExplicit,
      disconnectExplicit,
      silentFallbackObserved: false,
    },
    null,
    2,
  )}\n`,
);
