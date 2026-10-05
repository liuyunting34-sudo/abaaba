import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

async function atomicJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, filePath);
}

export class SyntheticPebbleGame {
  constructor() {
    this.id = "synthetic-pebble-v1";
    this.name = "合成石子屋";
  }

  start() {
    return { step: 0, pebbles: 3, note: "三颗合成石子放在桌上。" };
  }

  save(state, input) {
    const note = String(input?.note ?? "").trim();
    if (!note) throw new Error("game note is required");
    return { ...state, step: Number(state.step ?? 0) + 1, note: note.slice(0, 500) };
  }

  end(state) {
    return { ...state, ended: true };
  }
}

export class GameHouse {
  constructor(rootDir, { providers = [new SyntheticPebbleGame()], now = () => new Date() } = {}) {
    this.rootDir = path.resolve(rootDir);
    this.now = now;
    this.providers = new Map(providers.map((provider) => [provider.id, provider]));
  }

  async init() {
    await mkdir(path.join(this.rootDir, "sessions"), { recursive: true });
    return this;
  }

  listModules() {
    return [...this.providers.values()].map((provider) => ({ id: provider.id, name: provider.name, sandboxOnly: true }));
  }

  #provider(id) {
    const provider = this.providers.get(String(id));
    if (!provider) throw new Error("game module is not registered");
    return provider;
  }

  #sessionPath(id) {
    if (!/^game_[0-9a-f-]+$/i.test(String(id))) throw new Error("game session id is invalid");
    return path.join(this.rootDir, "sessions", `${id}.json`);
  }

  async start(moduleId) {
    const provider = this.#provider(moduleId);
    const id = `game_${randomUUID()}`;
    const session = {
      id,
      moduleId: provider.id,
      status: "active",
      state: await provider.start(),
      createdAt: this.now().toISOString(),
      updatedAt: this.now().toISOString(),
      sandboxOnly: true,
    };
    await atomicJson(this.#sessionPath(id), session);
    return structuredClone(session);
  }

  async read(id) {
    try {
      return JSON.parse(await readFile(this.#sessionPath(id), "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") throw new Error("game session does not exist");
      throw error;
    }
  }

  async save(id, input) {
    const session = await this.read(id);
    if (session.status !== "active") throw new Error("game session is not active");
    const provider = this.#provider(session.moduleId);
    const next = {
      ...session,
      state: await provider.save(structuredClone(session.state), input),
      updatedAt: this.now().toISOString(),
    };
    await atomicJson(this.#sessionPath(id), next);
    return structuredClone(next);
  }

  async end(id) {
    const session = await this.read(id);
    if (session.status === "ended") return structuredClone(session);
    const provider = this.#provider(session.moduleId);
    const next = {
      ...session,
      status: "ended",
      state: await provider.end(structuredClone(session.state)),
      updatedAt: this.now().toISOString(),
      endedAt: this.now().toISOString(),
    };
    await atomicJson(this.#sessionPath(id), next);
    return structuredClone(next);
  }

  status() {
    return {
      sandboxOnly: true,
      modules: this.listModules(),
      stateRoot: "game-house/sessions",
      writesMemory: false,
      writesForeground: false,
    };
  }
}
