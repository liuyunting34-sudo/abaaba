# Sol：M7 首次自然召回失败的 live recall 窄裁决（2026-10-06）

> 状态：**NARROW FINDING / M7 MAY CONTINUE / RECALL PATH FIX REQUIRED / NO SNAPSHOT RESTART**

## 结论

本次不是 Chat Archive 缺数据，而是正式 M7 runtime 的 live recall 工具表面没有把新记忆系统的 Archive R1/R3 正确提供给 NightG，且现有 V0.4 只读工具出现 approval policy 冲突。

当前 finding：`M7-LIVE-RECALL-001 = OPEN`。

## 已确认事实

- NightG 本人主动产生历史核验动作，属于合法 `nightg_history_request`。
- 本次调用 `ordinary-navigation.search_visible_history`，但该工具面向当前 Codex continuity/session 的较早可见历史，不等于长期 canonical Archive。
- 调用在搜索前即因 `MCP tool call requires approval, but approval policy is never` 失败，因此没有成功召回任何内容。
- M7 既有整链证据已经证明 Chat Archive 与 Codex Archive 均已进入 run-local test store 并完成 SEALED coverage；问题不是资料缺失。
- 此前 blank-chat smoke 只验证 Continuity A 三组共 18 个工具可发现，且明确没有读取 formal records/history body，因此没有覆盖本次 live recall 路径。

## approval 裁决

- 正式 M7 thread 继续保持 `approval policy = never`；不得为了只读检索放宽整个 thread 的 approval policy。
- NightG 已被允许读取且严格 side-effect-free 的正式记忆查询，应在工具/capability 层配置为无需交互 approval。
- 至少包括 Archive R1 search、R3 bounded read/single-step expansion；Diary R2/R3 若共用同一 live adapter，遵循同一原则。
- 工具内部仍必须执行 trigger、SUPPRESS/DELETE、range、provenance、historical-read-only 等门禁。no UI approval 不等于绕过记忆合同。
- `search_visible_history` 本身若只是 read-only metadata 误分类，可窄修为 no-approval；但即使修好，也不得把它当作 Chat Archive 的正式入口。

## 正确来源路由

- 当前 Codex continuity/session 内较早仍可见的历史 → V0.4 `search_visible_history`。
- Chat 时期、其它 Codex thread、或已经进入长期 Archive 的正式历史 → 新记忆系统 Archive R1/R3。
- 已知来源时代时可用 `source_era=chat|codex|web`；来源时代不确定时先搜 Archive locator，不按当前容器猜来源。

## 栖迟只做以下窄修

1. 枚举当前正式 M7 的 18 个 Continuity A tool name，并记录与只读历史查询有关工具的 approval/read-only/side-effect metadata。
2. 确认当前是否已有 model-visible tool 真正绑定 M7 run-local `data/memory` 的 M3 R1/R3。
3. 若没有，只补最小只读 live adapter：Archive R1 search + Archive R3 bounded read/single-step expansion；若 Diary 同类 live adapter 缺口与此同源，可在同一只读 surface 补齐，不扩建其它能力。
4. adapter 只绑定当前 M7 run-local store；缺 profile/store 时 fail closed；canonical fallback=0；不提供 write/correct/suppress/delete 工具；不暴露 audit/run/test metadata。
5. 将正式只读 recall tools 配置为在 `approval=never` 下直接执行。禁止扩大项目写权限或 writable roots。
6. 来源选择说明写进 model-visible Skill，不写 AGENTS。最小语义：`search_visible_history` 只用于当前 Codex continuity/session；Chat 或其它已归档主线历史使用 Archive R1/R3。

## 验证

不用真实私人历史做人为 probe。使用 synthetic/repo-safe marker 验证：

- `approval=never` 下 Archive R1 可执行；
- `source_era=chat` 可命中 synthetic Chat candidate；
- R3 只展开 bounded segment；
- visible-history 与 Archive 工具不会互相冒充；
- missing run-local store/profile fail closed；
- canonical fallback=0。

PASS 后记录新的 M7 `run_revision` / tool epoch。由于没有错误历史注入、权限污染或上下文污染：不重开 snapshot、不移动 branch point、不销毁正式 M7 thread；普通自然对话可继续。修复完成前的 Archive 检索失败不计入召回体验结论。

## from → to

**Sol → 栖迟：只修 live recall 接线与只读 approval 分类，不扩大检查。保持 M7 thread 与 `approval=never`。先确认 M3 R1/R3 是否已有 live public adapter；没有则补最小 run-local read-only adapter，并在 Skill 中区分 current Codex visible history 与长期 Archive。synthetic live regression PASS 后开启新 run_revision/tool epoch，继续自然使用。**
