import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { M2ProvisionalQueue } from "../src/memory/m2-provisional.mjs";
import { parseShadowSampleTxt } from "../src/memory/m2-shadow-txt.mjs";
import { readJsonBody } from "../src/memory/m2-panel-http.mjs";
import { buildChatCorpus } from "../src/memory/archive-source-ingress.mjs";
import { CODEX_ROLLOUT_INGRESS, syncCodexRolloutIngress } from "../src/memory/codex-rollout-ingress.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceArgument = process.argv.find((argument) => argument.startsWith("--workspace-root="));
const workspaceRoot = path.resolve(workspaceArgument ? workspaceArgument.slice(17) : repo);
const root = path.join(workspaceRoot, ".local", "m2-provisional");
const sourcesRoot = path.join(root, "sources");
await mkdir(sourcesRoot, { recursive: true });
const queues = new Map();
async function queueFor(id) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9._-]+$/.test(id) || id === "." || id === "..") throw new Error("invalid source ID");
  if (!queues.has(id)) queues.set(id, await M2ProvisionalQueue.open(path.join(sourcesRoot, id, "m2-provisional"), { maxInFlight: 4 }));
  return queues.get(id);
}
async function listSources() { return (await readdir(sourcesRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory() && /^[a-zA-Z0-9._-]+$/.test(entry.name)).map((entry) => entry.name).sort(); }
function emptyState() { return { classification: "provisional-only", source: null, released_count: 0, tail: null, in_flight: 0, packages: [] }; }
const portArgument = process.argv.find((argument) => argument.startsWith("--port="));
const port = portArgument ? Number(portArgument.slice(7)) : 4321;
if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("invalid panel port");
const handoffArgument = process.argv.find((argument) => argument.startsWith("--handoff-root="));
const handoffRoot = path.resolve(handoffArgument ? handoffArgument.slice(15) : "E:\\11223344\\NightG_M2临时包");
const codexHandoffArgument = process.argv.find((argument) => argument.startsWith("--codex-handoff-root="));
const codexHandoffRoot = path.resolve(codexHandoffArgument ? codexHandoffArgument.slice(21) : "E:\\11223344\\NightG_Codex_M2临时包");
const codexThreadId = "019e58e5-58f1-7622-896c-8aebfa63f2d2";
const codexSessionsRoot = process.env.CODEX_HOME ? path.join(process.env.CODEX_HOME, "sessions") : "C:\\Users\\86130\\.codex\\sessions";
const codexStateRoot = path.join(workspaceRoot, ".local", "codex-ingress", CODEX_ROLLOUT_INGRESS.source_object_id);
const host = "127.0.0.1";
const panel = await readFile(path.join(repo, "public", "m2-preprocess-panel.html"), "utf8");
let pending = Promise.resolve();
function serial(task) { const next = pending.then(task, task); pending = next.catch(() => {}); return next; }
async function writeModelFile(target, content) {
  const primaryTarget = target;
  const fallbackTarget = () => {
    const parsed = path.parse(primaryTarget);
    const fingerprint = createHash("sha256").update(content, "utf8").digest("hex").slice(0, 12);
    return path.join(parsed.dir, `${parsed.name}_${fingerprint}${parsed.ext}`);
  };
  try { if (await readFile(target, "utf8") === content) return target; }
  catch (error) {
    if (error.code !== "ENOENT" && error.code !== "EPERM" && error.code !== "EACCES") throw error;
    if (error.code === "EPERM" || error.code === "EACCES") {
      target = fallbackTarget();
      try { if (await readFile(target, "utf8") === content) return target; }
      catch (fallbackError) { if (fallbackError.code !== "ENOENT") throw fallbackError; }
    }
  }
  try { await writeFile(target, content, "utf8"); }
  catch (error) {
    if (error.code !== "EPERM" && error.code !== "EACCES") throw error;
    target = fallbackTarget();
    try { if (await readFile(target, "utf8") === content) return target; }
    catch (fallbackError) { if (fallbackError.code !== "ENOENT") throw fallbackError; }
    await writeFile(target, content, "utf8");
  }
  return target;
}
function send(res, status, value, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" });
  res.end(type.startsWith("application/json") ? JSON.stringify(value) : value);
}
function sendFile(res, file) {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`, "Content-Length": Buffer.byteLength(file.content, "utf8"), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(file.content);
}
async function presentPackage(sourceId, packageId) {
  const queue = await queueFor(sourceId);
  const pkg = await queue.package(packageId);
  const directory = path.join(pkg.source_era === "codex" ? codexHandoffRoot : handoffRoot, sourceId);
  await mkdir(directory, { recursive: true });
  const localPaths = {};
  for (const key of ["original", "gemini_result"]) {
    if (!pkg.files?.[key]) continue;
    const file = await queue.file(packageId, key);
    const target = path.join(directory, file.filename);
    localPaths[key] = await writeModelFile(target, file.content) || target;
  }
  const instruction = pkg.stage === "gemini_split" && localPaths.original
    ? `${pkg.instruction}\n本次原始资料文件的本机完整路径：\n${localPaths.original}\n\n请读取该文件后执行以上任务。`
    : pkg.instruction;
  return { ...pkg, instruction, local_paths: localPaths };
}
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${host}:${port}`);
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, panel, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/sources") return send(res, 200, await listSources());
    if (req.method === "GET" && url.pathname === "/api/state") return send(res, 200, url.searchParams.get("source") ? await (await queueFor(url.searchParams.get("source"))).list() : emptyState());
    const fileMatch = /^\/api\/package\/(PKG-\d{4,})\/file\/(original|gemini_instruction|glm_instruction|gemini_result)$/.exec(url.pathname);
    if (req.method === "GET" && fileMatch) return sendFile(res, await (await queueFor(url.searchParams.get("source"))).file(fileMatch[1], fileMatch[2]));
    const match = /^\/api\/package\/(PKG-\d{4,})$/.exec(url.pathname);
    if (req.method === "GET" && match) return send(res, 200, await presentPackage(url.searchParams.get("source"), match[1]));
    if (req.method !== "POST") return send(res, 404, { error: "not found" });
    if (req.headers.origin !== `http://${host}:${port}`) throw new Error("request must come from the local panel");
    const input = await readJsonBody(req);
    if (url.pathname === "/api/scan") return send(res, 200, await serial(async () => (await queueFor(input.source_object_id)).scan(input)));
    if (url.pathname === "/api/sync") return send(res, 200, await serial(async () => {
      const queue = await queueFor(input.source_object_id);
      if (input.source_object_id === CODEX_ROLLOUT_INGRESS.source_object_id) {
        const ingress = await syncCodexRolloutIngress({ sessionsRoot: codexSessionsRoot, threadId: codexThreadId, stateRoot: codexStateRoot, sourceFrame: "土匪熊低配运行-001" });
        await queue.scan(ingress.copy);
      }
      return queue.syncIncremental();
    }));
    if (url.pathname === "/api/import-chat") return send(res, 200, await serial(async () => { const copy = buildChatCorpus(input); return (await queueFor(copy.source_object_id)).scan(copy); }));
    if (url.pathname === "/api/import-shadow") return send(res, 200, await serial(async () => { const copy = parseShadowSampleTxt(input.raw); return (await queueFor(copy.source_object_id)).scan({ ...copy, repair_unstarted: true }); }));
    if (match && input.kind && typeof input.raw === "string") return send(res, 200, await serial(async () => (await queueFor(url.searchParams.get("source"))).submit(match[1], input.kind, input.raw)));
    const resolution = /^\/api\/resolve\/(PKG-\d{4,})$/.exec(url.pathname);
    if (resolution) return send(res, 200, await serial(async () => (await queueFor(url.searchParams.get("source"))).resolve(resolution[1], input)));
    return send(res, 404, { error: "not found" });
  } catch (error) { send(res, 400, { error: error.message }); }
});
server.listen(port, host, () => {
  const url = `http://${host}:${port}`;
  process.stdout.write(`M2 provisional panel: ${url}\nStaging: ${root}\nModel files: ${handoffRoot}\nClose this window to stop the panel.\n`);
  if (process.platform === "win32" && !process.argv.includes("--no-open")) execFile("powershell.exe", ["-NoProfile", "-Command", "Start-Process", url], { windowsHide: true }, () => {});
});
