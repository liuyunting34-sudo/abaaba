import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parent = path.join(repo, "runtime", "full-stack-m7-real-smoke");
await mkdir(parent, { recursive: true });
const root = await mkdtemp(path.join(parent, "body-free-"));
const worker = path.join(repo, "scripts", "full-stack-m7-runtime-worker.mjs");
async function stage(name) {
  const child = spawn(process.execPath, [worker, name, root], { cwd: repo, windowsHide: true, stdio: ["ignore", "inherit", "inherit"] });
  await new Promise((resolve, reject) => { child.on("error", reject); child.on("exit", resolve); });
  return JSON.parse(await readFile(path.join(root, `${name}.json`), "utf8"));
}
console.log(`Body-free app-server smoke evidence root: ${root}`);
const first = await stage("start");
console.log(`start: ${first.status}`);
const second = first.status === "PASS" ? await stage("reopen") : null;
const evidence = {
  schema_version: "full-stack-m7-real-runtime-smoke-v1",
  status: first.status === "PASS" && second?.status === "PASS" ? "PASS" : "STOP",
  start: first, reopen: second,
  contains_private_body: false,
  prior_full_non_model_suite_rerun: false,
  recommendation: "STOP_FOR_SOL_FORMAL_REVIEW",
};
await writeFile(path.join(root, "runtime-smoke-evidence.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
console.log(JSON.stringify(evidence, null, 2));
if (evidence.status !== "PASS") process.exitCode = 1;
