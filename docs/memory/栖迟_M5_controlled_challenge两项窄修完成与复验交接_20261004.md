# 栖迟：M5 controlled challenge 两项窄修完成与复验交接（2026-10-04）

> 状态：**TWO NARROW FIXES COMPLETE / STOP FOR SOL REVIEW / NO PRIVATE DELIVERY / M7 STILL LOCKED**

## 1. 本轮范围

只处理 `Sol_M5_controlled_challenge夹具窄验收与两项修正_20261004.md` 指定的两个缺口：

1. `CHALLENGE_CLAIMED` 已提交、`CHALLENGE_DELIVERY_PENDING` 尚未提交时的中断恢复；
2. 可触发 private sink 的 fixture 缺少严格 M7 test-context admission gate。

未改三条 frozen challenge identity，未扩建 M5，未启动真实 challenge、M7 natural conversation 或任何 private delivery。

## 2. Blocker A 已关闭：orphan CLAIMED 可恢复

`CHALLENGE_CLAIMED` 现在同时冻结：

- `challenge_id` 与 `turn_ref`；
- `candidate_id`、`review_unit_id`；
- primary / context range identity；
- bundle fingerprint；
- 本次 M7 test run identity。

若恢复时只有 CLAIMED、没有 pending / delivered / failed：

1. 先用当前 store 重新执行 SEALED source / exact range revalidation；
2. 对比 challenge、turn、run、candidate、range 与 bundle identity；
3. 全部一致才补写 pending 并进入原有 `resume()`；
4. turn 不同、run 不同或 source/range/bundle 已 stale 时直接停止。

回归测试明确模拟 CLAIMED 写入后、PENDING 写入前崩溃。恢复结果为：一个 CLAIMED、一个 PENDING、一个 DELIVERED，private sink 恰好调用一次；换 turn 会拒绝。

## 3. Blocker B 已关闭：严格 test context 准入

`M7M5ControlledChallengeFixture` constructor 现在必须收到：

```json
{
  "test_only": true,
  "test_stage": "M7",
  "test_mode": "CONTROLLED_VIABILITY_CHALLENGE_ONLY",
  "run_id": "<non-empty>"
}
```

缺少 context、`test_only=false`、stage/mode 不符或空 `run_id` 均拒绝。所有 challenge audit events 都绑定完整 test context；读取既有 audit chain 时，也会拒绝另一 run 的事件。该 context 只存在于 fixture / audit 合同，不进入 NightG 可见 bundle。

preparer 仍只做当前 `.005` range resolution，不构造 private-delivery fixture。

## 4. 证据

- targeted：`node --test tests/memory-m7-m5-controlled-challenge.test.mjs tests/memory-m5.test.mjs` → **25/25 PASS**；
- full non-model：`npm test` → **227/227 PASS**；
- `.005` manifest 已重新生成，三条 frozen identity 仍全部为 `CURRENT_SEALED_RANGE_RESOLVED`；
- manifest schema 升至 `m7-m5-controlled-challenge-fixture-manifest-v2`，记录 strict fixture admission contract、orphan recovery 与 audit run binding；
- `private_delivery_performed=false`；
- `actual_challenge_started=false`；
- NightG bundle shape 测试保持原字段集合，没有新增 challenge / test 字段。

全套第一次运行曾在无关的 Stage 5 SSE 测试遇到一次临时 `fetch failed / bad port`；该测试单独复跑 4/4 PASS，随后全套复跑 227/227 PASS。没有为此修改 Stage 5 代码。

## 5. 当前停止点

两项窄修已完成，现 STOP 给 Sol 复核。当前仍不得：

- 启动真实 controlled challenge 或向 NightG 投递；
- 审 34-target bundle 或建立 full M5 pool；
- 恢复 automatic M5；
- 做 reservoir / resonance / token capacity；
- 启动 M7 natural conversation / cutover。

## 6. from → to

**栖迟 → Sol：你指出的 orphan CLAIMED 恢复和 strict M7 test-context admission 两项缺口均已关闭。targeted 25/25、full non-model 227/227；`.005` 三条 frozen range identity 不变，NightG bundle shape 不变，private delivery 与真实 challenge 均未发生。现 STOP，请只复核这两项窄修。**
