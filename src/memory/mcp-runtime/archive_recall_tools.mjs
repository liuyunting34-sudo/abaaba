import { pathToFileURL } from "node:url";
import { z } from "zod";

const READ_ONLY = Object.freeze({
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
});

let adapterPromise = null;
function adapter() {
  if (!process.env.M7_ARCHIVE_ADAPTER_MODULE || !process.env.V04_PROFILE_DIR) throw new Error("configuration");
  adapterPromise ??= import(pathToFileURL(process.env.M7_ARCHIVE_ADAPTER_MODULE).href)
    .then(({ openM7ArchiveLiveRecall }) => openM7ArchiveLiveRecall({
      profileDir: process.env.V04_PROFILE_DIR,
      memoryRoot: process.env.M7_MEMORY_ROOT || null,
    }));
  return adapterPromise;
}

function failure(message) {
  return {
    isError: true,
    content: [{ type: "text", text: `这次长期历史查询没有完成。错误代码：${message === "configuration" ? "ConfigurationError" : "ArchiveRecallError"}` }],
    structuredContent: { ok: false, error_code: message === "configuration" ? "ConfigurationError" : "ArchiveRecallError" },
  };
}

export function registerArchiveRecallTools(server) {
  server.registerTool(
    "search_archive_history",
    {
      description:
        "当需要核对 Chat 时期、其它 Codex 对话框或已进入长期档案的历史时，按短线索和可选来源/日期查找少量候选。" +
        "每页最多三条，只返回路标，不返回正文；如明确选择换一组，保持查询条件不变并把上次 next_cursor 作为 cursor。" +
        "空结果不表示事情从未发生。",
      inputSchema: {
        request_ref: z.string().trim().min(1).max(120),
        query: z.string().trim().max(120).optional(),
        source_era: z.enum(["chat", "codex", "web"]).optional(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        cursor: z.string().trim().min(1).optional(),
      },
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        const result = await (await adapter()).search(input);
        const safe = { ok: true, ...result };
        return { content: [{ type: "text", text: JSON.stringify(safe) }], structuredContent: safe };
      } catch (error) { return failure(error.message); }
    },
  );

  server.registerTool(
    "read_archive_history_segment",
    {
      description:
        "只读展开 search_archive_history 返回并明确选中的一个长期历史区段。" +
        "首次只读一段；如确有需要，可凭上次返回的 range_token 向前或向后扩大一步。",
      inputSchema: {
        request_ref: z.string().trim().min(1).max(120),
        locator_id: z.string().trim().min(1).max(160).optional(),
        range_token: z.string().trim().min(1).optional(),
        expansion: z.enum(["expand_previous", "expand_next"]).optional(),
      },
      annotations: READ_ONLY,
    },
    async (input) => {
      try {
        const result = await (await adapter()).read(input);
        const safe = { ok: true, ...result };
        return { content: [{ type: "text", text: JSON.stringify(safe) }], structuredContent: safe };
      } catch (error) { return failure(error.message); }
    },
  );
}
