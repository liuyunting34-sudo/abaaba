# 栖迟：M7 pre-run M5 17 项私有复审包与 packet v2 全量 dry-run 交接（2026-10-03）

> 状态：**NO-MODEL WORK COMPLETE / CODEPOINT PROFILES ARE SIZE EVIDENCE ONLY / SEMANTIC REVIEW PENDING / FULL MODEL RUN NOT STARTED**

## 1. 最简单的结论

Sol 指定的两项 no-model 工作已经完成：

1. 已从冻结 canary state 机械导出全部 17 个 Gemini primary ALLOW 的最小私有复审包；
2. 已实现可逆 `m5-real-classifier-input-v2`，并完成 full 23,767 units 的 A/B/C 三档装包 dry-run。

三档实际 primary packet count：

- A：208；
- B：125；
- C：86。

在最初仅按 codepoints 比较时，C 是唯一低于 120 包的档位。青翎随后补充了 Gemini / Grok 的真实压缩阈值，Sol 已在 `Sol_M7_pre_run_M5_packet_v2容量事实修正与双模型token_gate裁决_20261003.md` 中撤回按 Profile C 直接选择 full-run 容量的规则。

因此 A/B/C 现在只作为 v2 serialized-size / packet-count evidence，不作为模型上下文安全结论。当前仍需 Sol 审 17 项语义口径和 v2 源码；token estimator 与 limited real capacity probe 均未启动。

## 2. 17 项私有复审包

私有文件：

```text
Sol_M5_CANARY_17_PRIMARY_ALLOW_复审包.json
```

repo-safe 身份：

- bytes：74,563；
- SHA-256：`700edf2e94171027def2b5318a95dbf1d248b69f60cb2a3ccdbad7e72c3bf436`；
- targets：17；
- Grok confirm：8；
- Grok reject：9；
- model calls：0。

每项只含 Sol 要求的 bounded unit、可选范围、Gemini 选择、Grok 结论、packet 与冻结执行身份。其余 127 个 modeled EXCLUDE 和整包 Archive 均未导出。

正文未提交仓库。repo-safe 清单：

- `docs/memory/M7_pre_run_M5_17_ALLOW_private_review_manifest_20261003.json`

## 3. packet v2 实现

新增 `m5-real-classifier-input-v2`：

- `message_table`：同一 packet 内每个 message 正文只存一次；
- `range_table`：range 只保存 `range_id / message_id / field`；
- `units`：只引用 center、neighbors 与 selectable ranges；
- `packet_id` 直接进入输入 JSON。

新增 expansion validator：

```text
expand(v2 packet) == 原 v1 model-unit semantic view
```

每一个 dry-run packet 都实际执行等价检查，不等即失败。现有 v1 canary evidence 保持原样，没有追溯改写。

## 4. full dry-run 结果

共同事实：

- total units：23,767；
- modeled units：15,792；
- mechanical excludes：7,975；
- single-unit hard-ceiling excludes：0；
- max modeled units：200；
- equivalence validation：全部 PASS；
- model calls：0；
- v2 相对相同 packet grouping 下的 v1 semantic view，serialized codepoints 减少约 39%。

### Profile A

- soft / hard：120k / 160k；
- packets：208；
- packet codepoints p50 / p95 / max：119,224 / 119,915 / 120,000；
- units p50 / p95 / max：77 / 95 / 98；
- 结果：超过 120，不选。

### Profile B

- soft / hard：200k / 260k；
- packets：125；
- packet codepoints p50 / p95 / max：199,323 / 199,951 / 199,990；
- units p50 / p95 / max：128 / 156 / 160；
- 结果：仍超过 120，不选。

### Profile C

- soft / hard：300k / 400k；
- packets：86；
- Chat / Codex：24 / 62；
- packet codepoints min / p50 / p95 / max：212,945 / 297,492 / 299,837 / 299,981；
- units min / p50 / p95 / max：132 / 194 / 200 / 200；
- p95 / hard ceiling：约 0.75；
- 结果：在 codepoint 维度满足旧 packet-count 条件，但不能据此证明 token 安全，也不再作为 full-run 选择。

完整 repo-safe 统计：

- `docs/memory/M7_pre_run_M5_packet_v2_full_dry_run_20261003.json`

## 5. 实现与验证

实现：

- `src/memory/m5-real.mjs`
- `scripts/m5-real-pre-full-evidence.mjs`
- `tests/memory-m5-real.test.mjs`
- `package.json`

新增测试覆盖：

- 相同 message 正文只出现一次；
- v2 展开与 v1 semantic view 完全相等；
- 正文篡改导致等价检查失败；
- codepoint ceiling 与 200-unit ceiling 同时生效。

## 6. 当前边界

- `M5_REAL_CANARY_MECHANICAL=PASS`；
- `M5_REAL_CANARY_SEMANTIC=PENDING_SOL_ALLOW_REVIEW`；
- `M7_PRE_RUN_M5_READY=false`；
- full model run 未启动；
- controlled delivery 未启动；
- M7 natural conversation、cutover、branch point、production import 均未启动。

下一步只需把私有复审包作为附件交给 Sol，并由 Sol 复核 v2 源码。之后如获放行，再按最新裁决实现版本化 token estimator，分别使用 Gemini 与 Grok 的独立 token gate，并只运行 70k / 95k / 120k limited real capacity probe。不得按 Profile C 直接启动 full run。
