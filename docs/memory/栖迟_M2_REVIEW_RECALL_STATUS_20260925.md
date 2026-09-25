# M2 REVIEW/RECALL STATUS（2026-09-25）

## 生效结论

M2 当前为 **REVIEW/RECALL**，M3 保持锁定。

本文取代 `Sol_M2_RELEASE_DECISION_20260925.md` 的无条件放行结论；原文作为历史记录保留，不删除、不改写。召回原因是该结论依赖的 S01 全段语义 PASS 证据不足，且当时 M2 实现分支尚未完成审查和主线合并。

## 本轮修复

- Antigravity 的 `AGENTS.md` 与 archive semantic split `SKILL.md` 在队列打开和每次模型相关操作前按实际文件重新计算 SHA-256。文件缺失或哈希变化时关闭流程；测试通过临时路径注入，不依赖 E 盘。
- 新 GLM 薄合同升级为 `m2-manual-glm-v2` / `m2-provisional-v3`：tags 最多 3 项且每项最多 16 字符；entities 最多 4 项且每项最多 32 字符；anchor 最多 48 字符。
- `internal_topic_mixture` 必须提供最少 1 个、最多 3 个 `suggested_cuts`。建议切点只能位于冻结 range 内部，是 Sol / NightG 的复核证据，不会自动修改 candidate。
- 旧 S01 模型原答与 provisional staging 保持原样，作为旧合同下的历史证据；本轮没有重跑模型、生成新真实包或改写现有 candidate。

## 重新放行条件

1. 上述合同、运行时验真和边界测试全部通过，完整测试通过。
2. NightG 审阅 `栖迟_M2_S01逐段语义复核与建议修订ranges_20260925.md`，决定是否接受建议 ranges。
3. 根据 NightG 的决定另行处理 S01；在决定前不得把建议自动写回 staging。
4. 当前 M2 分支完成审查并合入 main。
5. 以上证据齐备后，由 NightG / Sol 重新给出 M2 放行结论。

在重新放行前，不开始 M3、不做正式 backfill、不生成新的真实历史包、不把 S01 宣称为语义 PASS。
