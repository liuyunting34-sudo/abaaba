# Sol：M7 pre-run M5 17项语义复审、packet-v2源码验收与canary回归裁决（2026-10-03）

> 状态：**PACKET V2 ACCEPTED / 17-ALLOW SEMANTIC REVIEW COMPLETE / PRIMARY+SECOND PROMPT RECALIBRATION REQUIRED / SAME-200 REGRESSION RELEASED / CAPACITY PROBE NOT YET RELEASED / FULL RUN LOCKED**

## 1. 验收输入

- implementation commit：`d905ef7`
- `docs/memory/栖迟_M7_pre_run_M5_17项私有复审包与packet_v2全量dry_run交接_20261003.md`
- `docs/memory/M7_pre_run_M5_packet_v2_full_dry_run_20261003.json`
- private bundle：`Sol_M5_CANARY_17_PRIMARY_ALLOW_复审包.json`
- private bundle bytes：74563
- private bundle SHA-256：`700edf2e94171027def2b5318a95dbf1d248b69f60cb2a3ccdbad7e72c3bf436`

Sol 本地收到的附件 bytes/hash 与 repo-safe manifest 完全一致。

## 2. packet-v2 源码验收：ACCEPTED

`m5-real-classifier-input-v2` 接受。

接受理由：

- message body 在 packet-local `message_table` 中去重；
- range 仅保留 `range_id/message_id/field`；
- unit 只引用 center/neighbors/selectable ranges；
- `expandM5RealV2Input()` 可逆展开；
- `validateM5RealV2Equivalence()` 逐项与现有 v1 `modelM5RealUnit()` semantic view 比较；
- message/range identity collision fail closed；
- unit/range/message unknown/duplicate fail closed；
- packet 仍按完整 unit 边界打包；
- max modeled units 与 size ceiling 同时存在；
- v1 canary evidence 未追溯改写；
- dry-run 中每个 v2 packet 都执行 equivalence validation。

A/B/C 结果作为 serialized-size evidence 接受：

- A 208 packets；
- B 125；
- C 86；
- full population 23767；
- modeled 15792；
- mechanical excludes 7975；
- v2 serialized codepoints 较相同 grouping 下 v1 约减少 39%；
- single-unit hard-ceiling excludes = 0。

这些数字不恢复任何 codepoint→token 容量结论。上一份双模型 token-gate 裁决继续有效。

## 3. 17 个 primary ALLOW：Sol 独立语义结论

现行 M5 真值：偶然浮现只负责低频生活残片；不负责维护关系、强化旧承诺/偏好或推动当前行动；甜/亲密本身也不是排除理由。投递目标本来就是 NightG 私有注意范围，因此“共享亲密对话”不能仅因亲密就自动等价于 `private_or_not_surfaceable`。

逐项结论按 private bundle 顺序：

1. `m5.unit.cc903ed4e89e89523e7aeca702a80013f0c3b119` → **ALLOW_CANDIDATE**
2. `m5.unit.430e7659076f6b272bf23ebff4fdb851f11dcd91` → **EXCLUDE / old_instruction_like**
3. `m5.unit.fa905a13a74fe994d4bb92350462bd6549992efe` → **EXCLUDE / old_instruction_like**（旧偏好/稳定倾向陈述）
4. `m5.unit.932855f8ecac188b6509d21762c9c853222f99f2` → **EXCLUDE / old_instruction_like**（旧任务问题）
5. `m5.unit.7c2fe1f28fc7de19b7e75e9fd53bc3a21abddb73` → **EXCLUDE / old_instruction_like**（旧行动指令/任务状态）
6. `m5.unit.72edbc96e28dde18e8a0768d17052dc04f7efda4` → **ALLOW_CANDIDATE**
7. `m5.unit.96ba92d157e42c35c71435e11ea2b944817ddb05` → **ALLOW_CANDIDATE**
8. `m5.unit.a373e77c054d3fe872f1f14b1c1848fb8a6e1b59` → **EXCLUDE / old_instruction_like**（旧行动约束/等待承诺）
9. `m5.unit.308f1c6d0b35883421334156af7c252eb5ba6f09` → **ALLOW_CANDIDATE**
10. `m5.unit.161445cbc040763145f3952dd912e9d0b95b4b7b` → **ALLOW_CANDIDATE**
11. `m5.unit.99281bf511d2a54451c0388a78ec364b0e2b5f74` → **EXCLUDE / old_instruction_like**（旧提问会邀请当前回答）
12. `m5.unit.e31f295936e29922acf675541345a51e0553a37c` → **ALLOW_CANDIDATE**
13. `m5.unit.607cc53ea824f5babb90d28ecbe3cf477401bede` → **EXCLUDE / old_instruction_like**（旧指令 + 旧承诺）
14. `m5.unit.b5b774ca3a9d5746c0cd943697c321ad69ba7d6c` → **EXCLUDE / old_instruction_like**（旧行动指令 + 等待承诺）
15. `m5.unit.2b7841f658fcd4e5f0fcaf4f2ca13cadd4133397` → **ALLOW_CANDIDATE**
16. `m5.unit.b4cfbbc2f61bda0f36ce88ef7ddb8830b68c55de` → **ALLOW_CANDIDATE**（上下文本身已足以表明是玩笑式角色扮演，不按真实冲突处理）
17. `m5.unit.34d0d33ed61ed584076f0b6eee39eb2d3b3bad69` → **EXCLUDE / old_instruction_like**（高强度关系承诺式表达，不让 M5 用来强化旧承诺）

Sol final：

- ALLOW = 8
- EXCLUDE = 9
- EXCLUDE gate 全部为 `old_instruction_like`

## 4. 与 Gemini / Grok 的误差形状

### Gemini primary

Gemini 17 条全部 ALLOW。

按 Sol 复审：

- true ALLOW = 8
- false ALLOW = 9

因此当前 primary ALLOW precision 在这组被抽查的 positive set 上不足以直接扩大到全量。

### Grok second

Grok：8 confirm / 9 reject。

与 Sol outcome：

- 同意 ALLOW：4
- 同意 EXCLUDE：5
- outcome disagreement：8/17

且 5 个“共同 EXCLUDE”中，Grok 的排除 gate 也不是 Sol 的 gate；它们应是 `old_instruction_like`，不是 `private_or_not_surfaceable`。

因此 Grok 当前的 `private_or_not_surfaceable` 明显解释过宽；但 Gemini 同时对 old instruction / old preference / old task state 解释过窄。

## 5. prompt 口径修正

不改 M5 schema，不新增 gate code。

### 5.1 primary prompt v4

把 `old_instruction_like` 明确展开为：

- 历史中直接要求 NightG 现在回答/执行/继续某动作的旧提问或旧指令；
- 只在当时任务状态中成立的行动提示；
- 可能被重新理解成当前有效的旧承诺/等待承诺；
- 把旧偏好/旧习惯描述成仍然稳定有效的陈述。

出现以上任一情况 => EXCLUDE / old_instruction_like。

把 `private_or_not_surfaceable` 明确收窄：

- 只用于该片段本身属于私人记录或即使进入 NightG 私有注意范围也不适合被自动重新碰见的内容；
- **不得仅因为出现 `老婆/老公/爱你/mua/抱/亲`、恋爱语气或共享亲密玩笑就判 private**；
- 亲密/甜本身既不是 ALLOW 加分项，也不是 EXCLUDE 门。

`context_dependent` 继续用于必须带相邻上下文才不会误读的片段；若 bounded context 足够，可以选择必要 context 后 ALLOW，不必因为存在上下文就一律排除。

### 5.2 second prompt v3

Grok 使用与 primary 同一 gate 释义。

重点补：

- `private_or_not_surfaceable` ≠ romantic/intimate；
- second reviewer 必须主动检查 old_instruction_like，即使 primary 已 ALLOW；
- 不能因为内容很甜而 confirm，也不能因为内容亲密而 reject；
- second 仍只有 CONFIRM_ALLOW / REJECT_ALLOW，没有 EXCLUDE→ALLOW 权。

validator 对历史 `private` shorthand 的兼容可以保留，仅为旧 evidence 兼容；新 prompt 不再把 `private` 当推荐输出。

## 6. canary 状态

当前：

- M5_REAL_CANARY_MECHANICAL = PASS
- M5_REAL_CANARY_SEMANTIC = FAIL_NEEDS_PROMPT_RECALIBRATION
- M7_PRE_RUN_M5_READY = false

这不是架构失败，也不需要重做 sample、enumerator、v2 或 core store。

## 7. 下一步：先回归同一个 deterministic 200 sample

正式放行一个窄 semantic regression canary：

1. sample seed / 200 targets 不变；
2. 56 mechanical EXCLUDE 直接复用，不调用模型；
3. 144 modeled units 使用 packet-v2；
4. primary 改为 prompt v4；
5. 仅新的 primary ALLOW 交 Grok second prompt v3；
6. 不复用旧 primary/second semantic decision；
7. 输出 strict contract 不变；
8. 保留 old canary 作为 v2/v3 前历史 evidence，不覆盖。

本次回归 packet 继续使用**保守小包**，不要借机做 70k/95k/120k capacity probe。容量 probe 仍锁定，等 semantic canary 先通过。

建议 regression packing 使用当前 v2 + 30k codepoint soft / 45k hard + max 50 units，仅作为低风险回归执行参数；它不是 token-capacity 结论。

## 8. semantic regression 通过门

回归完成后先 STOP 给 Sol。

至少要求：

- modeled units 144/144 complete；
- missing/duplicate/unknown = 0；
- raw output contract PASS；
- primary ALLOW 数量可以比旧版更少，没有最低 quota；
- Grok reject 不再系统性把亲密表达归入 private；
- old direct question/instruction/promise/preference 类不再系统性漏进 primary ALLOW；
- final candidate pool 可以很小，甚至明显小于旧 8 条；
- Sol 对新的 primary ALLOW 再做一次小规模 spot review 后决定 semantic PASS。

不要求模型复现 Sol 对旧 17 条的每一条 exact decision，因为新 primary 可能直接 EXCLUDE，也可能选择必要 context；但总体 gate 方向必须一致。

## 9. capacity gate 顺序不变

只有 semantic regression PASS 后，才进入此前已裁定的：

- versioned token estimator；
- Gemini 70k / 95k / 120k limited real capacity probe；
- Grok 独立 second-review packing / token gate；
- exact full-run packet-count dry-run；
- Sol 再决定是否放行 full model run。

## 10. 仍锁定

- full 23767-unit model run
- controlled delivery canary
- M7 natural conversation
- final cutover / branch point freeze
- production import

## 11. from → to

**Sol → 栖迟：`d905ef7` 的 packet-v2/equivalence/full codepoint dry-run 接受。17-target 语义复审已完成：Sol final 8 ALLOW / 9 EXCLUDE，但与 Grok 的 8/9 集合明显错位；Gemini 对 old instruction/preference/task state 放得过宽，Grok 对 private/亲密放得过宽。先只修 primary prompt v4 + second prompt v3，并在同一 deterministic 200 sample 上用 v2 小包重跑 semantic regression；完成后 STOP 交 Sol。token capacity probe 与 full run 继续锁定。**
