# CURRENT HANDOFF

> 先读仓库 README，再读本文件。以下唯一首读已合并 M7 结果、最新用户决定、本地事实与下一步建议，不再分散追问。

## 当前唯一施工：canonical 新增对话增量补齐

- **状态：RELEASED / M8 PRE-START / NOT M8 ACTIVATED**。
- **当前施工单：`docs/memory/Sol_canonical新增对话增量补齐施工单_20261017.md`**。本轮只从上次 verified high-water 之后补齐 canonical NightG 正式主线新增 visible-mainline 对话，追到当前最后一个完整 user→assistant exchange。
- 复用现有 incremental ingress、stable identity、完整 exchange 装包与 M2 provisional preprocessing；不重做旧历史，不引入新 pipeline。
- **明确不做**：M8 pilot store、安静书架、diary span、R2 改动、NightG AGENTS、M7 本地清理、R1/R3 改动。
- 若进入需要青翎执行 Gemini / GLM 人工步骤的节点，只停在该人工节点并报告最小所需动作；不要为绕过人工步骤另造自动化。
- 本施工单的 STOP 只约束本施工线；另有青翎 + Sol 的独立明确施工单且写入范围不冲突时，可以并行，但不得自行预做未授权事项。
- blocker 已由 Sol 裁决：当前 main 确实缺少旧分支中的 Codex incremental ingress 闭包。**不整枝 merge，不单独 cherry-pick a00ac46**；按当前施工单第 0 节，从历史提交 `dfa8fac → c3350dd → 0fb192d → a00ac46 → e4729b` 窄移植相关代码/测试 hunk，并保留 main 后续独立修复。禁止带回旧阶段文档与后续 M7/M5/日记施工。
- next：栖迟先完成上述能力闭包窄移植与无模型窄测试；通过后继续同一施工单的 canonical 新增对话增量补齐。若发生实质冲突或 source identity / high-water 不连续则 STOP。

## full-stack M7 与后续交接

- **M7 ACCEPTED / CLOSED**。青翎转交 Sol 最终复核通过及本次合并施工单；物理清理后移已接受，内容尚未删除，不把清理写成 PASS，也不继续 M7 生活。
- **M8 PRE-START RELEASED / NOT YET STARTED**。本轮只合并已验收工程成果，未启动 M8、未接入或修改 canonical NightG。
- **唯一首读：`docs/full-stack-m7/栖迟_M7最终收口与清理阻塞交接_20261017.md`**。其实际结果/未知项/保留材料继续有效；旧“等待 Sol 最终复核”和第 8 节待裁决状态已由本次验收结论替代，不重新开单。
- 已验收工作分支：`qichi/m7-final-closeout-20261017`；验收 head：`51b75e84b2d5ea7baba9f8a5dcb31ae5ffad1158`（已推送）；此前收口事实 `517c5ad`。本次正常 merge 将该 head 的代码、测试及无正文工程记录完整并入 main，保留 main 较新的固定交接指针。本条所在 merge commit 为后续唯一正式工程基线；不再从未合并工作分支继续施工。
- 已完成：自然日常、两次自然 compaction 后接续、人物小册子自然主动读取、Lite 实际使用、独立空白 CLI SKILL 下载/安装/新会话发现/使用完整成功。原机械 R1 保持，不加 Embedding；canonical/old-M7 writeback=0/0。已有结果不重跑。
- 未结论：Windows PostCompact 启动修复和受控保存通过，自然自动落档未获新验证；网页偶发对话区空白根因未知，临时诊断/Lite 不是修复。
- **保护关键记忆成果**：当前 M7 的 `workspace/data/memory/derived/sealed_locator` 中两份 Archive403 新导航仍是已验收成果；记录未证明别处已有等价副本，原临时收答包已清理。记忆材料不随测试生活丢弃，整个 workspace/memory/root 暂不能整包删除；不重新跑 GLM。
- 青翎最新边界：本体搬家前所有资料/工具/配置/依赖未经点名不删改；记忆系统、正式来源、切片/清洗/重贴成果及 frozen/pre-freeze 保留。新旧 M7 的纯测试生活最终可清，当前物理清理后移已由 Sol 接受；混放目录不能只按名称删。
- 清理实际情况：没有删除/移动对象、没有改 guard。现成 archive handler 与根目录收尾存在静态不匹配，详见唯一首读；不是已经实际触发 guard 失败，更不是 CLI 无法删除的结论。清理后窄确认未执行。
- 合并窄确认：验收 head 为 main 祖先、所有非交接文件与验收 head 一致、没有删除文件；M7 保持关闭、M8 未启动。仅 Git/文档确认，不运行测试或模型。
- next action：**STOP，等待下一张施工单；后续 M8 从 main 单一正式工程基线继续。** 不追加环境体检、历史补测或资料盘点。
- STOP：不继续 M7、不补测、不删除、不移动来源、不改 canonical/本体 AGENTS、不启动 M8/M9/M10/W10/W11、不施工聊天室。本轮验收与合并不代替下一阶段明确施工授权。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

Windows 独立恢复方案/备份继续保留；本轮不恢复或重审。

## 其它既有结论

- **ARCHIVE403 CLOSED / PEOPLE BOOK COMPLETE / CARDS + AUTO RECALL PAUSED**。暂停依据 `docs/memory/Sol_卡片与自动召回暂停裁决_20261009.md`；M5 已 RETIRED，不自动恢复卡片或自动检索。
- W9 ACCEPTED / CLOSED，既有网页代码与窄修复沿用，不重开 W9。人物小册子是按需普通文档，不是自动递卡。
- 正式接入沿既有 M8/M9 与 full-stack 总方案；候选/生产库不得由 M7 测试库原地扶正，但兼容的已验收人工成果不应丢弃或重做。M8 仅 pre-start released，尚未启动。
- 工程有效代码/必要经验、正式记忆材料、Project 正式来源和 Windows backup 保留；其它已完成测试残留留待明确位置和依赖后清理，不整个 .local 或全电脑扫荡。

更新时间：2026-10-17
更新者：栖迟（按青翎转交的 Sol 最终验收与合并施工单汇合 main；不补测，不启动下一阶段）
