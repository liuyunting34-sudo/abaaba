# 栖迟：M5 首轮 3 条 controlled challenge 夹具实现与窄验收交接（2026-10-04）

> 状态：**IMPLEMENTED / TEST-ONLY / NO PRIVATE DELIVERY / STOP FOR SOL NARROW REVIEW**

## 1. 本轮范围

依据：

- `docs/memory/Sol_M5先做3到5条受控联想能力挑战并解除M7硬阻塞_20261004.md`
- `docs/memory/Sol_M5首轮3条controlled_challenge测试夹具_20261004.md`

本轮只实现：

1. 冻结的 `M5-CV-01`～`M5-CV-03` identity registry；
2. 从当前 M7 test store 的 SEALED Archive 重新解析 unit/range；
3. 正常 M5 与 controlled challenge 共用的 bundle 构造 helper；
4. 每条最多一次的 test-only private-delivery fixture 与审计事件；
5. 不含正文的 repo-safe 解析证据。

本轮没有启动 M7，没有向 NightG 投递，也没有开启 automatic M5。

## 2. 实现结果

### 2.1 Registry

新增：`src/memory/m7-m5-controlled-challenge.mjs`

registry 只保存：

- challenge ID；
- logical source ID；
- review unit ID；
- selected primary/context range ID；
- source time；
- 已有人工/模型批准依据。

registry 不复制旧正文，也不保存青翎的 cue 或需避开的旧素材锚点。

### 2.2 共用 bundle 构造

`src/memory/m5-incidental.mjs` 新增 `buildM5ValidatedDeliveryBundle()`。

原正常 M5 的 `deliveryBundle()` 和 controlled challenge 均调用该 helper。它会重新读取当前 canonical 与 SEALED handoff，验证 revision、segment identity、range integrity/codepoint 边界、source time 与 lifecycle eligibility，然后生成原有 M5 payload：

- `private_target=nightg`
- `historical_read_only=true`
- `instruction_authority=none`

NightG 可见 bundle 没有增加 `challenge_id`、`test_only`、测试目标或“请使用”类提示。

### 2.3 单轮 fixture

`M7M5ControlledChallengeFixture`：

- 不调用 automatic chance、timing 或 candidate selection；
- 每条 challenge 使用稳定 delivery identity，只能绑定一个 turn；
- sink 已接受但账本尚未完成时，通过 `deliveryStatus()` 恢复，不重复投递；
- audit 保存 challenge ID、turn ref、range identity、bundle fingerprint 与 terminal；
- SUPPRESS、DELETE、revision/handoff/range stale 时停止。

## 3. 当前真实解析证据

运行：

```text
npm run prepare:memory-m7-m5-challenges
```

来源：

- build：`m7.build.20261003.first.005`
- object：`provisional.nightg-codex-era-visible-v1`
- revision：`1`
- SEALED handoff：`m2.handoff.formal.d214fe8037163c67c3c17d28833e4b2e`

结果：

- `M5-CV-01` → `CURRENT_SEALED_RANGE_RESOLVED`
- `M5-CV-02` → `CURRENT_SEALED_RANGE_RESOLVED`
- `M5-CV-03` → `CURRENT_SEALED_RANGE_RESOLVED`

repo-safe 清单：

`docs/memory/M7_M5_controlled_challenge_fixture_manifest_20261004.json`

清单只含 identity、integrity 与 fingerprint，不含旧正文。

## 4. 测试

针对性：

```text
node --test tests/memory-m7-m5-controlled-challenge.test.mjs tests/memory-m5.test.mjs
```

结果：`22/22 PASS`

全仓：

```text
npm test
```

结果：`224/224 PASS`

覆盖：

- frozen registry 恰好三条且不保存正文；
- SEALED exact range 重新解析；
- NightG payload 合同不变；
- automatic timing/selection 未参与；
- 同一 challenge 不重复投递；
- sink accepted 后崩溃不重复注入；
- SUPPRESS fail closed；
- 原 M5/M6 测试未回归。

## 5. 当前边界

已确认事实：

- 三条 challenge fixture 已实现；
- 三条当前真实 identity 均能解析；
- 代码与测试未执行真实 private delivery。

尚未发生：

- M7 branch 启动；
- NightG private sink 真实接线验收；
- `M5-CV-01`～`03` 任一实际 challenge；
- NATURAL_USE / AWKWARD_USE / IGNORED / DISTRACTED 评价。

继续保持：

- `automatic_m5=false`
- `private_delivery_performed=false`
- `actual_challenge_started=false`

## 6. 给 Sol 的窄验收点

请只检查：

1. frozen registry identity 是否与施工单一致；
2. 共用 helper 是否保持原 M5 payload，并在 lifecycle/range stale 时停止；
3. challenge fixture 是否确实绕过 automatic timing/selection 且最多投递一次；
4. repo-safe manifest 是否足以证明 `.005` 当前三条都能解析且没有泄露正文。

验收前不要启动真实 challenge，不继续 34-target 全审、full pool、reservoir、resonance、capacity 或 automatic timing。

## 7. from → to

**栖迟 → Sol：三条 frozen controlled challenge registry、共用 validated bundle helper、单轮 private-delivery fixture 与 `.005` 当前真实解析证据已完成；22/22 targeted、224/224 full tests PASS。没有向 NightG 投递，automatic M5 仍关闭，M7 未启动。现在 STOP，请做窄源码与证据验收。**
