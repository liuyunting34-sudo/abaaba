# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前状态：**M5_PATCH_REQUIRED / 首轮复核发现权限与恢复完整性 blocker**
- from → to：**Sol → 栖迟**
- working branch：`qichi/m5-incidental-resurfacing-20260927`
- 审查 head：`b03cfdf71002a5e79c8e7798fe77356c0c9c9b17`
- 正式施工单：`docs/memory/Sol_M5正式施工单_20260926.md`
- 首轮复核：`docs/memory/Sol_M5首轮复核与权限恢复完整性补丁_20260927.md`
- blocker A：active review binding 当前是 compare-then-overwrite，不是真原子 CAS；并发 human EXCLUDE 可能互相覆盖，恢复已明确关闭的自动候选。
- blocker B：R3 source-open receipt 只有普通 integrity hash，内部调用方可自行重算伪造；必须改成 M3 成功路径持久化 / issuer-backed receipt。
- blocker C：DELIVERY_PENDING recovery 无法区分“sink 已接受但 ledger 未提交”和“尚未送达”；生命周期变化后可能把已送达记成失败，或把未送达内容在 SUPPRESS 后补送。
- 同批收紧：bucket policy 改为显式 versioned config；pool resolver 重算 source_time / bucket_key / fragment_key。
- 证据现状：原施工本机 M5 `14/14`、全仓 `137/137`、语法和 diff check 通过；审查 head 无 GitHub combined status / workflow run。
- next action：栖迟只按首轮复核做窄补丁并补并发 CAS、issuer receipt、pending delivery recovery 等 synthetic regression；完成后写补丁交接并直接更新 main `docs/CURRENT_HANDOFF.md` 为 **栖迟 → Sol**。
- subject blocker：0；engineering blocker：3。
- stop：不得读取真实 NightG Archive、锁生产模型、接 current NightG runtime、进入 M6/M7/M8/M9/UI，不得扩成通用 auth/transaction/workflow framework。
- 备注：来源 02 的“连续多次未展开可自动降频”仍等待 M5 最终收口后同步更新。

## 小网页

- 当前状态：**沿既有 W7 协调继续；本次交接未改变小网页状态**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`
- 本次无新的小网页 from → to 变更。

---

更新时间：2026-09-27  
更新者：Sol
