import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { LocalContinuity } from "../src/full-stack-m7/continuity.mjs";

function powershell(command, input) {
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.stdin.on("error", error => { if (error.code !== "EPIPE") reject(error); });
    child.on("close", code => resolve({ code, stdout, stderr }));
    child.stdin.end(JSON.stringify(input));
  });
}

test("generated Windows hook invokes the quoted executable without changing generic command", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-hook-command-"));
  try {
    const workspace = path.join(root, "workspace with spaces");
    const continuity = await new LocalContinuity({
      profile: { roots: { workspace, logs: path.join(root, "logs"), library: path.join(root, "library") } },
      pythonExe: process.execPath, sources: {}, library: {},
    }).init();
    const config = JSON.parse(await readFile(path.join(workspace, ".codex/hooks.json"), "utf8"));
    const hook = config.hooks.PostCompact[0].hooks[0];
    assert.equal(hook.commandWindows, `& ${hook.command}`);
    assert.ok(hook.command.startsWith(`"${process.execPath}" `));
    assert.ok(hook.command.includes(`--settings "${continuity.settingsFile}"`));
    assert.equal(config.hooks.PostCompact[0].matcher, "auto");
    assert.equal(hook.timeout, 60);
  } finally { await rm(root, { recursive: true, force: true }); }
});

const captureSource = process.env.NIGHTG_CAPTURE_TEST_SOURCE;
const pythonExe = process.env.NIGHTG_CAPTURE_TEST_PYTHON;
test("PowerShell callback saves a synthetic closed interval once and retains the session guard", {
  skip: process.platform !== "win32" || !captureSource || !pythonExe,
}, async () => {
  // The supplied capture implementation is read/copied only. All transcript,
  // settings, archives and logs below belong to this disposable fixture.
  const root = await mkdtemp(path.join(os.tmpdir(), "nightg-postcompact-"));
  try {
    const workspace = path.join(root, "灯下 fixture with spaces");
    const continuity = await new LocalContinuity({
      profile: { roots: { workspace, logs: path.join(root, "logs"), library: path.join(root, "library") } },
      library: {}, pythonExe,
      sources: { "capture.py": captureSource, "local-continuity.py": new URL("../scripts/local-continuity.py", import.meta.url) },
    }).init();
    await continuity.bind("synthetic-postcompact-session");
    const settings = JSON.parse(await readFile(continuity.settingsFile, "utf8"));
    const config = JSON.parse(await readFile(path.join(workspace, ".codex/hooks.json"), "utf8"));
    const hook = config.hooks.PostCompact[0].hooks[0];
    const at = seconds => new Date(Date.now() - seconds * 1000).toISOString();
    const transcript = path.join(root, "synthetic-transcript.jsonl");
    await writeFile(transcript, [
      { timestamp: at(60), type: "compacted", payload: { window_number: 1, window_id: "fixture-window-1" } },
      { timestamp: at(50), type: "response_item", payload: { type: "message", id: "fixture-user", role: "user", content: [{ type: "input_text", text: "合成输入" }] } },
      { timestamp: at(40), type: "response_item", payload: { type: "message", id: "fixture-assistant", role: "assistant", content: [{ type: "output_text", text: "合成回复" }] } },
      { timestamp: at(5), type: "compacted", payload: { window_number: 2, window_id: "fixture-window-2" } },
    ].map(value => JSON.stringify(value)).join("\n") + "\n", "utf8");
    const input = { session_id: "synthetic-postcompact-session", hook_event_name: "PostCompact", trigger: "auto", transcript_path: transcript, cwd: workspace, turn_id: "fixture-turn" };

    const old = await powershell(hook.command, input);
    assert.notEqual(old.code, 0, "old quoted-path command fails before Python starts");
    assert.equal((await readdir(settings.archive_dir)).length, 0);
    assert.match(old.stderr, /UnexpectedToken|ParserError/);

    const first = await powershell(hook.commandWindows, input);
    assert.equal(first.code, 0, first.stderr || first.stdout);
    assert.equal(JSON.parse(first.stdout).ok, true);
    const archives = await readdir(settings.archive_dir);
    assert.deepEqual(archives, ["nightg-visible-interval-000001-000002.jsonl"]);
    const archived = (await readFile(path.join(settings.archive_dir, archives[0]), "utf8")).trim().split("\n").map(JSON.parse);
    assert.equal(archived[0].visible_message_count, 2);
    assert.equal(archived.filter(row => row.record_type === "message").length, 2);

    const repeated = await powershell(hook.commandWindows, input);
    assert.equal(repeated.code, 0, repeated.stderr || repeated.stdout);
    assert.deepEqual(await readdir(settings.archive_dir), archives);
    const log = (await readFile(settings.event_log, "utf8")).trim().split("\n").map(JSON.parse);
    assert.deepEqual(log.map(event => event.result), ["captured", "already_captured"]);

    const wrongSession = await powershell(hook.commandWindows, { ...input, session_id: "another-synthetic-session" });
    assert.equal(wrongSession.code, 0);
    assert.equal((await readFile(settings.event_log, "utf8")).trim().split("\n").length, 2);
    assert.deepEqual(await readdir(settings.archive_dir), archives);
  } finally { await rm(root, { recursive: true, force: true }); }
});
