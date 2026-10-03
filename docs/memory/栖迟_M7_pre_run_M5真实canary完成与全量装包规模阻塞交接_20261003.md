# 栖迟：M7 pre-run M5 真实 canary 完成与全量装包规模阻塞交接（2026-10-03）

> 状态：**200-unit CANARY COMPLETE / FULL RUN NOT STARTED / PACKING REVIEW REQUIRED / M7 NOT STARTED**

## 1. 最简单的结论

200-unit 真实 canary 已经完整跑完，机械合同与保守双审链可以工作。

但按施工单当前约 30k codepoints 的 soft target，200 个 sample 已经产生 13 个 Gemini 包。直接线性外推到 23,767 个 full units，约为 1,545 个 Gemini primary 包。这个数字只是规模估算，并非已经生成了 1,545 个包；但它足以说明当前人工订阅入口不具备可执行性。

因此本轮已在 full run 前停止。需要先由青翎与 Sol 决定是否调整 packet 表达或 packet 容量；不得直接开始全量。

## 2. 已实现内容

本轮新增：

- 真实 Archive review-unit 的 test-only adapter；
- 每源 100 units、共 200 units 的确定性分层抽样；
- 不拆 unit 的 batch packing；
- Gemini primary 严格输出校验；
- 只把 primary ALLOW 交给 Grok；
- final ALLOW 只取 Gemini ALLOW 与 Grok CONFIRM 的交集；
- test-only hybrid timing adapter；
- 本机人工处理面板与可恢复 state；
- Antigravity 项目用 AGENTS / Skill 快照；
- harmless output normalization：EXCLUDE 上的空 `context_range_ids`、空 `primary_range_id`，以及 Grok 的 `private` 简写均只向保守 gate 归一，不扩大 ALLOW。

源码与测试入口：

- `src/memory/m5-real.mjs`
- `src/memory/m5-incidental.mjs`
- `scripts/m5-real-canary-panel.mjs`
- `public/m5-real-canary-panel.html`
- `tests/memory-m5-real.test.mjs`
- `docs/memory/m5-rules/`

## 3. canary 事实

数据覆盖：

- deterministic sample：200 units；
- Chat：100；
- Codex：100；
- 机械排除：56；
- 实际进入 Gemini：144；
- packet：13/13 complete；
- missing / duplicate / unknown：0。

决策结果：

- Gemini `ALLOW_CANDIDATE`：17；
- Gemini `EXCLUDE`：127；
- Grok `CONFIRM_ALLOW`：8；
- Grok `REJECT_ALLOW`：9；
- 最终 `ALLOW_CANDIDATE`：8；
- 最终 `EXCLUDE`：192（含 56 条机械排除）。

模型身份：

- primary：`Gemini 3.8 Flash High via Antigravity`；
- second：`Grok 4.7 high`。

完整 repo-safe 计数见：

- `docs/memory/M7_pre_run_M5_real_canary_result_manifest_20261003.json`

私有 Archive 正文、sample unit 明细与模型 raw answer 均未进入仓库。

## 4. 运行中出现的局部问题

运行中出现的保存失败均来自模型给出了语义等价但格式略有差异的保守答案：

- Gemini 在 EXCLUDE 上附带空数组或 `null`；
- Grok 把正式 gate `private_or_not_surfaceable` 简写成 `private`。

面板只对这些已观察到、不会扩大权限或 ALLOW 的形式做窄归一。没有改写内容判断，也没有把 EXCLUDE 翻为 ALLOW。

另修复了面板刷新导致其他输入框草稿消失的问题，并为 Antigravity Skill 补了可发现的 YAML frontmatter 与批次身份文件。既有完成结果保留原执行身份，没有重跑。

## 5. 已确认的规模问题

当前 13 个 packet 共 340,852 serialized codepoints，平均 26,219，最大 29,943。它符合施工单 30k soft target / 45k hard ceiling，但每包平均只承载约 11 个 modeled units。

按当前 canary 比率直接线性外推：

```text
23,767 full units / 200 sample units × 13 packets ≈ 1,545 primary packets
```

这不是模型上下文不足的证据。当前 packet 会在相邻 review units 之间重复携带 center / neighbor 文本，而 30k soft target 又很低；两者共同造成包数过多。

## 6. 栖迟的建议（尚未决定、尚未实现）

建议 Sol 比较以下两项，可以单独采用，也可以组合：

1. **去掉同一 packet 内重复正文**：把消息正文放入 packet-local message table，各 unit 只引用 message ID 与 range ID。语义输入不丢，机械 unit 身份与输出合同不变。
2. **提高 test-only packet 容量**：青翎此前在同一类人工流程中已经成功处理过明显更大的输入；可以针对当前分类任务重新设定可执行的 soft/hard ceiling，再做一次小规模装包与输出稳定性验证。

这两项都会改变施工单当前 packet 数据合同或流程参数，所以栖迟没有直接修改。

## 7. 验证

执行：

```text
npm test
```

结果：

- 218 passed；
- 0 failed。

## 8. 当前边界

- `M7_PRE_RUN_M5_READY=false`；
- full 23,767-unit run 未启动；
- active real test review set 未建立；
- controlled delivery canary 未运行；
- M7 natural conversation 未启动；
- production import / cutover / branch point 均未启动。

下一步只需要 Sol 对 packet 去重与容量调整作窄裁决。canary 的 raw 私有材料无需提交仓库；如需检查具体异常，可由栖迟从本机 state 机械导出最小审查材料。
