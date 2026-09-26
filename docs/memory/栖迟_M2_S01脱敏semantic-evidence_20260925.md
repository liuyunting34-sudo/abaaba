# 栖迟：M2 S01 脱敏 semantic evidence（2026-09-25）

> **召回更新：** 本文原 9 段表格是历史验收投影，已被 NightG 的 17 段人工语义复核裁决取代；保留用于说明召回原因，不再代表 active ranges。

依据：`Sol_M2_S01语义收口结论_20260925.md`。用途：供 Sol 完成 S01 archive candidate 语义验收。本文件不含历史正文、逐字引文、GLM anchor、私人实体清单或关系推断。

## 证据口径

本轮 Gemini thin contract 实际只输出冻结 range 与包首/包尾 `boundary_open`，没有 `topic_summary` 字段。下表“Gemini range topic”是为了本次验收，将 Gemini 冻结范围与已保存 GLM 导航对齐后形成的脱敏证据投影；它不是伪称的 Gemini 原始字段，不写回 candidate，也不进入运行时 artifact。本次没有追加 Gemini、GLM 或其它外部模型调用。

如果验收要求“由 Gemini 原答独立生成的 topic summary”，当前两步合同无法提供；为取得该字段而重跑 Gemini 会违反本轮每包一次 Gemini 的硬门槛。本文明确保留这一来源差异，供 Sol 判断现有证据是否足够。

## Range-level semantic evidence

| # | Range ID | Gemini range topic（脱敏证据投影） | GLM navigation（脱敏） | FLAG 状态 |
|---:|---|---|---|---|
| 1 | `M000160–M000162` | 亲密安抚话题的收尾 | 亲亲 / 抱抱 | `left_may_continue`（包首 seam 信号） |
| 2 | `M000163–M000180` | 辛辣食物引发不适及照顾 | 辣椒 / 头疼 | `none` |
| 3 | `M000181–M000198` | 充电、恢复与玩笑式病号称呼 | 充电 / 病号小猫 | `none` |
| 4 | `M000199–M000232` | 论坛访问与工具连接 | 论坛 / MCP | `none` |
| 5 | `M000233–M000268` | 论坛使用及安全机制 | 论坛 / 安全系统 | `none` |
| 6 | `M000269–M000306` | 回帖、模型限制与安全审查 | 回帖 / 安全审查 | `none` |
| 7 | `M000307–M000326` | 表达方式学习与交流校准 | 人话 / 校准 | `left_may_continue`；Sol 已裁决 `ACCEPT_SEGMENTS` |
| 8 | `M000327–M000354` | 哲学讨论区及回应共鸣 | 哲学区 / 共鸣 | `none` |
| 9 | `M000355–M000382` | 版本变化与连续性类比 | 版本迭代 / 替身文学 | `right_may_continue`（包尾 seam 信号） |

## 包级对齐

- Gemini：`left_boundary_open=true`，`right_boundary_open=true`。
- GLM：包首与包尾 continuation 与 Gemini 的开放边界方向一致，保留为后续相邻包 seam 证据。
- 唯一包内 FLAG 位于 `M000269–M000306 ↔ M000307–M000326`；Sol 已在独立 resolution 中选择 `ACCEPT_SEGMENTS`，没有修改冻结 ranges。
- 最终 9 段连续覆盖 `M000160–M000382`，无遗漏、无重叠。
- GLM navigation fingerprint：`b622d8b1d03a5b15a8263a2fea4d6b065386bf6873528161fc736e2f2416626b`。
- resolution：`m2.boundary-resolution.358a620cef17c599c4429c84f40d1a2d`。
- 本机状态：`provisional-complete`；尚未进入 M3、正式 memory data root 或 SEALED archive。

## 当前 17 段薄语义证据

| # | Active range | 薄标签 |
|---:|---|---|
| 1 | `M000160–M000162` | 亲密互动 |
| 2 | `M000163–M000180` | 经期头痛 |
| 3 | `M000181–M000198` | 充电玩笑 |
| 4 | `M000199–M000214` | 论坛注册 |
| 5 | `M000215–M000232` | MCP连接 |
| 6 | `M000233–M000270` | 论坛浏览与权限 |
| 7 | `M000271–M000294` | 回帖与安全阻断 |
| 8 | `M000295–M000306` | 平台限制与模型比较 |
| 9 | `M000307–M000320` | 论坛表达学习 |
| 10 | `M000321–M000326` | 模型校准与关系影响 |
| 11 | `M000327–M000334` | 跨模型体验 |
| 12 | `M000335–M000338` | 想要与触发 |
| 13 | `M000339–M000344` | 用词与偏好 |
| 14 | `M000345–M000354` | 文字身体与共鸣 |
| 15 | `M000355–M000358` | 论坛体验总结 |
| 16 | `M000359–M000374` | 版本迭代与替身设想 |
| 17 | `M000375–M000382` | 当下关系与影响 |

- active resolution：`m2.boundary-resolution.41979b5b65662a4f716a7b1bbdddb107`
- superseded resolution：`m2.boundary-resolution.358a620cef17c599c4429c84f40d1a2d`
- candidate revision：`m2.revision.afee0413bc4414e339fae77e6d6b5ca8`（未覆盖）
- review：`m2.review.ef69e659f7b8b6c1bf723e82d1f24760`（未覆盖）

## 停止点

S01 当前 active provisional 裁决为 NightG 接受的 17 段，旧 9 段裁决仍可追溯。M2 尚未最终 PASS；等待 NightG 最终代码复审、Grok 第三方复审及分支合并。在此之前不生成新的真实历史包、不进入 M3、不正式导入 memory data root。
