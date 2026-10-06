#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerEntryTools } from "./entry_tools.mjs";
import { registerNavigationTools } from "./navigation_tools.mjs";
import { registerArchiveRecallTools } from "./archive_recall_tools.mjs";

const server = new McpServer({
  name: "v04-continuity-ordinary-navigation",
  version: "0.2.0",
  instructions:
    "这是当前可用入口、普通资料、当前对话较早可见历史与长期历史档案的窄导航。" +
    "当前对话较早可见历史与长期历史档案使用不同入口；先看候选路标，再按需只读一段。",
});

registerEntryTools(server);
registerNavigationTools(server);
registerArchiveRecallTools(server);

await server.connect(new StdioServerTransport());
