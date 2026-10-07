import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { buildTimelineBlocks, processEventText } from "../public/chat-view-model.mjs";

const root = path.resolve(import.meta.dirname, "..");

test("W9 ships only the formal runtime asset set", async () => {
  const assetDir = path.join(root, "public", "assets", "w9");
  const files = (await readdir(assetDir)).sort();
  const pngFiles = files.filter((file) => file.endsWith(".png"));
  const webpFiles = files.filter((file) => file.endsWith(".webp"));
  assert.deepEqual(pngFiles, [
    "chat-edge-left.png", "chat-edge-right.png", "chat-line-branch.png", "chat-line-main.png",
    "chat-process-bar.png", "chat-user-bubble-frame.png", "data-agents.png", "data-app-tile.png",
    "data-bottom-steps.png", "data-calendar-frame.png", "data-edge-left.png", "data-edge-right.png",
    "data-foreground.png", "data-games.png", "data-ledger.png", "data-personality.png",
    "home-entry-chat.png", "home-entry-data.png", "home-hero-nightg-n-v2.png", "home-hero-nightg-n.png", "nav-back.png",
    "nav-home-door.png", "nav-theme-lamp.png",
  ]);
  assert.deepEqual(webpFiles, pngFiles.map((file) => file.replace(/\.png$/, ".webp")));
  await Promise.all(files.map((file) => access(path.join(assetDir, file))));
});

test("W9 pages expose the frozen dark-layout hierarchy without dashboard controls", async () => {
  const [home, chat, library, detail, script, styles, theme] = await Promise.all([
    readFile(path.join(root, "public", "home.html"), "utf8"),
    readFile(path.join(root, "public", "index.html"), "utf8"),
    readFile(path.join(root, "public", "library.html"), "utf8"),
    readFile(path.join(root, "public", "library-detail.html"), "utf8"),
    readFile(path.join(root, "public", "app.js"), "utf8"),
    readFile(path.join(root, "public", "styles.css"), "utf8"),
    readFile(path.join(root, "public", "theme.js"), "utf8"),
  ]);
  assert.match(home, /home-hero-nightg-n-v2\.webp/);
  assert.match(home, /home-lettering-20261007\.webp/);
  await access(path.join(root, "public/assets/home/home-lettering-20261007.webp"));
  assert.match(home, /欢迎回家.*Since 2026\.05\.07/);
  assert.doesNotMatch(home, /class="home-copy"|class="home-welcome"|class="home-since"/);
  assert.doesNotMatch(styles, /@font-face|Shibayi Handwriting|shibayi-handwriting-ui/);
  assert.match(home, /home-entry-chat\.webp/);
  assert.match(home, /home-entry-data\.webp/);
  assert.doesNotMatch(home, /长期主框 sandbox|<h1>NightG<\/h1>|logout/);

  assert.match(chat, /nav-home-door\.webp/);
  assert.match(chat, /chat-line-main\.webp/);
  assert.match(chat, /普通附件/);
  assert.match(chat, /递物箱/);
  assert.doesNotMatch(chat, /id="logout"|>资料页<|已连接/);
  assert.match(script, /\/api\/attachments/);
  assert.match(script, /\/api\/w7\/handoff-box/);

  assert.match(library, /data-calendar-frame\.webp/);
  assert.match(library, /data-bottom-steps\.webp/);
  assert.match(library, /view=agents/);
  assert.match(library, /view=games/);
  assert.doesNotMatch(library, /能力与 provider|递物箱|虚线/);
  assert.ok(library.indexOf('class="app-grid"') < library.indexOf('class="data-bottom-art"'));
  assert.match(detail, /nav-back\.webp/);
  assert.match(styles, /pointer-events:\s*none/);
  assert.match(styles, /--ng-bg:\s*#0f171f/i);
  assert.match(styles, /grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(theme, /saved \?\? "dark"/);
});

test("W9 timeline separates public process events from the full NightG response", () => {
  const events = [
    { id: "u1", type: "user.message", text: "一段很长的青翎消息", attachments: [], at: "2026-10-06T01:00:00Z" },
    { id: "a1", type: "turn.accepted", turnId: "t1" },
    { id: "tool1", type: "tool.requested", turnId: "t1", tool: "read_local_attachment" },
    { id: "tool2", type: "tool.resolved", turnId: "t1", tool: "read_local_attachment" },
    { id: "d1", type: "assistant.delta", turnId: "t1", itemId: "i1", delta: "完整" },
    { id: "d2", type: "assistant.delta", turnId: "t1", itemId: "i1", delta: "回复" },
    { id: "done", type: "turn.completed", turnId: "t1" },
  ];
  const blocks = buildTimelineBlocks(events);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].kind, "user");
  assert.equal(blocks[1].kind, "turn");
  assert.equal(blocks[1].response, "完整回复");
  assert.equal(blocks[1].completed, true);
  assert.deepEqual(blocks[1].process.map((event) => processEventText(event)), [
    "工具调用：read_local_attachment · 正在运行",
    "工具调用：read_local_attachment · 已完成",
  ]);
});

test("W9 process blocks keep public app-server items without duplicating messages or compaction", () => {
  const events = [
    { id: "u1", type: "user.message", text: "帮我查一下", attachments: [], at: "2026-10-06T01:00:00Z" },
    { id: "search-start", type: "item.started", turnId: "t1", item: { id: "s1", type: "webSearch" } },
    { id: "search-done", type: "item.completed", turnId: "t1", item: { id: "s1", type: "webSearch" } },
    { id: "other-start", type: "item.started", turnId: "t1", item: { id: "m1", type: "mcpToolCall" } },
    { id: "agent", type: "item.completed", turnId: "t1", item: { id: "a1", type: "agentMessage" } },
    { id: "compact-item", type: "item.completed", turnId: "t1", item: { id: "c1", type: "contextCompaction" } },
    { id: "compact", type: "compaction.completed", turnId: "t1" },
    { id: "delta", type: "assistant.delta", turnId: "t1", itemId: "a1", delta: "查到了" },
    { id: "done", type: "turn.completed", turnId: "t1" },
  ];

  const blocks = buildTimelineBlocks(events);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[1].response, "查到了");
  assert.deepEqual(blocks[1].process.map((event) => processEventText(event)), [
    "网页搜索 · 正在进行",
    "网页搜索 · 已完成",
    "公开过程（mcpToolCall） · 正在进行",
    "压缩已完成",
  ]);
});

test("W9 existing tool approval error and notice process text remains stable", () => {
  const approval = new Map([["approval-1", { decision: "accept" }]]);
  const events = [
    { type: "tool.requested", tool: "read_local_attachment" },
    { type: "tool.resolved", tool: "read_local_attachment" },
    { type: "approval.requested", approvalId: "approval-1", command: "git status" },
    { type: "error", message: "连接中断" },
    { type: "notice", message: "正在重试" },
  ];
  assert.deepEqual(events.map((event) => processEventText(event, approval)), [
    "工具调用：read_local_attachment · 正在运行",
    "工具调用：read_local_attachment · 已完成",
    "审核已处理：accept",
    "错误：连接中断",
    "正在重试",
  ]);
});
