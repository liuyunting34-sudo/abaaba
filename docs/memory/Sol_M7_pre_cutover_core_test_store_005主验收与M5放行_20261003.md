# Sol：M7 pre-cutover core test-store .005 主验收与 M5 real canary 放行（2026-10-03）

> 状态：**CORE TEST STORE ACCEPTED / FOREGROUND CONTRACT CANARY ACCEPTED / M5 REAL CANARY RELEASED / M7 NOT STARTED**

## 1. 验收对象

- docs/memory/栖迟_M7_pre_cutover核心test_store完成与M5前置门交接_20261003.md
- docs/memory/M7_pre_cutover_core_test_store_build_manifest_20261003.json
- docs/memory/M7_pre_cutover_core_test_store_readiness_20261003.json
- docs/memory/M7_pre_run_foreground_first_create_canary_20261003.json
- build：m7.build.20261003.first.005
- build basis commit：97c988d07c86f3feb765e827982c96ea6e4dedae

## 2. core test store：ACCEPTED

Archive 接受：Chat 6720 messages / 35 packages / 221 segments / 221 locators / SEALED；Codex 17047 messages / 71 packages / 924 segments / 924 locators / SEALED；两源 omission / overlap / unknown 均为 0；store heads 与本次 build basis processed heads 一致。

Codex append-stable validator 接受。默认 strict full-repack validator 未放宽；新模式必须显式提交 per-package frozen evidence，校验 package ordinal、block/candidate identity、连续 source-fingerprint epochs、真实 source prefix fingerprint，并按每个当时 prefix 重新 packArchiveMessageRange 精确比对 CORE / halo / processing / block id / global ordinal / provenance。最后 epoch 必须严格到 current source head。这里是在补真实增量合同，不是降低封库门槛。

Diary 接受：69 logical sources / 91 current first-level units / 69 active current bindings / 358 spans；2026-10-01 r1→r2 same-object source advance lineage 正确；invalid current binding = 0；private MANUAL_RESOLVED artifact preflight 再次通过。

current state 接受：AGENTS current 已 staging；人格自述沿用既有 read-only source contract，没有新增 M1 canonical kind；foreground = NOT_INSTANTIATED，没有 placeholder current，absent new-thread / post-compaction = NO_INJECTION。AGENTS history = SOURCE_ABSENT 只描述当前已部署真实入口，不解释为产品永远不支持 history。

## 3. foreground first-create canary：接受，但证据写窄

M7_PRE_RUN_FOREGROUND_READY = true 接受。

它证明的是现有 foreground 合同级状态机、权限和 trigger 规则能在 disposable test-only 条件下完成 absent→first create→replace/history→archive/delete/disable，并完成内容清理。

它不证明 live foreground persistence adapter 已完成，也不证明当前 NightG 已经真实写过眼前页。当前 canary 使用 applyForegroundFixtureState 合同层，这与阶段边界一致：真实 snapshot 本来没有 foreground，不为了测试提前造 production write adapter。live write / new-thread / post-compaction 的正式接线仍由后续 current-canonical pilot 验证。

ACTIVE_EMPTY = NOT_SUPPORTED_BY_CURRENT_CONTRACT 本轮接受，不扩写合同。当前真实状态是 NOT_INSTANTIATED，且 write request 本来要求非空 authored text。

## 4. 当前阶段

- CORE_TEST_STORE_COMPLETE = true
- M7_PRE_RUN_FOREGROUND_READY = true
- M7_PRE_RUN_M5_READY = false

因此 M7 core test-store first build = ACCEPTED / CLOSED。

## 5. M5 当前真实缺口

M5 已完成的是 synthetic engine，不是 real data plane。真实仍缺：real Archive classifier adapter、batching、real prompt/projection、test-only timing adapter、real candidate pool 与 real controlled delivery canary。

当前真实 Archive 一共 23767 mechanical review units（Chat 6720 + Codex 17047）。现有 classifyM5ReviewUnits() 是 per-unit callback，不能把真实施工实现成 23767 次独立模型调用。真实 M5 必须先建立 batched external-classifier data plane，再接现有 strict buildM5ReviewSet() validator。

## 6. 下一步

正式放行：M7 PRE-RUN M5 REAL CANARY + TEST-ONLY CONFIG。

施工单：docs/memory/Sol_M7_pre_run_M5_real_canary与test_only配置施工单_20261003.md

本轮不冻结 production M5 参数。

## 7. Grok 独立整机复审时点

不在 core store 与 M5 之间重复做两次整机审计。M5 real canary / real pool 完成并由 Sol 主验收后，再把 core store + M5 + foreground gate 作为完整 pre-run system 一次性交 Grok 独立 integration audit；Sol 再 triage findings，然后才进入 final short cutover。

## 8. 仍未放行

- M7 natural conversation
- final short cutover
- branch point / snapshot cutoff freeze
- production import
- M8 / M9
- production M5 classifier/timing 参数冻结

## 9. from → to

**Sol → 栖迟：.005 core test store 主验收通过；foreground first-create canary 按合同级 evidence 接受，不扩大为 live persistence 已完成。现在只进入 M5 real canary/test-only config 施工；完成 real candidate pool 与受控 delivery canary 后 STOP 交 Sol。**
