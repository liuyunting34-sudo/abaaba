import { ToolRegistry } from "./tool-registry.mjs";

function tool(name, description, inputSchema) {
  return { type: "function", name, description, inputSchema };
}

export function createDefaultToolRegistry({
  attachmentStore,
  libraryStore = null,
  handoffBox = null,
  multimodalProvider = null,
  memoryProvider = null,
  recallProvider = null,
  gameHouse = null,
} = {}) {
  const registry = new ToolRegistry();
  registry.register({
    definition: tool(
      "stage2_fixed_marker",
      "Return a fixed Stage 2 marker. This synthetic tool has no file, network, or external side effects.",
      { type: "object", properties: {}, additionalProperties: false },
    ),
    branchAllowed: true,
    category: "compatibility",
    provider: "synthetic",
    handler: async () => "STAGE2_DYNAMIC_TOOL_RESULT",
  });
  registry.register({
    definition: tool(
      "read_local_attachment",
      "Read a text-based ordinary chat attachment by its stable attachment id.",
      {
        type: "object",
        properties: {
          attachment_id: { type: "string" },
          offset: { type: "integer", minimum: 0 },
          max_chars: { type: "integer", minimum: 1, maximum: 40000 },
        },
        required: ["attachment_id"],
        additionalProperties: false,
      },
    ),
    branchAllowed: true,
    category: "ordinary_attachment",
    handler: (args) => attachmentStore.readTextChunk(args.attachment_id, {
      offset: args.offset,
      maxChars: args.max_chars,
    }),
  });

  if (libraryStore) {
    registry.register({
      definition: tool(
        "list_public_diary_dates",
        "List public-diary dates in one YYYY-MM month from the isolated fixture profile.",
        {
          type: "object",
          properties: { month: { type: "string", pattern: "^\\d{4}-\\d{2}$" } },
          required: ["month"],
          additionalProperties: false,
        },
      ),
      category: "w6_library",
      provider: "stage6_fixture",
      handler: async (args) => ({ month: args.month, dates: libraryStore.listPublicDiaryDates(args.month) }),
    });
    registry.register({
      definition: tool(
        "read_public_diary",
        "Read one public diary from the isolated fixture profile.",
        {
          type: "object",
          properties: { date: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } },
          required: ["date"],
          additionalProperties: false,
        },
      ),
      category: "w6_library",
      provider: "stage6_fixture",
      handler: async (args) => {
        const value = await libraryStore.readPublicDiary(args.date);
        if (!value) throw new Error("public diary does not exist");
        return value;
      },
    });
    registry.register({
      definition: tool(
        "search_legacy_visible_history",
        "Search the isolated synthetic visible-history fixture and return bounded candidates.",
        {
          type: "object",
          properties: {
            query: { type: "string", minLength: 2 },
            limit: { type: "integer", minimum: 1, maximum: 20 },
          },
          required: ["query"],
          additionalProperties: false,
        },
      ),
      category: "w6_library",
      provider: "stage6_fixture",
      handler: async (args) => ({ query: args.query, candidates: libraryStore.searchLegacy(args.query, { limit: args.limit }) }),
    });
    registry.register({
      definition: tool(
        "read_legacy_visible_history_chunk",
        "Read one selected synthetic visible-history candidate by stable id.",
        {
          type: "object",
          properties: { id: { type: "string", minLength: 1 } },
          required: ["id"],
          additionalProperties: false,
        },
      ),
      category: "w6_library",
      provider: "stage6_fixture",
      handler: async (args) => {
        const value = libraryStore.readLegacyChunk(args.id);
        if (!value) throw new Error("visible-history candidate does not exist");
        return value;
      },
    });
    registry.register({
      definition: tool(
        "save_daily_writing",
        "Save explicitly chosen diary text or a daily-period marker in the isolated fixture overlay.",
        {
          type: "object",
          properties: {
            target_day: { type: "string", enum: ["today", "yesterday"] },
            public_text: { type: "string", minLength: 1, maxLength: 40000 },
            private_text: { type: "string", minLength: 1, maxLength: 40000 },
            finish_daily_period: { type: "boolean" },
            idempotency_key: { type: "string", minLength: 8, maxLength: 128 },
          },
          required: ["target_day", "finish_daily_period", "idempotency_key"],
          additionalProperties: false,
        },
      ),
      category: "w6_library",
      provider: "stage6_fixture_overlay",
      handler: (args) => libraryStore.saveDailyWriting(args),
    });
  }

  if (handoffBox) {
    registry.register({
      definition: tool(
        "list_handoff_box_items",
        "List W7 sandbox handoff-box items. This is separate from ordinary chat attachments.",
        { type: "object", properties: {}, additionalProperties: false },
      ),
      category: "w7_handoff_box",
      provider: "sandbox",
      handler: async () => ({ items: handoffBox.list() }),
    });
    registry.register({
      definition: tool(
        "read_handoff_box_item",
        "Read a text item from the W7 sandbox handoff box.",
        {
          type: "object",
          properties: {
            item_id: { type: "string" },
            offset: { type: "integer", minimum: 0 },
            max_chars: { type: "integer", minimum: 1, maximum: 40000 },
          },
          required: ["item_id"],
          additionalProperties: false,
        },
      ),
      category: "w7_handoff_box",
      provider: "sandbox",
      handler: (args) => handoffBox.readText(args.item_id, { offset: args.offset, maxChars: args.max_chars }),
    });
    registry.register({
      definition: tool(
        "put_handoff_box_content",
        "Place explicitly generated NightG content into the W7 sandbox handoff box for Qingling.",
        {
          type: "object",
          properties: {
            name: { type: "string", minLength: 1, maxLength: 200 },
            mime_type: { type: "string", minLength: 1, maxLength: 120 },
            content: { type: "string", maxLength: 2000000 },
          },
          required: ["name", "mime_type", "content"],
          additionalProperties: false,
        },
      ),
      category: "w7_handoff_box",
      provider: "sandbox",
      handler: (args) => handoffBox.put({ actor: "nightg", name: args.name, mimeType: args.mime_type, generatedContent: args.content }),
    });
  }

  if (handoffBox && multimodalProvider) {
    registry.register({
      definition: tool(
        "analyze_handoff_box_item",
        "Analyze one W7 sandbox handoff-box item through the configured multimodal provider interface.",
        {
          type: "object",
          properties: { item_id: { type: "string" } },
          required: ["item_id"],
          additionalProperties: false,
        },
      ),
      category: "w7_handoff_box",
      provider: "deterministic_fake_multimodal",
      handler: async (args) => {
        const { entry, bytes } = await handoffBox.bytes(args.item_id);
        return multimodalProvider.analyze(entry, bytes);
      },
    });
  }

  if (memoryProvider) {
    registry.register({
      definition: tool(
        "write_sandbox_foreground_page",
        "Replace or clear the W7 sandbox foreground current with text already authored by NightG.",
        {
          type: "object",
          properties: { content: { type: "string", maxLength: 40000 } },
          required: ["content"],
          additionalProperties: false,
        },
      ),
      category: "w7_memory_provider",
      provider: "deterministic_sandbox",
      handler: (args) => memoryProvider.writeForeground({ actor: "nightg", content: args.content, inputMode: "authored_text" }),
    });
  }

  if (recallProvider) {
    registry.register({
      definition: tool(
        "recall_sandbox_memory",
        "Explicitly exercise the W8 deterministic R0/R1/R2/R3 recall boundary. It never reads real NightG or M7 data.",
        {
          type: "object",
          properties: {
            route: { type: "string", enum: ["R0", "R1", "R2", "R3"] },
            query: { type: "string", maxLength: 500 },
            candidate_id: { type: "string", maxLength: 200 },
          },
          required: ["route"],
          additionalProperties: false,
        },
      ),
      category: "w8_memory_recall",
      provider: "w8_synthetic_fixture",
      handler: (args) => recallProvider.recall({
        route: args.route,
        query: args.query,
        candidateId: args.candidate_id,
      }),
    });
  }

  if (gameHouse) {
    registry.register({
      definition: tool(
        "start_sandbox_game",
        "Start one registered W7 synthetic game module in its isolated game sandbox.",
        {
          type: "object",
          properties: { module_id: { type: "string" } },
          required: ["module_id"],
          additionalProperties: false,
        },
      ),
      category: "w7_game_house",
      provider: "sandbox_module",
      handler: (args) => gameHouse.start(args.module_id),
    });
    registry.register({
      definition: tool(
        "save_sandbox_game",
        "Save one move in an active W7 synthetic game session.",
        {
          type: "object",
          properties: { session_id: { type: "string" }, note: { type: "string", minLength: 1, maxLength: 500 } },
          required: ["session_id", "note"],
          additionalProperties: false,
        },
      ),
      category: "w7_game_house",
      provider: "sandbox_module",
      handler: (args) => gameHouse.save(args.session_id, { note: args.note }),
    });
    registry.register({
      definition: tool(
        "end_sandbox_game",
        "End one active W7 synthetic game session.",
        {
          type: "object",
          properties: { session_id: { type: "string" } },
          required: ["session_id"],
          additionalProperties: false,
        },
      ),
      category: "w7_game_house",
      provider: "sandbox_module",
      handler: (args) => gameHouse.end(args.session_id),
    });
  }

  return registry;
}
