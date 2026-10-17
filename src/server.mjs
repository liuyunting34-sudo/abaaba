import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TimelineStore } from "./timeline-store.mjs";
import { AttachmentStore } from "./attachment-store.mjs";
import { ChatService } from "./chat-service.mjs";
import { AccessControl, assertSafeBindHost, sameOrigin } from "./access-control.mjs";
import { LibraryStore } from "./library-store.mjs";
import { IncrementalBackupService } from "./incremental-backup.mjs";
import {
  DeterministicMultimodalProvider,
  HandoffBoxStore,
  SandboxMemoryProvider,
  SandboxRecallProvider,
  initW7SandboxRoot,
} from "./w7-sandbox.mjs";
import { HeartbeatBridge } from "./heartbeat-bridge.mjs";
import { GameHouse } from "./game-house.mjs";
import { createDefaultToolRegistry } from "./default-tool-registry.mjs";
import { FullStackReadinessTransport } from "./full-stack-m7/runtime-attestation.mjs";
import { normalizeAccountQuota } from "./account-quota.mjs";
import { createClientDiagnosticSink } from "./web-client-diagnostics.mjs";

const sourceDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(sourceDir, "..");
const publicDir = path.join(rootDir, "public");
const runtimeDir = path.resolve(process.env.NIGHTG_RUNTIME_DIR ?? path.join(rootDir, "runtime", "stage4"));
const workspaceDir = path.resolve(process.env.NIGHTG_WORKSPACE_DIR ?? path.join(rootDir, "fixtures", "stage2"));
const libraryDir = path.resolve(process.env.NIGHTG_LIBRARY_DIR ?? path.join(rootDir, "fixtures", "stage6", "library"));
const port = Number(process.env.PORT ?? 4317);
const host = process.env.HOST ?? "127.0.0.1";

function sendJson(response, status, value) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(`${JSON.stringify(value)}\n`);
}

function capabilityStatus(provider) {
  try {
    return { available: true, ...provider.status() };
  } catch (error) {
    return { available: false, error: error.message };
  }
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
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webp": "image/webp",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

export async function createApplication({
  customRuntimeDir = runtimeDir,
  customWorkspaceDir = workspaceDir,
  customLibraryDir = libraryDir,
  customW7SandboxDir = process.env.NIGHTG_W7_SANDBOX_DIR,
  customRecallProvider = null,
  customBackupDir,
  customAccessToken = process.env.NIGHTG_ACCESS_TOKEN,
  secureCookie = process.env.NIGHTG_COOKIE_SECURE === "1",
  accessNow,
  transportFactory,
  fullStackComposition = null,
} = {}) {
  const resolvedRuntimeDir = path.resolve(fullStackComposition?.profile?.roots?.runtime ?? customRuntimeDir);
  const resolvedWorkspaceDir = path.resolve(fullStackComposition?.profile?.roots?.workspace ?? customWorkspaceDir);
  const resolvedLibraryDir = path.resolve(fullStackComposition?.profile?.roots?.library ?? customLibraryDir);
  const w7SandboxDir = fullStackComposition ? null : await initW7SandboxRoot(
    resolvedRuntimeDir,
    customW7SandboxDir ?? path.join(resolvedRuntimeDir, "w7-sandbox"),
  );
  const store = await new TimelineStore(resolvedRuntimeDir).init();
  const accessControl = await AccessControl.create({
    runtimeDir: resolvedRuntimeDir,
    token: customAccessToken,
    secureCookie,
    now: accessNow,
  });
  const attachmentStore = fullStackComposition?.attachments ?? await new AttachmentStore(path.join(resolvedRuntimeDir, "attachments")).init();
  const libraryStore = fullStackComposition?.libraryStore ?? await new LibraryStore(resolvedLibraryDir, {
    writeRootDir: path.join(resolvedRuntimeDir, "stage6-library-overlay"),
  }).init();
  const foregroundSeed = libraryStore.foregroundIndex();
  const memoryProvider = fullStackComposition?.memory ?? await new SandboxMemoryProvider(path.join(w7SandboxDir, "memory-provider"), {
    initialForeground: {
      current: foregroundSeed.current,
      history: foregroundSeed.history.map((entry) => libraryStore.foregroundVersion(entry.version)),
    },
  }).init();
  const recallProvider = fullStackComposition?.memory ?? customRecallProvider ?? new SandboxRecallProvider();
  const handoffBox = fullStackComposition?.dropbox ?? await new HandoffBoxStore(path.join(w7SandboxDir, "handoff-box")).init();
  const multimodalProvider = fullStackComposition ? null : new DeterministicMultimodalProvider({
    configuredModel: process.env.NIGHTG_OPENROUTER_GEMINI_MODEL ?? null,
  });
  const gameHouse = fullStackComposition ? null : await new GameHouse(path.join(w7SandboxDir, "game-house")).init();
  const toolRegistry = fullStackComposition?.registry ?? createDefaultToolRegistry({
    attachmentStore,
    libraryStore,
    handoffBox,
    multimodalProvider,
    memoryProvider,
    recallProvider,
    gameHouse,
  });
  const backupService = new IncrementalBackupService(
    path.resolve(fullStackComposition?.profile?.roots?.backups ?? customBackupDir ?? path.join(resolvedRuntimeDir, "backups")),
  );
  const chat = await new ChatService({
    store,
    attachmentStore,
    libraryStore,
    memoryProvider,
    toolRegistry,
    workspaceDir: resolvedWorkspaceDir,
    model: fullStackComposition?.profile?.model?.name ?? process.env.NIGHTG_MODEL ?? "gpt-5.5",
    effort: fullStackComposition?.profile?.model?.effort ?? process.env.NIGHTG_EFFORT ?? "low",
    transportFactory: transportFactory ?? (fullStackComposition ? () => new FullStackReadinessTransport({ composition: fullStackComposition }) : undefined),
    readinessProfile: fullStackComposition?.profile ?? null,
    continuity: fullStackComposition?.continuity ?? null,
    startupContext: fullStackComposition?.contextItems
      ? { items: fullStackComposition.contextItems, descriptor: fullStackComposition.profile.context_snapshot }
      : null,
  }).init();
  const heartbeatBridge = fullStackComposition ? null : await new HeartbeatBridge(path.join(w7SandboxDir, "heartbeat"), {
    trigger: (payload) => chat.triggerHeartbeat(payload),
  }).init();
  const streams = new Set();
  const clientDiagnostics = createClientDiagnosticSink(resolvedRuntimeDir);
  function writeTimeline(stream, event) {
    if (!event?.sequence || event.sequence <= stream.lastSent) return;
    stream.response.write(`id: ${event.sequence}\nevent: timeline\ndata: ${JSON.stringify(event)}\n\n`);
    stream.lastSent = event.sequence;
  }
  chat.on("event", (event) => {
    for (const stream of streams) {
      if (stream.ready) writeTimeline(stream, event);
      else stream.pending.push(event);
    }
    if (event.type === "task.checkpoint" || (event.type === "task.archive" && event.status === "archived")) {
      backupService.schedule({ store, attachmentStore, libraryStore }).catch(() => {});
    }
  });

  const handleRequest = async (request, response) => {
    try {
      const url = new URL(request.url, `http://${request.headers.host ?? "localhost"}`);
      if (url.pathname === "/api/session") {
        if (request.method === "GET") {
          return sendJson(response, 200, { authenticated: accessControl.authenticated(request) });
        }
        if (!sameOrigin(request)) return sendJson(response, 403, { error: "origin is not allowed" });
        if (request.method === "POST") {
          const body = await readJson(request, 4096);
          if (!accessControl.validToken(body.token)) {
            return sendJson(response, 401, { error: "访问码不正确" });
          }
          response.setHeader("set-cookie", accessControl.issueCookie());
          return sendJson(response, 200, { authenticated: true });
        }
        if (request.method === "DELETE") {
          response.setHeader("set-cookie", accessControl.clearCookie());
          return sendJson(response, 200, { authenticated: false });
        }
      }

      const publicAsset = new Set(["/login.html", "/login.js", "/styles.css"]);
      const authenticated = accessControl.authenticated(request);
      if (!authenticated && !publicAsset.has(url.pathname)) {
        if (url.pathname.startsWith("/api/")) return sendJson(response, 401, { error: "authentication required" });
        response.writeHead(302, { location: "/login.html" });
        return response.end();
      }
      if (authenticated && !sameOrigin(request) && !["GET", "HEAD"].includes(request.method)) {
        return sendJson(response, 403, { error: "origin is not allowed" });
      }

      if (request.method === "POST" && url.pathname === "/api/client-diagnostics") {
        const body = await readJson(request, 16 * 1024);
        // Diagnostics failure must not disrupt the chat or report private input.
        await clientDiagnostics.record(body.entries).catch(() => {});
        response.writeHead(204);
        return response.end();
      }
      if (request.method === "GET" && url.pathname === "/api/quota") {
        response.setHeader("cache-control", "no-store");
        try {
          return sendJson(response, 200, normalizeAccountQuota(await chat.transport.request("account/rateLimits/read")));
        } catch {
          return sendJson(response, 200, normalizeAccountQuota(null));
        }
      }
      if (request.method === "GET" && url.pathname === "/api/health") {
        return sendJson(response, 200, {
          ok: true,
          appServerReady: chat.transport.ready,
          experimentalDynamicTools: true,
          activeTurnId: store.state.activeTurnId,
          currentLineId: store.state.currentLineId,
          transition: store.state.transition?.phase ?? null,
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
        return sendJson(response, 200, {
          lines: chat.lines(),
          currentLineId: store.state.currentLineId,
          activeTurnId: store.state.activeTurnId,
          transition: store.state.transition
            ? {
                type: store.state.transition.type,
                phase: store.state.transition.phase,
                lineId: store.state.transition.lineId,
              }
            : null,
        });
      }
      if (request.method === "GET" && url.pathname === "/api/library/capabilities") {
        return sendJson(response, 200, libraryStore.capabilities());
      }
      if (request.method === "GET" && new Set(["/api/w7/capabilities", "/api/w8/capabilities"]).has(url.pathname)) {
        return sendJson(response, 200, {
          stage: "W8",
          integration: "long_running_single_main_sandbox",
          sandboxOnly: true,
          mutableRoot: "runtime/w7-sandbox",
          canonicalNightGConnected: false,
          m7Connected: false,
          tools: chat.toolStatus(),
          memory: capabilityStatus(memoryProvider),
          recall: capabilityStatus(recallProvider),
          multimodal: capabilityStatus(multimodalProvider),
          heartbeat: capabilityStatus(heartbeatBridge),
          gameHouse: capabilityStatus(gameHouse),
          handoffBox: { available: true, ordinaryAttachmentStore: false, automaticChatInjection: false },
          maintenanceHandoffUi: false,
          compactionMovesThread: false,
          m5Route: false,
        });
      }
      if (request.method === "GET" && url.pathname === "/api/w7/handoff-box") {
        return sendJson(response, 200, { items: handoffBox.list(), automaticChatInjection: false });
      }
      if (request.method === "POST" && url.pathname === "/api/w7/handoff-box") {
        const body = await readJson(request);
        const item = await handoffBox.put({
          actor: "qingling",
          name: body.name,
          mimeType: body.mimeType,
          dataBase64: body.dataBase64,
        });
        return sendJson(response, 201, item);
      }
      if (request.method === "GET" && url.pathname === "/api/w7/heartbeat") {
        return heartbeatBridge ? sendJson(response, 200, heartbeatBridge.status()) : sendJson(response, 404, { error: "heartbeat adapter is not configured" });
      }
      if (request.method === "POST" && url.pathname === "/api/w7/heartbeat/trigger") {
        return heartbeatBridge ? sendJson(response, 200, await heartbeatBridge.triggerDue({ force: true })) : sendJson(response, 404, { error: "heartbeat adapter is not configured" });
      }
      if (request.method === "GET" && url.pathname === "/api/w7/games") {
        return gameHouse ? sendJson(response, 200, { modules: gameHouse.listModules() }) : sendJson(response, 404, { error: "game adapter is not configured" });
      }
      if (request.method === "POST" && url.pathname === "/api/w7/games") {
        return gameHouse ? sendJson(response, 201, await gameHouse.start((await readJson(request)).moduleId)) : sendJson(response, 404, { error: "game adapter is not configured" });
      }
      const gameSaveMatch = url.pathname.match(/^\/api\/w7\/games\/([^/]+)\/save$/);
      if (request.method === "POST" && gameSaveMatch) {
        return gameHouse ? sendJson(response, 200, await gameHouse.save(decodeURIComponent(gameSaveMatch[1]), await readJson(request))) : sendJson(response, 404, { error: "game adapter is not configured" });
      }
      const gameEndMatch = url.pathname.match(/^\/api\/w7\/games\/([^/]+)\/end$/);
      if (request.method === "POST" && gameEndMatch) {
        return gameHouse ? sendJson(response, 200, await gameHouse.end(decodeURIComponent(gameEndMatch[1]))) : sendJson(response, 404, { error: "game adapter is not configured" });
      }
      if (request.method === "GET" && url.pathname === "/api/library/diaries") {
        const month = url.searchParams.get("month") ?? "";
        return sendJson(response, 200, { month, dates: libraryStore.listPublicDiaryDates(month) });
      }
      if (request.method === "GET" && url.pathname === "/api/library/people") {
        response.setHeader("cache-control", "no-store");
        return sendJson(response, 200, await libraryStore.peopleBook());
      }
      const diaryMatch = url.pathname.match(/^\/api\/library\/diaries\/(\d{4}-\d{2}-\d{2})$/);
      if (request.method === "GET" && diaryMatch) {
        const diary = await libraryStore.readPublicDiary(diaryMatch[1]);
        return diary
          ? sendJson(response, 200, diary)
          : sendJson(response, 404, { error: "public diary not found" });
      }
      const documentDiffMatch = url.pathname.match(/^\/api\/library\/documents\/(agents|personality)\/diff$/);
      if (request.method === "GET" && documentDiffMatch) {
        const result = libraryStore.documentDiff(
          documentDiffMatch[1],
          url.searchParams.get("from"),
          url.searchParams.get("to"),
        );
        return result
          ? sendJson(response, 200, result)
          : sendJson(response, 404, { error: "document version not found" });
      }
      const documentVersionMatch = url.pathname.match(/^\/api\/library\/documents\/(agents|personality)\/([^/]+)$/);
      if (request.method === "GET" && documentVersionMatch) {
        const result = libraryStore.documentVersion(documentVersionMatch[1], decodeURIComponent(documentVersionMatch[2]));
        return result
          ? sendJson(response, 200, result)
          : sendJson(response, 404, { error: "document version not found" });
      }
      const documentIndexMatch = url.pathname.match(/^\/api\/library\/documents\/(agents|personality)$/);
      if (request.method === "GET" && documentIndexMatch) {
        return sendJson(response, 200, libraryStore.documentIndex(documentIndexMatch[1]));
      }
      if (request.method === "GET" && url.pathname === "/api/library/foreground") {
        return sendJson(response, 200, memoryProvider.foregroundIndex());
      }
      const foregroundMatch = url.pathname.match(/^\/api\/library\/foreground\/([^/]+)$/);
      if (request.method === "GET" && foregroundMatch) {
        const result = memoryProvider.foregroundVersion(decodeURIComponent(foregroundMatch[1]));
        return result
          ? sendJson(response, 200, result)
          : sendJson(response, 404, { error: "foreground version not found" });
      }
      if (request.method === "GET" && url.pathname === "/api/library/ledger") {
        return sendJson(response, 200, await libraryStore.ledgerView());
      }
      if (request.method === "POST" && url.pathname === "/api/library/ledger/reconcile") {
        return sendJson(response, 200, await libraryStore.reconcileLedger());
      }
      if (request.method === "GET" && url.pathname === "/api/library/history/search") {
        return sendJson(response, 200, {
          query: url.searchParams.get("query") ?? "",
          candidates: libraryStore.searchLegacy(url.searchParams.get("query") ?? "", {
            limit: url.searchParams.get("limit") ?? 8,
          }),
        });
      }
      const historyChunkMatch = url.pathname.match(/^\/api\/library\/history\/([^/]+)$/);
      if (request.method === "GET" && historyChunkMatch) {
        const chunk = libraryStore.readLegacyChunk(decodeURIComponent(historyChunkMatch[1]));
        return chunk
          ? sendJson(response, 200, chunk)
          : sendJson(response, 404, { error: "visible-history candidate not found" });
      }
      if (request.method === "GET" && url.pathname === "/api/backups/status") {
        return sendJson(response, 200, backupService.status());
      }
      if (request.method === "POST" && url.pathname === "/api/backups/run") {
        return sendJson(response, 200, await backupService.schedule({ store, attachmentStore, libraryStore }));
      }
      if (request.method === "POST" && url.pathname === "/api/handoff") {
        return sendJson(response, 200, await chat.manualHandoff(await readJson(request)));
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
        const requestedAfter = Math.max(
          0,
          Number(request.headers["last-event-id"] ?? url.searchParams.get("after") ?? 0) || 0,
        );
        const stream = { response, lastSent: requestedAfter, ready: false, pending: [] };
        streams.add(stream);
        const cutoff = store.events.at(-1)?.sequence ?? 0;
        for (const event of store.events) {
          if (event.sequence > requestedAfter && event.sequence <= cutoff) writeTimeline(stream, event);
        }
        stream.ready = true;
        for (const event of stream.pending.sort((a, b) => a.sequence - b.sequence)) writeTimeline(stream, event);
        stream.pending = [];
        response.write(`event: ready\ndata: ${JSON.stringify({ cursor: stream.lastSent })}\n\n`);
        const heartbeat = setInterval(() => response.write(": keep-alive\n\n"), 25_000);
        request.on("close", () => {
          clearInterval(heartbeat);
          streams.delete(stream);
        });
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
          const headers = {
            "content-type": contentTypes[path.extname(filePath)] ?? "application/octet-stream",
            "cache-control": url.pathname.startsWith("/assets/w9/")
              ? "public, max-age=31536000, immutable"
              : "no-cache",
          };
          response.writeHead(200, headers);
          return response.end(body);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
      sendJson(response, 404, { error: "not found" });
    } catch (error) {
      sendJson(response, error?.code === "ACTIVE_TURN" ? 409 : 400, { error: error.message });
    }
  };
  const servers = new Set();
  const server = http.createServer(handleRequest);
  servers.add(server);

  return {
    server,
    chat,
    store,
    libraryStore,
    memoryProvider,
    recallProvider,
    handoffBox,
    multimodalProvider,
    heartbeatBridge,
    gameHouse,
    toolRegistry,
    w7SandboxDir,
    backupService,
    accessControl,
    createAdditionalServer() {
      const additional = http.createServer(handleRequest);
      servers.add(additional);
      return additional;
    },
    async close() {
      await clientDiagnostics.flush();
      for (const stream of streams) stream.response.end();
      await chat.close();
      await backupService.schedule({ store, attachmentStore, libraryStore });
      await backupService.flush();
      await Promise.all([...servers].map(async (entry) => {
        if (!entry.listening) return;
        const closed = new Promise((resolve) => entry.close(resolve));
        entry.closeIdleConnections?.();
        await closed;
      }));
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assertSafeBindHost(host);
  const app = await createApplication();
  const listeners = [{ server: app.server, host }];
  if (process.env.NIGHTG_LOOPBACK_MIRROR === "1" && !["127.0.0.1", "localhost", "::1"].includes(host)) {
    listeners.push({ server: app.createAdditionalServer(), host: "127.0.0.1" });
  }
  try {
    await Promise.all(listeners.map(({ server: listener, host: bindHost }) => new Promise((resolve, reject) => {
      listener.once("error", reject);
      listener.listen(port, bindHost, () => {
        listener.off("error", reject);
        process.stdout.write(`NightG W8 sandbox prototype: http://${bindHost}:${port}\n`);
        resolve();
      });
    })));
  } catch (error) {
    await app.close();
    throw error;
  }
  process.stdout.write(`Access token file: ${app.accessControl.tokenPath}\n`);
  if (app.accessControl.generated) process.stdout.write(`First-use access code: ${app.accessControl.token}\n`);
  const stop = async () => {
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
