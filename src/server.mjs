import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TimelineStore } from "./timeline-store.mjs";
import { AttachmentStore } from "./attachment-store.mjs";
import { ChatService } from "./chat-service.mjs";

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(sourceDir, "..");
const publicDir = path.join(rootDir, "public");
const runtimeDir = path.resolve(process.env.NIGHTG_RUNTIME_DIR ?? path.join(rootDir, "runtime", "stage4"));
const workspaceDir = path.resolve(process.env.NIGHTG_WORKSPACE_DIR ?? path.join(rootDir, "fixtures", "stage2"));
const port = Number(process.env.PORT ?? 4317);
const host = process.env.HOST ?? "127.0.0.1";

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(`${JSON.stringify(value)}\n`);
}

async function readJson(request, limit = 30 * 1024 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error("request body is too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

export async function createApplication({ customRuntimeDir = runtimeDir, customWorkspaceDir = workspaceDir, transportFactory } = {}) {
  const store = await new TimelineStore(customRuntimeDir).init();
  const attachmentStore = await new AttachmentStore(path.join(customRuntimeDir, "attachments")).init();
  const chat = await new ChatService({
    store,
    attachmentStore,
    workspaceDir: customWorkspaceDir,
    model: process.env.NIGHTG_MODEL ?? "gpt-5.5",
    effort: process.env.NIGHTG_EFFORT ?? "low",
    transportFactory,
  }).init();
  const streams = new Set();
  chat.on("event", (event) => {
    const payload = `event: timeline\ndata: ${JSON.stringify(event)}\n\n`;
    for (const stream of streams) stream.write(payload);
  });

  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host ?? "localhost"}`);
      if (request.method === "GET" && url.pathname === "/api/health") {
        return sendJson(response, 200, {
          ok: true,
          appServerReady: chat.transport.ready,
          experimentalDynamicTools: true,
          activeTurnId: store.state.activeTurnId,
          currentLineId: store.state.currentLineId,
          transition: store.state.transition?.phase ?? null,
          automation: chat.automation(),
          persistenceHealthy: !store.persistenceError,
          persistenceError: store.persistenceError?.message ?? null,
        });
      }
      if (request.method === "GET" && url.pathname === "/api/snapshot") {
        return sendJson(response, 200, chat.snapshot({
          lineId: url.searchParams.get("lineId") ?? undefined,
          before: url.searchParams.has("before") ? Number(url.searchParams.get("before")) : Infinity,
          limit: url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : 250,
        }));
      }
      if (request.method === "GET" && url.pathname === "/api/lines") {
        return sendJson(response, 200, { lines: chat.lines(), currentLineId: store.state.currentLineId });
      }
      if (request.method === "POST" && url.pathname === "/api/handoff") {
        return sendJson(response, 200, await chat.manualHandoff(await readJson(request)));
      }
      if (request.method === "GET" && url.pathname === "/api/automation") {
        return sendJson(response, 200, chat.automation());
      }
      if (request.method === "POST" && url.pathname === "/api/automation/auto-handoff") {
        const body = await readJson(request);
        return sendJson(
          response,
          200,
          await chat.setAutoHandoffAfterCompaction(body.enabled),
        );
      }
      if (request.method === "POST" && url.pathname === "/api/branches") {
        return sendJson(response, 201, await chat.createBranch(await readJson(request)));
      }
      const switchMatch = url.pathname.match(/^\/api\/lines\/([^/]+)\/switch$/);
      if (request.method === "POST" && switchMatch) {
        return sendJson(response, 200, await chat.switchLine(decodeURIComponent(switchMatch[1])));
      }
      const archiveBranchMatch = url.pathname.match(/^\/api\/branches\/([^/]+)\/archive$/);
      if (request.method === "POST" && archiveBranchMatch) {
        return sendJson(response, 200, await chat.archiveBranch(decodeURIComponent(archiveBranchMatch[1])));
      }
      if (request.method === "GET" && url.pathname === "/api/archives") {
        return sendJson(response, 200, chat.archives({
          query: url.searchParams.get("query") ?? "",
          cursor: url.searchParams.get("cursor") ?? 0,
          limit: url.searchParams.get("limit") ?? 30,
        }));
      }
      const archiveMatch = url.pathname.match(/^\/api\/archives\/([^/]+)$/);
      if (request.method === "GET" && archiveMatch) {
        const archive = chat.archive(decodeURIComponent(archiveMatch[1]));
        return archive
          ? sendJson(response, 200, archive)
          : sendJson(response, 404, { error: "archive not found" });
      }
      if (request.method === "GET" && url.pathname === "/api/events") {
        response.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
          connection: "keep-alive",
        });
        response.write("event: ready\ndata: {}\n\n");
        streams.add(response);
        request.on("close", () => streams.delete(response));
        return;
      }
      if (request.method === "POST" && url.pathname === "/api/messages") {
        const result = await chat.sendMessage(await readJson(request));
        return sendJson(response, result.duplicate ? 200 : 202, result);
      }
      if (request.method === "POST" && url.pathname === "/api/attachments") {
        const attachment = await attachmentStore.save(await readJson(request));
        const { path: ignoredPath, ...visible } = attachment;
        return sendJson(response, 201, visible);
      }
      const approvalMatch = url.pathname.match(/^\/api\/approvals\/([^/]+)$/);
      if (request.method === "POST" && approvalMatch) {
        const result = await chat.resolveApproval(decodeURIComponent(approvalMatch[1]), (await readJson(request)).decision);
        return sendJson(response, 200, result);
      }
      if (request.method === "GET") {
        const relative = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
        const filePath = path.resolve(publicDir, relative);
        if (!filePath.startsWith(publicDir + path.sep)) return sendJson(response, 403, { error: "forbidden" });
        try {
          const body = await readFile(filePath);
          response.writeHead(200, { "content-type": contentTypes[path.extname(filePath)] ?? "application/octet-stream" });
          return response.end(body);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
      sendJson(response, 404, { error: "not found" });
    } catch (error) {
      sendJson(response, 400, { error: error.message });
    }
  });

  return {
    server,
    chat,
    store,
    async close() {
      for (const stream of streams) stream.end();
      await chat.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = await createApplication();
  app.server.listen(port, host, () => {
    process.stdout.write(`NightG Stage 4 chat: http://${host}:${port}\n`);
  });
  const stop = async () => {
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
