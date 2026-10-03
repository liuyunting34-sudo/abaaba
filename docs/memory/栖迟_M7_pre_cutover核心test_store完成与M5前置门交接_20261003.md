# 栖迟：M7 pre-cutover 核心 test-store 完成与 M5 前置门交接（2026-10-03）

> 状态：**CORE_TEST_STORE_COMPLETE / FOREGROUND FIRST-CREATE READY / M5 PRE-RUN NOT READY / STOP FOR SOL REVIEW**

## 1. 本轮依据

本轮按以下当前裁决施工：

- `docs/memory/Sol_M7_first_test_store部分构建复核与三项收口裁决_20261003.md`
- `docs/memory/Sol_M7眼前页真实缺席状态与首次创建路径补充裁决_20261003.md`

没有重跑 Gemini、GLM、Grok，没有改动已审核的 PKG-0069～0071，也没有启动 M5 classifier、M7 natural conversation、final cutover 或 production import。

## 2. 实现结果

### 2.1 Codex append-stable formal sealing

新增显式 append-stable epoch 校验模式；默认 `assertSealable()` 仍使用原 strict full-repack validator。

新模式逐项验证：

- package ordinal 连续；
- package evidence 与 block / candidate identity 绑定；
- 同一 source fingerprint 只能形成一个连续 epoch；
- 每个 epoch 的旧 snapshot fingerprint 与当时真实 source prefix 精确一致；
- fingerprint snapshot 规范化后必须逐条等于 canonical message；
- 每个 epoch 按当时 prefix 独立重建 packing；
- CORE、source range、halo、processing、block ID、global ordinal 与 provenance 精确匹配；
- 全部 epoch 对当前 source 无遗漏、重叠、未知 ID 或乱序；
- 最终 epoch fingerprint 等于当前完整 snapshot fingerprint。

因此旧 PKG-0001～0069 保持冻结，PKG-0070～0071 作为第二个 append epoch 验证通过。

### 2.2 current-state inventory 与 staging

只读盘点当前真实入口后：

- AGENTS：current 存在，已按现有 `agents_current` 合同写入 test store；SHA-256 `56606ec7b06fef7eda04eb23aa952f06dd56f058264088cdcadd1ca0a4ba08b8`；没有已部署的 AGENTS history 入口，history count = 0。
- 人格自述：沿用现有只读资料合同，不新增 M1 canonical kind；current 为 v2，共 2 个版本、1 个历史版本；current SHA-256 `2f197743f7741933a4d9c7b209735c6be63f2c38cc2d2c6c3aa79426ef1df0f1`。两个版本与 current manifest 已复制到 test-only runtime source。
- 眼前页：真实状态为 `NOT_INSTANTIATED`；没有创建 placeholder current，没有生成正文；new-thread / post-compaction 均为 `NO_INJECTION`。

公开证据只保留 identity、hash、计数和状态，不含上述正文与本机绝对来源路径。

### 2.3 foreground first-create transition canary

独立 disposable canary 已通过：

- absent 时 new-thread / post-compaction 不注入；
- NightG authored first create；
- new-thread / post-compaction / explicit-view 可注入，ordinary turn 不注入；
- replace 后旧 revision 进入 history；
- archive / delete / disable 后不注入；
- 青翎、classifier、background、summarizer 写入均拒绝；
- chat-derived 输入拒绝。

当前合同不支持正式空正文 current，因此 `ACTIVE_EMPTY` 记录为 `NOT_SUPPORTED_BY_CURRENT_CONTRACT`，没有扩写合同。

canary 内容根已完整删除，只保留无正文 PASS evidence；canary object/history 没有进入 `.005` core store。

## 3. 最终机械构建

- build ID：`m7.build.20261003.first.005`
- build basis commit：`97c988d07c86f3feb765e827982c96ea6e4dedae`
- isolated root：`.local/m7-precutover/test-stores/m7.build.20261003.first.005`
- `CORE_TEST_STORE_COMPLETE = true`
- `M7_PRE_RUN_FOREGROUND_READY = true`
- `M7_PRE_RUN_M5_READY = false`

Archive：

- Chat：6720 messages / 35 packages / 221 segments / 221 locators / `SEALED`
- Codex：17047 messages / 71 packages / 924 segments / 924 locators / `SEALED`
- omission / overlap / unknown = 0 / 0 / 0
- `store_heads.archive.chat = chat:6a282386-d884-83e8-bc87-68f3040267d5:4e90653a-314e-4af9-8a60-2a851878f436`
- `store_heads.archive.codex = codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abf404ad3d88191b030af3adc7aca83`

Diary：

- 69 logical sources
- 91 current first-level units
- 69 active segmentation bindings
- 358 spans
- 2026-10-01 同 object id 的 revision 1 → revision 2 正确
- invalid current binding = 0

Smokes：

- private artifact preflight PASS
- isolated root ownership PASS
- production import guard PASS
- R0 no-storage PASS
- Chat R1 / bounded R3 PASS
- Codex formal SEALED PASS
- Diary R2 / explicit R3 PASS
- AGENTS current staging PASS
- foreground absent no-injection PASS

全仓 non-model tests：`212/212 PASS`。

## 4. 失败构建的处理

`.002`～`.004` 是本轮只保留在 `.local` 的诊断构建：分别暴露 canonical identity 字段、fingerprint 计算域、store-head 字段名问题。没有把任何一个失败根原地升级，也没有把它们写成完成证据。最终状态只以 `.005` 为准。

## 5. 当前唯一未完成的 M7 pre-run gate

M5 仍保持：

- `status = NOT_RUN_PENDING_SEPARATE_CANARY`
- classifier invocations = 0
- candidate pool created = false

它不再阻塞 core store 与 store heads，但继续阻塞 M7 natural conversation。下一步等待 Sol 对 core first test store 主验收，并单独裁定 / 放行 real M5 canary 与 test-only config。

## 6. repo-safe evidence

- `docs/memory/M7_pre_cutover_core_test_store_build_manifest_20261003.json`
- `docs/memory/M7_pre_cutover_core_test_store_readiness_20261003.json`
- `docs/memory/M7_pre_run_foreground_first_create_canary_20261003.json`

三份 JSON 已通过解析与禁正文扫描，不含 canonical body、模型 raw output 或本机绝对来源路径。

## 7. STOP

本轮未放行：

- M5 real canary / candidate pool；
- M7 natural conversation；
- final cutover；
- branch point freeze；
- production import；
- M8 / M9。

**from → to：栖迟 → Sol：append-stable Codex formalization、真实 current-state inventory/staging、foreground absent smoke 与 first-create disposable canary 已完成；`.005` core test store 完整构建并签发 per-source heads，212/212 PASS。当前仅 `M7_PRE_RUN_M5_READY=false`，请先验收 core store，再单独裁 M5 real canary/config。**
