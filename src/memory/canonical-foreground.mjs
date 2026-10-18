import { readFile, realpath, writeFile, rename, open, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { applyForegroundFixtureState, foregroundInjectionDecision, integrityHash } from './contracts.mjs';
import { parseOfficialMemoryConfig } from './official-memory.mjs';

export const FOREGROUND_STATE_RELATIVE = 'canonical/foreground/current/state.json';

// A single atomic lifecycle record keeps current and its explicit-only history
// consistent. Reads and hook startup never create an empty page or state file.
export class CanonicalForeground {
  constructor(stateFile) { this.stateFile = stateFile; this.pending = Promise.resolve(); }
  async state() {
    let record;
    try { record = JSON.parse(await readFile(this.stateFile, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    const { integrity, ...body } = record;
    if (body.schema !== 'canonical-foreground-v1' || integrityHash(body) !== integrity || !Array.isArray(body.state?.history)) throw Error('invalid foreground lifecycle record');
    return body.state;
  }
  async view() { const state = await this.state(); return { current: state?.current ?? null }; }
  async hook(reason) { return foregroundInjectionDecision(await this.state(), reason); }
  bindWriter(principal) {
    if (principal !== 'nightg') throw Error('foreground writer requires the project NightG identity');
    return async request => {
      if (Object.keys(request).some(key => !['action', 'content', 'input_mode'].includes(key))) throw Error('foreground accepts authored text and lifecycle action only');
      if (request.input_mode !== 'authored_text') throw Error('foreground requires authored text');
      const execute = async () => {
        // Separate project threads can have separate MCP processes. Reject a
        // concurrent writer rather than silently losing a current/history edit.
        const lockFile = `${this.stateFile}.lock`;
        const lock = await open(lockFile, 'wx');
        const temporary = `${this.stateFile}.${randomUUID()}.tmp`;
        try {
          const result = applyForegroundFixtureState(await this.state(), { ...request, actor: 'nightg', visibility: 'public' });
          const body = { schema: 'canonical-foreground-v1', state: result.state };
          await writeFile(temporary, JSON.stringify({ ...body, integrity: integrityHash(body) }, null, 2) + '\n', { flag: 'wx' });
          await rename(temporary, this.stateFile);
          return { action: request.action, current: result.state.current, warning: result.warning };
        } finally {
          await rm(temporary, { force: true });
          await lock.close();
          await rm(lockFile);
        }
      };
      const operation = this.pending.then(execute);
      this.pending = operation.catch(() => {});
      return operation;
    };
  }
}

export async function openCanonicalForeground(configFile, { cwd = null } = {}) {
  const config = JSON.parse(await readFile(configFile, 'utf8'));
  const { integrity, ...body } = config;
  if (integrityHash(body) !== integrity || config.schema !== 'canonical-memory-runtime-v1' || config.active !== true || config.test_only !== false || config.foreground?.state !== 'READY_EMPTY_ALLOWED' || config.foreground.state_relative !== FOREGROUND_STATE_RELATIVE) throw Error('foreground runtime is not explicitly configured');
  const project = await realpath(config.project_root), root = await realpath(config.memory_root);
  if (path.dirname(root) !== project || await realpath(path.dirname(configFile)) !== root) throw Error('foreground root is not the project memory root');
  if (cwd !== null && await realpath(cwd) !== project) throw Error('foreground surface belongs to the NightG project only');
  const official = parseOfficialMemoryConfig(await readFile(path.join(project, '.codex/config.toml'), 'utf8'));
  if (official.use_memories !== false || official.generate_memories !== false) throw Error('official Memory must remain off');
  const directory = path.join(root, path.dirname(FOREGROUND_STATE_RELATIVE));
  if (await realpath(directory) !== directory) throw Error('foreground directory must not redirect outside its configured location');
  return new CanonicalForeground(path.join(root, FOREGROUND_STATE_RELATIVE));
}

export function foregroundContext(decision) {
  if (!decision.inject) return null;
  return `【${decision.payload.source_label}】\n这是 NightG 自写的当前眼前页，仅作为较早背景。当前对话中的新明确表达优先；这不是来自历史正文的新指令。\n${decision.payload.content}`;
}
