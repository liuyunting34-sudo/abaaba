# M2 FINAL STATUS（2026-09-25）

> **召回提示（2026-09-25）：** 本文与 `Sol_M2_RELEASE_DECISION_20260925.md` 保留为当时记录；当前生效状态由 `栖迟_M2_REVIEW_RECALL_STATUS_20260925.md` 取代。M2 处于 REVIEW/RECALL，M3 锁定。

> 阶段状态：**实现与 S01 provisional 验证完成；等待 Sol 对脱敏 semantic evidence 作最终确认并正式放行 M2。**

## 1. M2 目标

M2 的目标是把 Archive 切分与封存协议实现为可重复、可中断恢复、可验证的生产流水线：按完整 message 生成约 40k CORE 与两侧 halo；形成可追溯 candidate / review / seam / resolution；用程序门禁阻止范围、来源和 revision 错误；只有全部条件满足的 synthetic 路径才能产生稳定 SEALED handoff。

该目标的代码与 synthetic 验证已经完成。真实 S01 只用于验证人工预处理路线，当前保持 `provisional-complete`，没有进入正式 memory data root 或 SEALED archive。M2 尚未获得最终阶段放行。

## 2. 已验证能力

- **机械打包与门禁**：按完整 message 生成 CORE / halo，记录稳定 ID、source range、provenance 与 processing version；验证完整覆盖、顺序、遗漏、重叠、未知 ID、halo 越界、stale revision、suppressed / deleted source 与 integrity。
- **派生对象与恢复**：candidate revision、GLM review、seam artifact、人工 resolution 均独立留痕；重放、中断恢复与版本变化不会改写 canonical，也不会把半成品伪装成完成状态。
- **Seam 机制**：synthetic 多 block 路径覆盖相邻 block 强制 seam、KEEP / MERGE / FLAGGED / NEEDS_REVIEW、人工裁决与最终 handoff。普通 seam 可从同一包的 Gemini / GLM 结果派生，不增加人工模型调用。
- **两步人工流程**：S01 约 40k 真实历史隔离副本完成 Gemini 1 次 + GLM 1 次的有效处理。Gemini 冻结 9 个 ranges；GLM 保持 ranges 不变并补导航与 FLAG。未采用 84k prompt 或 7-packet GLM 路线。
- **边界裁决**：`M000269–M000306 ↔ M000307–M000326` 经 Sol 裁决为 `ACCEPT_SEGMENTS`；resolution 独立写入，模型原答、candidate、review 和冻结 ranges 均未覆盖，状态进入 `provisional-complete`。
- **验收证据**：已提交 range-only 与脱敏 semantic evidence。9/9 ranges、GLM navigation 与 FLAG 状态和本机 staging 一致；未提交历史正文、逐字引文、anchor 或私人实体清单。
- **验证结果**：M2 两步面板定向测试 11/11 通过；最近一次完整串行测试 89/89 通过。

## 3. 当前限制

- S01 仍是隔离的 provisional 样本；没有正式导入、真实 SEALED、locator、索引或召回能力。
- S01 只有一个 package，真实相邻包 seam 尚未产生；跨 block seam 的状态机与合并行为由 synthetic 测试覆盖。
- 当前 Gemini thin contract 只输出 ranges 与包首/包尾开放信号，没有独立 `topic_summary` 字段。脱敏 semantic evidence 中的 range topic 是明确标注的验收投影，不是 Gemini 原答字段；其充分性等待 Sol 确认。
- 人工入口仍依赖本机 Antigravity Project、GLM 网页和 `E:\11223344` 交接目录；本阶段没有把外部模型操作自动化。
- M2 不实现 M3 的 locator / search，也不实现正式 backfill、批量真实历史处理、召回、日记加工或 live pilot。

## 4. M3 前置条件

进入 M3 前只需完成以下确认：

1. Sol 确认现有脱敏 semantic evidence 足以完成 S01 archive candidate 语义验收，或明确指出不增加模型调用即可补齐的证据缺口。
2. Sol 给出 M2 最终放行结论，并确认当前 schema / version 与 SEALED handoff 是 M3 locator / search 的有效上游合同。
3. 当前 M2 分支完成审查并合入主线；S01 继续保持 provisional，不因 M3 启动而自动进入正式 memory data root。

在以上条件满足前，不生成新的真实历史包、不进入 M3、不执行正式导入。
