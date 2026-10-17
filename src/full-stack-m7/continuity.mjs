import { cp, mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const exists = file => stat(file).then(() => true, e => e.code === "ENOENT" ? false : Promise.reject(e));
const wrapper = fileURLToPath(new URL("../../scripts/local-continuity.py", import.meta.url));
const ownerWorkspace = fileURLToPath(new URL("../../../", import.meta.url));
const plugin = "C:/Users/86130/.codex/plugins/cache/personal/v04-continuity/0.1.0-preview+codex.20260906051344/mcp";

async function atomicJson(file, data) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  await rename(temporary, file);
}

// Adapt paths and transport only. Capture, range selection, and diary transactions
// are the already installed main-thread implementations, copied without private data.
export class LocalContinuity {
  constructor({ profile, library, pythonExe = "C:/Users/86130/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe", sources = null }) {
    this.profile = profile;
    this.library = library;
    this.pythonExe = pythonExe;
    this.codeRoot = path.join(profile.roots.workspace, ".codex/continuity");
    this.settingsFile = path.join(profile.roots.workspace, "state/profile/continuity.json");
    this.sources = sources ?? {
      "capture.py": path.join(ownerWorkspace, "AI人格连续系统/05_原型工具/precompact_blackbox/nightg_continuity_hook.py"),
      "bridges/review.py": path.join(plugin, "bridges/closed_interval_review_bridge.py"),
      "bridges/diary.py": path.join(plugin, "bridges/diary_writer_bridge.py"),
      "bridges/entries.py": path.join(plugin, "bridges/available_entries_bridge.py"),
      "runtime_profile/profile_layout.py": path.join(plugin, "runtime_profile/profile_layout.py"),
      "controlled_writer/controlled_writer.py": path.join(plugin, "controlled_writer/controlled_writer.py"),
      "local-continuity.py": wrapper,
    };
  }

  async init() {
    if (!await exists(this.pythonExe)) throw new Error("continuity Python dependency is missing");
    for (const [relative, source] of Object.entries(this.sources)) {
      const target = path.join(this.codeRoot, relative);
      if (!await exists(target)) {
        await mkdir(path.dirname(target), { recursive: true });
        await cp(source, target, { force: false, errorOnExist: true });
      }
    }
    const archiveDir = path.join(this.profile.roots.workspace, "state/conversation-intervals");
    await mkdir(archiveDir, { recursive: true });
    if (!await exists(this.settingsFile)) await atomicJson(this.settingsFile, {
      session_id: null, archive_dir: archiveDir,
      library_dir: this.profile.roots.library,
      event_log: path.join(this.profile.roots.logs, "continuity.jsonl"),
    });
    const command = `"${this.pythonExe}" "${path.join(this.codeRoot, "local-continuity.py")}" capture --settings "${this.settingsFile}"`;
    const hookFile = path.join(this.profile.roots.workspace, ".codex/hooks.json");
    if (!await exists(hookFile)) await atomicJson(hookFile, {
      description: "Save closed visible conversation intervals.",
      hooks: { PostCompact: [{ matcher: "auto", hooks: [{ type: "command", command, commandWindows: `& ${command}`, timeout: 60, statusMessage: "Saving the closed visible conversation interval" }] }] },
    });
    return this;
  }

  async bind(threadId) {
    const settings = JSON.parse(await readFile(this.settingsFile, "utf8"));
    await atomicJson(this.settingsFile, { ...settings, session_id: threadId });
    const boundary = path.join(this.profile.roots.library, "04_索引/日常段落边界.json");
    if (!await exists(boundary)) await atomicJson(boundary, {
      version: "0.1", boundaries: [{ boundary_id: "conversation-start", ended_at: new Date().toISOString() }],
    });
  }

  invoke(action, input = {}) {
    return new Promise((resolve, reject) => {
      const child = spawn(this.pythonExe, [path.join(this.codeRoot, "local-continuity.py"), action, "--settings", this.settingsFile], {
        cwd: this.profile.roots.workspace, windowsHide: true, env: { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" }, stdio: ["pipe", "pipe", "pipe"],
      });
      let output = "", errors = "";
      const timer = setTimeout(() => { child.kill(); reject(new Error("continuity command timed out")); }, 60000);
      child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
      child.stdout.on("data", chunk => { output += chunk; });
      child.stderr.on("data", chunk => { errors += chunk; });
      child.on("error", error => { clearTimeout(timer); reject(error); });
      child.on("close", async code => {
        clearTimeout(timer);
        try {
          const result = JSON.parse(output);
          if (code !== 0 || result.ok === false) throw new Error(`continuity operation failed: ${result.error_type ?? code}`);
          if (action === "save") await this.library.refresh();
          resolve(result);
        } catch (error) { reject(new Error(output ? error.message : `continuity operation failed: ${code}; ${errors.slice(0, 200)}`)); }
      });
      child.stdin.end(JSON.stringify(input));
    });
  }
}
