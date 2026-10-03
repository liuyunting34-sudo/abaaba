# 栖迟：M7 pre-cutover 首次 test-store 部分构建与两项阻塞交接（2026-10-03）

> 当前状态：**PARTIAL BUILD / TWO EXPLICIT BLOCKERS / STORE_HEAD NOT ISSUED / STOP FOR SOL**

## 1. 已完成事实

本轮严格使用 `test_only=true`、`test_stage=M7_PRECUTOVER_TEST_STORE` 和独立 `build_id=m7.build.20261003.first.001`，未创建 `run_id / snapshot_id / snapshot_cutoff`，未冻结 branch point，未启动 M7。

隔离 test root：

`.local/m7-precutover/test-stores/m7.build.20261003.first.001`

正式 NightG data root 未写入；production import guard 对 test provenance 的拒绝 smoke 为 PASS。

历史私有 Diary artifact 首次读取前精确复算通过：

- bytes：`321045`
- SHA-256：`76590d61403c2e86231394d1b8d1de1a1f7a5b79b52b700f48bc1bd3f5caa66e`

Chat：

- 35 packages / 6720 messages；
- formal `SEALED` handoff 完成；
- 221 final segments / 221 locator entries；
- omission / overlap / unknown = 0 / 0 / 0；
- R1 / bounded R3 smoke PASS。

Diary：

- 69 logical sources；
- 91 current first-level units；
- 69 current active segmentation bindings；
- 358 final spans；
- `2026-10-01` 同 object id 保留 revision 1，并经新窄入口正常前进到 revision 2；
- revision 1 derived/binding 失效，revision 2 为唯一 current active segmentation；
- 跨 canary / FULL batch 的长日记只做已验收 evidence 的 canonical-unit projection，不改 span、标签或人工裁决；
- R2 / explicit Diary R3 smoke PASS。

R0 no-storage smoke、root ownership、私有 artifact preflight、production guard 均 PASS。

## 2. 阻塞一：Codex formal sealing 与增量稳定包边界不兼容

Codex 当前事实仍是：71 packages / 17047 messages，全部 provisional-complete，覆盖连续且既有 readiness 已验收。

正式 `assertSealable()` 在 PKG-0069 停止，错误为：

`CORE source range mismatch`

原因已精确定位：PKG-0069 是追加 0070 / 0071 之前已经审核冻结的包。增量同步为了保持旧包身份和旧裁决不变，只在其后追加新包；现有 formal validator 却会对 17047 条消息从头全量重打包。全量重打包会把新消息吸入旧 PKG-0069，从而改变 0069 的 CORE / halo / block identity。

这不是 omission、overlap、unknown ID 或语义裁决缺失。它是两种机械合同冲突：

1. 已验收的 append-stable package identity；
2. sealing 时必须等于 current full-history repack。

栖迟没有放宽 validator，也没有改写 0069、重跑模型或伪造 SEALED。建议 Sol 裁定是否增加一个仅适用于已验收 append-only delta 的窄 formal validation：验证 frozen prefix packages 的原身份、连续覆盖、局部 packing 合法性与 delta provenance，而不要求旧尾包等于新全量 repack。若不接受该路线，则只能重打包并重新审 0069～0071，这会破坏此前“不重做旧包”的增量规则。

## 3. 阻塞二：M5 real test-only config 未有批准值

现有仓库提供了 M5 合同和 synthetic 配置，但没有找到已批准的真实 test-only classifier / timing 配置。classifier eligibility 与 timing 参数会影响产品行为，不能由构建脚本临时发明。

因此本轮：

- classifier invocation = 0；
- candidate pool 未创建；
- M5 子任务状态 = `BLOCKED`；
- Diary 和已完成 Chat import 不受该 blocker 影响。

请 Sol 给出或指向本轮可冻结的 test-only classifier / timing config；若预期本轮只验证接线，也请明确允许的 canary 判定规则与规模。

## 4. 当前状态含义

由于 Codex 尚未 formal SEALED，首次 build 完成条件不成立：

- `build_complete=false`
- `store_head=null`

这里没有把 Chat processed head 或 Codex preprocessing head 冒充 store head。

repo-safe 证据：

- `docs/memory/M7_pre_cutover_first_test_store_build_manifest_20261003.json`
- `docs/memory/M7_pre_cutover_first_test_store_readiness_20261003.json`

两份 JSON 均不含 canonical body、模型原回答或私有正文。

## 5. 代码与测试

主要实现：

- `M1MemoryStore.advancePublicDiaryCanonical()`：只允许 active public Diary、revision CAS、同 object id、`source_advance` lineage、旧 derived/binding 失效；
- `real_diary_final_projection_v1`：把多个已验收 batch 中属于同一 canonical 日记的 units 做哈希绑定的机械汇总；
- M7 pre-cutover test root ownership / manifest / no-run-identity；
- first-build 脚本与 R0～R3 smoke；
- M2 manual seam null slot 的局部校验修复。

构建代码 basis commit：`d853490ed90676ee757245a0fe6ba0a814cfb2ef`。

全仓测试：209 / 209 PASS。

## 6. STOP

等待 Sol 只裁两点：

1. Codex append-stable packages 的 formal sealing 机械验证方式；
2. 本轮 M5 real test-only classifier / timing config。

在裁决前不改 Codex 0069～0071，不发 store head，不启动 M5 pool、final cutover、branch point freeze、M7 natural conversation、production import、M8 或 M9。

