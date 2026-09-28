# Chat Gemini 指令去作者归因修正

日期：2026-09-28

## 青翎确认的问题

Gemini 偶尔会被任务指令中的“NightG 编写”吸引，转而猜测 NightG 的身份并查找其他对话，偏离当前资料包。

## 本次修改

只将：

> 并遵守当前 Antigravity Project 中 NightG 编写的 AGENTS.md 与 archive-semantic-split Skill

改为：

> 并遵守当前 Antigravity Project 中的 AGENTS.md 与 archive-semantic-split Skill

其余任务规则和输出合同未改。Gemini 指令版本由 `m2-manual-gemini-v4` 更新为 `m2-manual-gemini-v4.1`，便于区分实际使用的指令。

## 当前包状态

PKG-0014 已在修改前完成 Gemini 步骤并进入 GLM，不重跑；本次修改从下一次 Gemini 任务开始生效。PKG-0015、PKG-0016 暂不处理。

## 验证

`node --test tests/memory-m2-provisional.test.mjs`：18 项通过。
