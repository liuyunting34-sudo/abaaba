import path from "node:path";
import { readFile } from "node:fs/promises";
import { AppServerTransport } from "../src/app-server-transport.mjs";
import { EXTERNAL_PROJECT, REPO, saveJson } from "../src/full-stack-m7/external-project.mjs";

const report = JSON.parse(await readFile(path.join(REPO, ".local/external-m7-functional-20261007.json"), "utf8"));
if (report.pass !== true || report.root !== EXTERNAL_PROJECT || report.thread_id !== "01a11704-abb9-7302-9452-24aeb9fff759") throw Error("functional completion/identity missing; no deletion");
const ids = [report.thread_id, "01a11567-1344-7d10-98a5-657285d2ae8a", "01a11420-d49d-7f51-af76-9821a3076e3d"];
const transport = new AppServerTransport({ cwd: path.join(EXTERNAL_PROJECT, "workspace"), disableHooks: true });
const deleted = [];
try {
  await transport.start();
  for (const threadId of ids) {
    await transport.request("thread/delete", { threadId });
    deleted.push(threadId);
  }
  await saveJson(path.join(REPO, ".local/external-m7-thread-cleanup-20261007.json"), { contains_private_body: false, deleted_threads: deleted, canonical_or_old_first_live_deleted: false, model_turns_sent: 0 });
  console.log(JSON.stringify({ deleted_threads: deleted, model_turns_sent: 0 }));
} finally { transport.close(); }
