import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { LibraryStore } from "../src/library-store.mjs";
import { IncrementalBackupService } from "../src/incremental-backup.mjs";
import { TimelineStore } from "../src/timeline-store.mjs";
import { AttachmentStore } from "../src/attachment-store.mjs";
import { ChatService } from "../src/chat-service.mjs";
import { createApplication } from "../src/server.mjs";

const TOKEN = "stage6-test-access-token-123456789";

class IdleTransport extends EventEmitter {
  constructor() {
    super();
    this.ready = false;
    this.sessionId = "stage6-idle";
  }
  async start() { this.ready = true; }
  close() { this.ready = false; }
}

async function makeLibrary(root) {
  await mkdir(path.join(root, "public-diaries"), { recursive: true });
  await mkdir(path.join(root, "private-diaries"), { recursive: true });
  await mkdir(path.join(root, "legacy-visible-history"), { recursive: true });
  await mkdir(path.join(root, "special-calibration"), { recursive: true });
  await writeFile(path.join(root, "public-diaries", "2026-09-03.md"), "公开的纸船日记", "utf8");
  await writeFile(path.join(root, "private-diaries", "2026-09-04.md"), "PRIVATE_SENTINEL", "utf8");
  await writeFile(path.join(root, "legacy-visible-history", "old.md"), "月桂纸船只存在于合成旧对话。", "utf8");
  await writeFile(path.join(root, "special-calibration", "persona.md"), "CALIBRATION_SENTINEL", "utf8");
}

async function listen(app) {
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${app.server.address().port}`;
}

async function login(base) {
  const response = await fetch(`${base}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ token: TOKEN }),
  });
  assert.equal(response.status, 200);
  return response.headers.get("set-cookie").split(";")[0];
}

test("Stage 6 library exposes only public diaries and bounded old visible-history candidates", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage6-library-"));
  try {
    await makeLibrary(root);
    const library = await new LibraryStore(root).init();
    assert.deepEqual(library.listPublicDiaryDates("2026-09"), ["2026-09-03"]);
    assert.equal((await library.readPublicDiary("2026-09-03")).content, "公开的纸船日记");
    assert.equal(await library.readPublicDiary("2026-09-04"), null);

    const candidates = library.searchLegacy("月桂纸船");
    assert.equal(candidates.length, 1);
    assert.match(candidates[0].snippet, /合成旧对话/);
    assert.match(library.readLegacyChunk(candidates[0].id).content, /月桂纸船/);
    assert.deepEqual(library.searchLegacy("PRIVATE_SENTINEL"), []);
    assert.deepEqual(library.searchLegacy("CALIBRATION_SENTINEL"), []);
    assert.equal(library.capabilities().legacyVisibleHistory.listedInUi, false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("Stage 6 continuity-shaped dynamic tools stay inside the isolated fixture library", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage6-tools-"));
  let chat;
  try {
    const libraryRoot = path.join(root, "library");
    await makeLibrary(libraryRoot);
    const store = await new TimelineStore(path.join(root, "runtime")).init();
    const attachmentStore = await new AttachmentStore(path.join(root, "runtime", "attachments")).init();
    const libraryStore = await new LibraryStore(libraryRoot, {
      writeRootDir: path.join(root, "writing-overlay"),
      now: () => new Date("2026-09-18T12:00:00Z"),
    }).init();
    const transport = new IdleTransport();
    chat = await new ChatService({
      store,
      attachmentStore,
      libraryStore,
      workspaceDir: root,
      transportFactory: () => transport,
    }).init();
    const result = await new Promise((resolve, reject) => {
      transport.emit("serverRequest", {
        id: "tool-request-1",
        method: "item/tool/call",
        params: {
          tool: "list_public_diary_dates",
          callId: "call-1",
          threadId: "thread-1",
          turnId: "turn-1",
          arguments: { month: "2026-09" },
        },
      }, { resolve, reject });
    });
    const payload = JSON.parse(result.contentItems[0].text);
    assert.deepEqual(payload.dates, ["2026-09-03"]);
    const writeResult = await new Promise((resolve, reject) => {
      transport.emit("serverRequest", {
        id: "tool-request-2",
        method: "item/tool/call",
        params: {
          tool: "save_daily_writing",
          callId: "call-2",
          threadId: "thread-1",
          turnId: "turn-1",
          arguments: {
            target_day: "today",
            public_text: "公开覆盖层内容",
            private_text: "PRIVATE_OVERLAY_SENTINEL",
            finish_daily_period: true,
            idempotency_key: "stage6-write-001",
          },
        },
      }, { resolve, reject });
    });
    assert.deepEqual(JSON.parse(writeResult.contentItems[0].text), {
      writing_saved: true,
      daily_period_finished: true,
      idempotent_replay: false,
    });
    const replay = await libraryStore.saveDailyWriting({
      target_day: "today",
      public_text: "公开覆盖层内容",
      private_text: "PRIVATE_OVERLAY_SENTINEL",
      finish_daily_period: true,
      idempotency_key: "stage6-write-001",
    });
    assert.equal(replay.idempotent_replay, true);
    const publicDiary = await libraryStore.readPublicDiary("2026-09-18");
    assert.match(publicDiary.content, /公开覆盖层内容/);
    assert.doesNotMatch(publicDiary.content, /PRIVATE_OVERLAY_SENTINEL/);
    assert.equal(store.events.some((event) => event.type === "tool.resolved"), true);
  } finally {
    if (chat) await chat.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("authenticated diary API is read-only and the third page omits old-history browsing", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage6-http-"));
  let app;
  try {
    const libraryRoot = path.join(root, "library");
    await makeLibrary(libraryRoot);
    app = await createApplication({
      customRuntimeDir: path.join(root, "runtime"),
      customWorkspaceDir: root,
      customLibraryDir: libraryRoot,
      customBackupDir: path.join(root, "backups"),
      customAccessToken: TOKEN,
      transportFactory: () => new IdleTransport(),
    });
    const base = await listen(app);
    const cookie = await login(base);
    const calendar = await (await fetch(`${base}/api/library/diaries?month=2026-09`, { headers: { cookie } })).json();
    assert.deepEqual(calendar.dates, ["2026-09-03"]);
    const privateResponse = await fetch(`${base}/api/library/diaries/2026-09-04`, { headers: { cookie } });
    assert.equal(privateResponse.status, 404);
    const writeResponse = await fetch(`${base}/api/library/diaries/2026-09-03`, {
      method: "POST",
      headers: { cookie, origin: base, "content-type": "application/json" },
      body: JSON.stringify({ content: "attempted edit" }),
    });
    assert.equal(writeResponse.status, 404);
    const page = await (await fetch(`${base}/library.html`, { headers: { cookie } })).text();
    assert.match(page, /分 task 档案/);
    assert.doesNotMatch(page, /legacy-visible-history|旧 175 万字|PRIVATE_SENTINEL/);
  } finally {
    if (app) await app.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("incremental backup adds only new events and restores into an empty runtime", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-stage6-backup-"));
  try {
    const runtime = path.join(root, "runtime");
    const libraryRoot = path.join(root, "library");
    await makeLibrary(libraryRoot);
    const store = await new TimelineStore(runtime).init();
    const attachments = await new AttachmentStore(path.join(runtime, "attachments")).init();
    const library = await new LibraryStore(libraryRoot, {
      writeRootDir: path.join(runtime, "stage6-library-overlay"),
      now: () => new Date("2026-09-18T12:00:00Z"),
    }).init();
    await library.saveDailyWriting({
      target_day: "today",
      public_text: "需要随增量备份恢复的公开内容",
      private_text: "RESTORED_PRIVATE_SENTINEL",
      finish_daily_period: false,
      idempotency_key: "stage6-backup-writing-001",
    });
    await store.append({ id: "event-1", type: "notice", message: "first" });
    const attachment = await attachments.save({
      name: "note.txt",
      mimeType: "text/plain",
      dataBase64: Buffer.from("fixture attachment").toString("base64"),
    });
    const backups = new IncrementalBackupService(path.join(root, "backups"));
    const first = await backups.backup({ store, attachmentStore: attachments, libraryStore: library });
    assert.equal(first.addedEvents, 1);
    assert.equal(first.addedAttachments, 1);
    assert.equal(first.addedContinuityOperations, 1);

    await store.append({ id: "event-2", type: "notice", message: "second" });
    const second = await backups.backup({ store, attachmentStore: attachments, libraryStore: library });
    assert.equal(second.addedEvents, 1);
    assert.equal(second.addedAttachments, 0);
    assert.equal(second.addedContinuityOperations, 0);

    const restoredRoot = path.join(root, "restored");
    const restored = await backups.restore(store.state.logicalConversationId, restoredRoot);
    assert.equal(restored.eventCount, 2);
    assert.equal(restored.attachmentCount, 1);
    assert.equal(restored.continuityOperationCount, 1);
    const restoredStore = await new TimelineStore(restoredRoot).init();
    const restoredAttachments = await new AttachmentStore(path.join(restoredRoot, "attachments")).init();
    assert.deepEqual(restoredStore.events.map((event) => event.id), ["event-1", "event-2"]);
    assert.equal(await restoredAttachments.readTextChunk(attachment.id).then((entry) => entry.content), "fixture attachment");
    const restoredLibrary = await new LibraryStore(libraryRoot, {
      writeRootDir: path.join(restoredRoot, "stage6-library-overlay"),
    }).init();
    const restoredDiary = await restoredLibrary.readPublicDiary("2026-09-18");
    assert.match(restoredDiary.content, /随增量备份恢复/);
    assert.doesNotMatch(restoredDiary.content, /RESTORED_PRIVATE_SENTINEL/);

    const backupText = await readFile(
      path.join(root, "backups", store.state.logicalConversationId, "checkpoint.json"),
      "utf8",
    );
    assert.doesNotMatch(backupText, /access-token|stage6-test-access-token/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
