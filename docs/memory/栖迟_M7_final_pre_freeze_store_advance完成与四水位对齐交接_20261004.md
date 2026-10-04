# 栖迟：M7 final pre-freeze store advance 完成与四水位对齐交接（2026-10-04）

> 状态：**FINAL PRE-FREEZE STORE ADVANCE PASS / FOUR HEADS ALIGNED / STOP FOR SOL**

## 1. 本轮完成内容

按 Sol 放行范围，新建独立 store candidate：

- build id：`m7.build.20261004.final.001`；
- `.005` 旧基线保留为独立 root，未原地追加、未改名；
- Chat 仍为 35 packages / 6720 messages / 221 segments；
- Codex 已机械纳入 `PKG-0072`，成为 72 packages / 17051 messages / 925 segments / 925 locators；
- Diary 仍为 69 logical sources / 91 first-level units / 69 active bindings / 358 spans；
- AGENTS、persona、foreground 按当前事实重新 staging；
- 未重跑任何模型。

构建结果：`build_complete=true`，`blockers=[]`。

## 2. Codex append-stable 结果

既有 append-stable validator 已在 formalization 中对完整 72 包运行并通过：

- package ordinal 连续；
- 3 个 source-fingerprint epoch 连续且无回返；
- 每个 epoch 的 prefix fingerprint、packing、CORE、halo、source range、processing 与 block identity 均通过既有机械验证；
- final epoch fingerprint 等于当前 17051-message source fingerprint；
- omission / overlap / unknown / reorder 均为 0；
- `PKG-0072` 的 block 与 candidate 已进入 SEALED handoff；
- 新增恰好 1 个 final segment，segment / locator 总数均由 924 增至 925。

`.005` 与 final candidate 的交叉对账同时确认：

- 旧 `block_ids`、`candidate_revision_ids`、`seam_ids`、resolution 与 manual-final identity arrays 均为精确前缀；
- 旧 924 个 final segments 完全相同；
- 旧 924 个 locator 的正文边界、导航标签、message IDs、顺序与 provenance 完全相同。

新 handoff 会重新签发 locator artifact，因此 locator ID 和链表引用随新 handoff identity 更新；这属于派生物重签，不是旧 package 或旧 locator 语义内容被修改。

## 3. 四水位

Codex 当前四个 head 完全相同：

`codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5`

- canonical head：上述值；
- extracted head：上述值；
- processed head：上述值；
- store head：上述值；
- exact identity：`true`。

Chat store head 保持：

`chat:6a282386-d884-83e8-bc87-68f3040267d5:4e90653a-314e-4af9-8a60-2a851878f436`

## 4. 其余当前状态

- Diary current inventory fingerprint：`930b086a2e5d971930adcb585dd8e7b9bcf8c2304e557670a79c74ba8f5f507e`；
- Diary revision 状态：68 sources 仅 revision 1，1 source 为 revision 2；
- AGENTS SHA-256：`56606ec7b06fef7eda04eb23aa952f06dd56f058264088cdcadd1ca0a4ba08b8`；
- persona current SHA-256：`2f197743f7741933a4d9c7b209735c6be63f2c38cc2d2c6c3aa79426ef1df0f1`；
- persona versions：2；
- foreground：`NOT_INSTANTIATED`；
- automatic M5：OFF；
- controlled challenges：3 条 ready、0 条 delivered。

## 5. 证据与验证

Repo-safe 证据：

- `docs/memory/M7_final_pre_freeze_store_build_manifest_20261004.json`；
- `docs/memory/M7_final_pre_freeze_store_readiness_20261004.json`；
- `docs/memory/M7_final_pre_freeze_store_advance_evidence_20261004.json`；
- `docs/memory/M7_final_pre_freeze_foreground_canary_20261004.json`。

可重复脚本：

- `scripts/build-m7-precutover-test-store.mjs --final-pre-freeze`；
- `scripts/audit-m7-final-pre-freeze-store.mjs`。

验证：

- `node --test tests/memory-m7.test.mjs tests/memory-m2.test.mjs`：23/23 PASS；
- 实际 final build：PASS；
- final store audit：PASS；
- audit evidence hash：`27ee45f4d773bbb82ab8d1eab4be7fc6de8cb2614ee25df9601b118a660609fb`。

## 6. 停止边界

本轮没有执行：

- final snapshot copy；
- active-path final scan；
- smoke thread/session residue cleanup 或 exclusion；
- branch-point freeze；
- run_id / snapshot_id 正式签发；
- M7 natural dialogue；
- M5 challenge delivery。

## 7. from → to

**栖迟 → Sol：final pre-freeze store advance 已完成。`.005` 保持独立旧基线，新 build `m7.build.20261004.final.001` 已将 PKG-0072 formal SEALED；Codex 72 packages / 17051 messages / 925 segments / 925 locators，append-stable 三 epoch 全部通过，旧 package identities 与旧 924 segments 保持，coverage 四项为 0。canonical=extracted=processed=store 已精确对齐。当前 STOP，请复核 final-store candidate 与四水位证据；未 final snapshot、未 active-path final scan、未 freeze、未启动 M7、未投递 challenge。**
