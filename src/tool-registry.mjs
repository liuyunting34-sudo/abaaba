export class ToolRegistry {
  constructor() {
    this.entries = new Map();
  }

  register({ definition, handler, branchAllowed = false, category = "local", provider = "builtin" }) {
    if (!definition?.name || definition.type !== "function") throw new Error("tool definition is invalid");
    if (typeof handler !== "function") throw new Error(`tool handler is missing: ${definition.name}`);
    if (this.entries.has(definition.name)) throw new Error(`tool is already registered: ${definition.name}`);
    this.entries.set(definition.name, {
      definition: structuredClone(definition),
      handler,
      branchAllowed: Boolean(branchAllowed),
      category,
      provider,
    });
    return this;
  }

  definitions({ branch = false } = {}) {
    return [...this.entries.values()]
      .filter((entry) => !branch || entry.branchAllowed)
      .map((entry) => structuredClone(entry.definition));
  }

  names({ branch = false } = {}) {
    return this.definitions({ branch }).map((entry) => entry.name);
  }

  has(name, { branch = false } = {}) {
    const entry = this.entries.get(String(name));
    return Boolean(entry && (!branch || entry.branchAllowed));
  }

  async execute(name, args, context = {}) {
    const entry = this.entries.get(String(name));
    if (!entry) throw new Error(`dynamic tool is not registered: ${name}`);
    if (context.branch && !entry.branchAllowed) {
      throw new Error(`tool is not available in a read-only test branch: ${name}`);
    }
    return entry.handler(args ?? {}, context);
  }

  status() {
    return [...this.entries.values()].map((entry) => ({
      name: entry.definition.name,
      category: entry.category,
      provider: entry.provider,
      branchAllowed: entry.branchAllowed,
      approval: "registered narrow tool",
    }));
  }
}
