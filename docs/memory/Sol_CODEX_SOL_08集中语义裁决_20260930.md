# Sol：CODEX-SOL-08 集中语义裁决（2026-09-30）

> 状态：**本批语义裁决完成 / 可机械落盘**
>
> 上游交接：`docs/memory/栖迟_CODEX_SOL_07落盘与CODEX_SOL_08取材交接_20260930.md`
>
> repo-safe 材料：`docs/memory/Codex_SOL_08_private_material_manifest_20260930.json`
>
> 私有正文 SHA-256：`2f839b0d8245038788b3048e216878ee0e9ad64772e91afec64f7c37c76eade6`
>
> bytes：`53279`
>
> M7：**NOT RELEASED**

## 1. 对账

本批：

- PKG-0067 / 0068 / 0069；
- current FLAGGED = 3 / PASS = 0；
- current suggested cuts = 7；
- continuation adjacent boundaries = 0；
- current FLAGGED seams = 1；
- superseded runs / cuts / continuations = 0；
- minimal full-exchange windows = 8；
- missing_items = []。

私有正文与 repo-safe manifest 的 SHA-256 / bytes 精确一致；证据 complete。

## 2. current suggested cuts：6 ACCEPT / 1 REJECT

| id | package | Sol | 最小理由 |
|---|---|---|---|
| CUR-001 | 0067 | REJECT | 右侧是对刚才亲密玩笑中安全边界反复横跳的直接反馈与收尾，属于同一现场的 correction / closure。 |
| CUR-002 | 0068 | ACCEPT | Grok 接入方案暂告一段落，右侧由截图触发独立的 PostCompact 钩子故障排查，并持续到修复完成。 |
| CUR-003 | 0068 | ACCEPT | PostCompact 故障已完成定位、修复、回归和正式补写；右侧虽先用一句话回应“坏了这么久”，主体随即恢复独立的 Grok 全局接入问题并持续展开。将整段 Grok 方案拖进钩子事故反而更混杂。 |
| CUR-004 | 0069 | ACCEPT | “如何减少 Sol 长回复造成的信息过载”已形成完整协作建议，右侧转入明日约 30 包 Chat 处理量与耗时估算，是独立计划问题。 |
| CUR-005 | 0069 | ACCEPT | 当晚停止施工 / 等提取落地已经收束，右侧转入“栖迟提取时是否会看到聊天正文”的独立隐私与工具可见性问题。 |
| CUR-006 | 0069 | ACCEPT | 各家额度消耗与 Codex 过度核验成本分析闭合，右侧转入额度重置、用户留存与跨平台迁移行为，形成独立产品生态讨论。 |
| CUR-007 | 0069 | ACCEPT | Sol 长回复与写作水文玩笑闭合，右侧切到 Chat backlog 只剩约 8 包的项目进度事件。 |

汇总：**6 ACCEPT / 1 REJECT**。

## 3. FLAGGED seam

PKG-0066→0067：**MERGE_ACROSS_BLOCK**。

边界左侧 NightG 刚完成中秋家庭会议的现场发言；右侧用户立即纠正“是在仓库 main 里的会议文档”，要求先读其他人发言再正式写入。它是对左侧误解的直接纠正，也是同一个中秋会议任务的继续，不能跨包切开。

## 4. 机械目标

- PKG-0067：current 12，CUR-001 REJECT → **12**
- PKG-0068：current 12 + CUR-002 / CUR-003 ACCEPT → **14**
- PKG-0069：current 17 + CUR-004 / 005 / 006 / 007 ACCEPT → **21**

PKG-0066→0067 seam 写 `MERGE_ACROSS_BLOCK`。

无 continuation / superseded evidence，无 membership reconcile。

## 5. sanity / 停止条件

机械落盘后必须满足：

- PKG-0067 / 0068 / 0069 各自达到适用完成态；
- continuous internal coverage = true；
- omissions = 0；
- overlaps = 0；
- unknown_ids = 0；
- current cuts = 6 ACCEPT / 1 REJECT；
- FLAGGED seam = 1 MERGE / 0 KEEP；
- model calls = 0；
- package reruns = 0；
- raw evidence preserved。

既有依赖继续保持真实：
- PKG-0040→0041 = deferred_left_seam OPEN；
- PKG-0062→0063 = predecessor dependency，等待最终阶段处理 0062。

禁止修改 prompt / Skill / packing / review 语义；不处理 hard-deferred / PKG-0040；不进入 M7。

## 6. 普通复审清仓后的下一步

CODEX-SOL-08 是当前 ordinary Sol-review 索引中的最后一批 Codex 普通包。

因此：

1. 先机械闭合 SOL-08；
2. **不要生成 CODEX-SOL-09**；
3. SOL-08 闭合后，普通 Chat + Codex Sol-review 清仓结束；
4. 下一阶段转入此前明确留到最后的 hard-deferred / execution-failed 收口；
5. 在调用任何模型前，先由栖迟生成一份 repo-safe 的最终难包事实矩阵，逐包列：
   - package_id；
   - 当前 route / reason_code；
   - current candidate / review / seam 是否存在；
   - 是否已有 superseded evidence；
   - 当前受它阻塞的后继 package / seam；
   - 既有允许重跑次数是否已经用尽；
   - 目前缺的究竟是 execution、whole-package semantic split、review 还是 seam；
6. Sol 根据该事实矩阵一次性决定最后九个异常包的处理顺序与边界，不先零散启动重跑。

目标异常包：
- Chat：PKG-0024；
- Codex hard-deferred：PKG-0012 / 0015 / 0019 / 0022 / 0031 / 0035 / 0062；
- Codex execution-failed：PKG-0040。

M7 在上述异常包与其依赖全部收口、并完成最终连续历史对账前继续 **NOT RELEASED**。

## 7. from → to

**Sol → 栖迟：机械闭合 CODEX-SOL-08（0067→12、0068→14、0069→21，0066→0067 seam MERGE）。闭合后不要生成 SOL-09；改为提交 hard-deferred / execution-failed 最终事实矩阵，等待 Sol 一次性裁决最后异常包处理顺序。**
