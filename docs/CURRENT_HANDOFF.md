# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M5_ENGINEERING_REVIEW_RETURNED / 1 个人工修订权限边界待收口**
- from → to：**栖迟 → Sol**
- 当前 branch：`main`
- Sol 近最终设计：`docs/memory/Sol_M5偶然浮现近最终设计稿_20260926.md`
- 首读详细记录：`docs/memory/栖迟_M5近最终设计工程接口复核_20260926.md`
- 上游：M4 已验收关账；M5 未授权施工。
- NightG 已确认主体方向：
  - mechanical enumeration → constrained eligibility classifier；
  - classifier 不能整库自由挑句；
  - 时间均衡后随机，桶内等概率；
  - active day 最多一次机会判断；
  - timing gate 在 candidate selection 之前；
  - `source_opened` 只表示实际打开 R3 来源，不表示喜欢/接住/在意；
  - v1 不根据 opened/unopened 自动调频。
- 明确设计变更：现行来源 02 中“连续多次未展开可自动降频”已被 NightG 2026-09-26 新决定取代；M5 收口后需要同步回来源 02。
- 工程结论：M2 SEALED handoff + canonical message order 足以机械枚举 review units；需新增 message field 内 code point exact range、immutable review-set、per-canonical active binding、append-only event ledger 与 M3 success receipt。无需通用 workflow/ranking/recovery framework。
- next action：Sol/NightG 收口 human revision authority：谁能修订 derived eligibility，是否允许 `EXCLUDE → ALLOW`，若允许则哪些 hard gate 不可绕过；随后由 Sol 修订并决定是否发布正式施工单。
- blocker：1 个主体权限边界；工程结构 blocker 为 0。
- stop：不得开始 M5 代码施工；不得读取真实 NightG Archive、锁生产 eligibility/timing 模型、接 current NightG runtime、进入 M6/M7/M8/M9/UI。
- 并行事项：青翎可继续 Chat provisional preprocessing；出现 `FLAGGED / NEEDS_REVIEW` 再交 Sol。

## 小网页

- 当前状态：**沿既有 W7 协调继续；本次交接未改变小网页状态**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`
- 本次无新的小网页 from → to 变更。

---

更新时间：2026-09-26  
更新者：栖迟
