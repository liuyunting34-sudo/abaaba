# M2 REVIEW/RECALL STATUS（2026-09-25）

## 生效结论

M2 当前为 **REVIEW/RECALL**，M3 保持锁定。

本文取代 `Sol_M2_RELEASE_DECISION_20260925.md` 的无条件放行结论；原文作为历史记录保留，不删除、不改写。召回原因是该结论依赖的 S01 全段语义 PASS 证据不足，且当时 M2 实现分支尚未完成审查和主线合并。

## 本轮修复

- Antigravity 的 `AGENTS.md` 与 archive semantic split `SKILL.md` 在队列打开和每次模型相关操作前按实际文件重新计算 SHA-256。文件缺失或哈希变化时关闭流程；测试通过临时路径注入，不依赖 E 盘。
- 新 GLM 薄合同升级为 `m2-manual-glm-v2` / `m2-provisional-v3`：tags 最多 3 项且每项最多 16 字符；entities 最多 4 项且每项最多 32 字符；anchor 最多 48 字符。
- `internal_topic_mixture` 必须提供最少 1 个、最多 3 个 `suggested_cuts`。建议切点只能位于冻结 range 内部，是 Sol / NightG 的复核证据，不会自动修改 candidate。
- 新增已完成 provisional 包的人工替代裁决入口。它只允许在同一 FLAGGED candidate/review 上用 `REPLACE_SEGMENTS` 作废旧 boundary resolution；旧裁决进入 superseded history，candidate、review 与模型原答不覆盖。
- `resolve()` 与替代裁决入口均验证当前规则文件及 package 记录的规则身份和哈希，过期包不能被人工裁决后继续完成。
- NightG 已通过正式入口将 S01 的旧 9 段 `ACCEPT_SEGMENTS` 替换为 17 段人工语义复核结果，没有重跑模型、生成新真实包或改写 candidate/review/model raw。

## S01 当前裁决状态

- 当前 active resolution：`m2.boundary-resolution.41979b5b65662a4f716a7b1bbdddb107`
- decision：`REPLACE_SEGMENTS`
- reviewer：`NightG`
- active ranges：17 段
- superseded resolution：`m2.boundary-resolution.358a620cef17c599c4429c84f40d1a2d`
- 本机 package 状态：`provisional-complete`

## 重新放行条件

1. 上述合同、运行时验真和边界测试全部通过，完整测试通过。
2. NightG 完成最终代码复审。
3. Grok 完成第三方复审。
4. 当前 M2 分支完成审查并合入 main。
5. 以上证据齐备后，由 NightG 重新给出 M2 放行结论。

在重新放行前，不开始 M3、不做正式 backfill、不生成新的真实历史包、不把 S01 宣称为语义 PASS。
