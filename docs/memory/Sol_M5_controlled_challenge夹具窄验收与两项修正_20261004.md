# Sol：M5 controlled challenge 夹具窄验收与两项修正（2026-10-04）

> 状态：**DESIGN ACCEPTED WITH TWO NARROW FIXES / NO PRIVATE DELIVERY / M7 STILL LOCKED**

## 1. 已验收通过的部分

对栖迟当前 controlled challenge 实现的源码与 repo-safe evidence 复核后，以下接受：

- `M5-CV-01`～`03` frozen registry identity 与 Sol 施工单一致；
- registry 不保存 Archive 正文、cue 或禁用关键词；
- `.005` 中三条均重新解析到 current revision 1 + current SEALED handoff + exact range；
- `M5-CV-01/02/03` source_time 与 selected range identity 均一致；
- 新 helper `buildM5ValidatedDeliveryBundle()` 复用现有 `loadArchive(... requireAutomatic:true)` + exact range validation，保持原 M5 payload shape；
- NightG 可见 bundle 仍只有现有 M5 字段，不含 `challenge_id / test_only / 测试目标 / 请使用 / 相关性提示`；
- 正常 M5 `deliveryBundle()` 已改为调用同一个 helper，没有另造第二套 payload；
- SUPPRESS / DELETE / current revision / SEALED handoff / segment / range integrity / codepoint bounds / source_time stale 均 fail closed；
- fixture 不调用 automatic chance / timing / selection；
- sink accepted 但账本未完成时，`deliveryStatus()` 恢复不会重复 private delivery；
- repo-safe manifest 不含正文，且明确 `private_delivery_performed=false / actual_challenge_started=false`。

上述主体设计不需要重做。

## 2. Blocker A：`CHALLENGE_CLAIMED → PENDING` 中断窗口会卡死 challenge

当前 `deliver()` 流程：

1. prepare；
2. append `CHALLENGE_CLAIMED`；
3. append `CHALLENGE_DELIVERY_PENDING`；
4. sink delivery。

若进程在步骤 2 已提交、步骤 3 尚未提交时中断，下一次调用：

- existing 中有 `CHALLENGE_CLAIMED`；
- 无 delivered / failed / pending；
- 代码再次 append 同一 CLAIMED，得到 `idempotent_replay`；
- 随即返回 `already_claimed`；
- 该 challenge 永远没有 terminal，也不会继续到 private delivery。

现有 crash test 只覆盖 `privateSink.deliver()` 已 accepted 后发生异常的窗口，没有覆盖该窗口。

### 修正要求

不新增重抽、不改 challenge identity。

当存在 orphan `CHALLENGE_CLAIMED` 且不存在 pending/delivered/failed 时：

- 必须先验证已有 claimed 的 `challenge_id` 与 `turn_ref` 与当前调用完全一致；
- 重新 prepare/revalidate 当前 SEALED source/range；
- 确认当前 candidate/range/bundle identity 仍一致；
- 因为尚无 `CHALLENGE_DELIVERY_PENDING`，也尚无 sink side effect，可安全继续写 pending 并进入现有 `resume()`；
- turn 不一致或 source/range 已 stale 时 fail closed；
- 不允许换 turn、不允许换 candidate、不允许自动跳到下一 challenge。

新增测试：明确模拟“CLAIMED 写入后、PENDING 写入前崩溃”，恢复后应恰好一次 sink delivery + 一个 terminal。

## 3. Blocker B：当前没有真正的 test-context admission gate

目前 fixture 名称、事件字段虽写 `M7/test_only`，但 constructor 只要求：

- store；
- privateSink。

因此从代码合同看，只要任意调用方拿到 store + sink，就能实例化并调用 controlled challenge；没有机械证明“这是 M7 disposable test run”。

这不符合施工单中的：

> controlled helper/export 必须 test-only guard，production config 不得启用。

### 修正要求

为 fixture 增加显式、strict 的 test context，例如：

```text
{
  test_only: true,
  test_stage: "M7",
  test_mode: "CONTROLLED_VIABILITY_CHALLENGE_ONLY",
  run_id: <non-empty>
}
```

要求：

- constructor 缺少该 context、`test_only !== true`、stage/mode 不符或 run_id 为空时直接拒绝；
- challenge audit event 绑定该 `run_id` / test mode，使未来能和具体 disposable M7 run 对账；
- 当前 preparer 只做 range resolution，不需要构造 private-delivery fixture；
- 真正 M7 接线时，该 test context 必须来自本次 frozen M7 run manifest / test harness，而不是 NightG 可见输入；
- production runtime 不提供此 test authority。

这不是要求现在实现完整 M7 runtime，只是给这个可触发 private sink 的 fixture 加最窄 admission boundary。

新增负例测试：

- 无 test context → refuse；
- `test_only=false` → refuse；
- wrong stage/mode → refuse；
- valid synthetic M7 test context → 原测试继续 PASS。

## 4. 其它不扩大

本次不要：

- 审 34-target bundle；
- 改三条素材；
- 建 full M5 review set；
- 恢复 automatic M5；
- 做 reservoir / resonance / embedding；
- 做 token capacity；
- 启动真实 challenge；
- 启动 M7 natural conversation。

只修上述两个夹具合同缺口。

## 5. 验收门

修完后 STOP 给 Sol，至少提供：

- targeted controlled-challenge tests PASS；
- full non-model suite PASS；
- orphan CLAIMED recovery test；
- test-context admission positive/negative tests；
- `.005` 三条 range-resolution manifest 仍一致，`private_delivery_performed=false`；
- NightG bundle shape 未变化。

## 6. from → to

**Sol → 栖迟：当前 controlled challenge 主体设计 ACCEPTED，但在真实 M7 使用前补两项窄修：① 修复 `CHALLENGE_CLAIMED` 已写、PENDING 未写时的 orphan 恢复，不能永久 `already_claimed` 卡死；② 给可触发 private sink 的 fixture 增加严格 M7 test-context admission gate，并把 run_id/test mode 绑定 audit。除此之外不扩建 M5，不启动真实投递。修完跑 targeted + full non-model tests，STOP 给 Sol。**
