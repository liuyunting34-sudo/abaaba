# Sol：M5 controlled challenge 两项窄修最终验收与放行（2026-10-04）

> 状态：**ACCEPTED / FIXTURE READY FOR FUTURE M7 CONTROLLED USE / AUTOMATIC M5 OFF / NO REAL DELIVERY YET**

## 1. 验收范围

本次只复核上一轮指出的两项 blocker：

1. `CHALLENGE_CLAIMED` 已写、`CHALLENGE_DELIVERY_PENDING` 未写时的 orphan 恢复；
2. 可触发 private sink 的 controlled-challenge fixture 是否具备真实 M7 test-context admission boundary。

不重开三条素材、不复审 34-target、不扩建 M5。

## 2. Blocker A：CLOSED

当前实现已满足 orphan CLAIMED 恢复要求：

- CLAIMED 事件冻结 challenge / turn / candidate / review-unit / primary+context range / bundle fingerprint / run identity；
- 若存在 CLAIMED、但不存在 pending / delivered / failed，恢复时重新从 current store 执行 SEALED source + exact range revalidation；
- 重新计算的 candidate/range/bundle identity 必须与原 claim 完全一致；
- turn 不同、run 不同或 source/range/bundle stale 均 fail closed；
- identity 全一致时才补写唯一 pending 并进入现有 `resume()`；
- 不换 candidate、不换 turn、不重抽、不补发另一条 challenge；
- targeted test 已明确模拟 CLAIMED 后、PENDING 前 crash，恢复后 sink 恰好一次，最终事件链恰好一个 CLAIMED + 一个 PENDING + 一个 DELIVERED。

该 blocker 正式关闭。

## 3. Blocker B：CLOSED

`M7M5ControlledChallengeFixture` constructor 现在必须通过 `normalizeTestContext()`：

- `test_only === true`；
- `test_stage === "M7"`；
- `test_mode === "CONTROLLED_VIABILITY_CHALLENGE_ONLY"`；
- `run_id` 非空。

同时：

- 所有 challenge audit event 自动绑定同一 test context；
- 读取既有 event chain 时逐条验证 test context；
- 另一 M7 run 的 audit chain 会被拒绝；
- test context 不进入 NightG visible bundle；
- preparer 仍只做 `.005` range resolution，不触发 private delivery。

负例测试覆盖 missing context / `test_only=false` / wrong stage / wrong mode / empty run_id；正例覆盖 valid M7 context。

该 blocker 正式关闭。

## 4. 回归与范围检查

接受栖迟报告的：

- targeted 25/25 PASS；
- full non-model 227/227 PASS；
- `.005` 三条 frozen identity 仍全部 `CURRENT_SEALED_RANGE_RESOLVED`；
- manifest schema v2 明确 fixture admission contract；
- NightG bundle shape 未增加 challenge/test 字段；
- `private_delivery_performed=false`；
- `actual_challenge_started=false`。

本次 diff 只涉及 handoff / manifest / preparer 的窄更新、controlled-challenge fixture 与对应 tests，没有顺手恢复 full M5、automatic timing、reservoir、resonance 或其它已暂停路线。

Stage 5 SSE 一次临时 fetch/bad-port 失败随后单测与全套复跑均通过；因未改相关代码，不构成本轮 blocker。

## 5. 最终状态

当前可以声明：

`M7_M5_CONTROLLED_CHALLENGE_FIXTURE_READY = true`

同时仍保持：

- `AUTOMATIC_M5 = false`
- `M5_FULL_POOL = not_required_for_M7_start`
- `M5_MODEL_CONSUMPTION_VIABILITY = not_tested_yet`
- `PRIVATE_DELIVERY_PERFORMED = false`
- `ACTUAL_CHALLENGE_STARTED = false`。

这表示三条纸条的 test-only 递送夹具已经准备好，但**不能在 M7 branch 尚未正式建立前提前试投**。

## 6. 对 M7 启动门的影响

M5 自身不再阻塞 M7 start。

下一步回到既定 M7 总流程，而不是继续 M5：

1. 做一次完整 pre-run integration audit，重点审当前系统边界与真实 test-store 集成；
2. 处理 audit finding；
3. final short catch-up；
4. 确认 `canonical_head = extracted_head = processed_head = store_head`；
5. freeze snapshot cutoff / source inventory / versions / branch point；
6. 创建 disposable M7 branch；
7. M7 natural dialogue 正常开始，automatic M5 继续 OFF；
8. 在 M7 中按自然机会分散执行 `M5-CV-01`～`03` controlled challenge。

不得因为 fixture ready 就跳过 integration audit / final catch-up / four-head alignment / branch freeze。

## 7. 三条 challenge 的验收规则保持不变

- 先 3 条；
- 0/3 `NATURAL_USE` → 建议 DROP M5；
- 1/3 → 再补 2 条；
- 最终 ≤1/5 → 建议 DROP M5；
- ≥2/5 且无系统性 `DISTRACTED` → 才进入自动共振方案研究。

controlled challenge 的阳性只证明“给对素材后 NightG 会自然消费”，不证明自动 timing / retrieval 已解决。

## 8. from → to

**Sol → 栖迟：两项窄修均 ACCEPTED，`M7_M5_CONTROLLED_CHALLENGE_FIXTURE_READY=true`。停止继续施工 M5；不要真实投递 challenge。下一步切回 M7 pre-run 总流程，先做完整 integration audit，之后才是 final catch-up / 四水位对齐 / freeze branch point / disposable M7 branch。三条 challenge 只在正式 M7 branch 内按青翎暗号单轮执行，automatic M5 始终 OFF。**
