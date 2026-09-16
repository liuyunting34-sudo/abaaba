import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd });

try {
  await client.initialize("nightg-stage1-windows-sandbox");
  const readiness = await client.request("windowsSandbox/readiness");
  const profiles = await client.request("permissionProfile/list", {
    cwd: fixtureCwd,
    limit: 100,
  });
  const data = Array.isArray(profiles?.data) ? profiles.data : [];
  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-windows-sandbox",
        readiness: readiness?.status ?? null,
        permissionProfiles: data.map((profile) => ({
          id: profile?.id ?? null,
          name: profile?.name ?? profile?.title ?? null,
        })),
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
