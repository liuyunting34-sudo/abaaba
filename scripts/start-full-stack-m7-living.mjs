import path from "node:path";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createApplication } from "../src/server.mjs";
import { assertSafeBindHost } from "../src/access-control.mjs";
import { requireExternalProject, assembleExternalProject, checkExternalBindings, reopenExternalProject, saveJson } from "../src/full-stack-m7/external-project.mjs";

const root = requireExternalProject(process.argv.find(arg => arg.startsWith("--root="))?.slice(7));
const create = process.argv.includes("--create");
const assembleOnly = process.argv.includes("--assemble-only");
const composition = create ? await assembleExternalProject(root) : await reopenExternalProject(root);
if (create && !process.argv.includes("--formal")) await checkExternalBindings(composition);
if (assembleOnly) {
  console.log(JSON.stringify({ status: "ASSEMBLED_BINDINGS_PASS_NO_THREAD", root, model_turns: 0 }));
} else {
  const app = await createApplication({ fullStackComposition: composition });
  try {
    const threadId = await app.chat.prepareThread();
    const reportFile = path.join(root, "startup-evidence.json");
    const report = JSON.parse(await readFile(reportFile, "utf8"));
    const host = process.argv.includes("--tailscale") ? execFileSync("tailscale", ["ip", "-4"], { windowsHide: true, encoding: "utf8" }).trim() : null;
    if (host !== null) assertSafeBindHost(host);
    const listeners = [{ server: app.server, host: "127.0.0.1" }];
    if (host) listeners.push({ server: app.createAdditionalServer(), host });
    await Promise.all(listeners.map(({ server, host }) => new Promise((resolve, reject) => { server.once("error", reject); server.listen(4318, host, resolve); })));
    await saveJson(reportFile, { ...report, status: "WAITING_FOR_FIRST_NATURAL_MESSAGE", thread_id: threadId, thread_created: true, model: composition.profile.model, official_memory_off: true, canonical_writeback: 0, old_m7_writeback: 0, model_turns_sent_by_qichi: 0, first_natural_message_sent: false, web_url: "http://127.0.0.1:4318", tailscale_web_url: host ? `http://${host}:4318` : null, backend_pid: process.pid });
    console.log(JSON.stringify({ status: "WAITING_FOR_FIRST_NATURAL_MESSAGE", root, thread_id: threadId, token_file: app.accessControl.tokenPath, web_url: "http://127.0.0.1:4318", tailscale_web_url: host ? `http://${host}:4318` : null, model_turns: 0 }));
    const stop = async () => { await app.close(); process.exit(0); };
    process.on("SIGINT", stop); process.on("SIGTERM", stop);
  } catch (error) { await app.close(); throw error; }
}
