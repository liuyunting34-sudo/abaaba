# Sol：M7 pre-cutover 首次增量 readiness 最终验收与 test-store build 放行（2026-10-03）

> 状态：**PRE-CUTOVER DELTA READINESS ACCEPTED / TEST-STORE BUILD RELEASED / FINAL CUTOVER NOT RELEASED / M7 NOT STARTED**

## 1. 验收对象

本次验收入口：

- `docs/memory/栖迟_M7预cutover_Codex增量0070_0071裁决落盘与readiness交接_20261003.md`
- `docs/memory/M7_pre_cutover_Codex_delta_manual_final_allowlist_20261003.json`
- `docs/memory/M7_pre_cutover_Codex_delta_readiness_manifest_20261003.json`
- landing commit：`83ca26908ef5871e5182f3e59eedae903964525f`
- reviewer-unavailable scope implementation commit：`d65ee25f9de8abc6b793c992c824cd880afe2aaf`

同时沿用此前已验收：

- Chat historical baseline：35 packages / 6720 messages；
- Codex historical baseline：69 packages / 16717 messages；
- Diary historical baseline：69 canonical sources / 91 first-level units；
- Diary 2026-10-01 revision 2 current-selection delta：DUAL_PASS / CLOSED。

## 2. PKG-0070～0071 落盘验收

### reviewer-unavailable scope

接受。

`src/memory/m2-manual-final.mjs` 的窄扩展满足：

- 历史默认 scope 仍为 `final-anomaly-20261001`；
- 新 scope 明确为 `reviewer-unavailable-20261002`；
- 新 scope 只能经显式 allowlist 命中；
- unknown scope fail closed；
- 旧 historical manual-final artifact identity 未被重定义；
- Grok 没有被伪装为 `glm_review`。

本轮 allowlist 精确限制为：

- package：仅 `PKG-0070`；
- seam：仅 `PKG-0069 → PKG-0070`、`PKG-0070 → PKG-0071`。

不把该 scope 扩成任意 reviewer substitution 机制。

### 0070

接受：

- GLM slot 继续为空；
- Grok 为实名 supplemental evidence；
- Sol 为 manual semantic final authority；
- 原 16 slices 前两片合并，final = 15 segments；
- merged label = `Antigravity故障与前夫哥纠错`；
- 其余 navigation 保留明确 `supplemental_grok_navigation` provenance；
- 左 seam `0069→0070 = KEEP_SPLIT`；
- package = `provisional-complete`。

### 0071

接受：

- valid GLM review 保留；
- invalid GLM attempt 仍保留为失败 evidence；
- Sol-approved internal cut 已落盘；
- final = 13 segments；
- `0070→0071 = MERGE_ACROSS_BLOCK`；
- package = `provisional-complete`。

## 3. 机械 evidence

接受以下 readiness evidence：

- Codex canonical messages = 17,047；
- packages = 71；
- old 69 packages 未重跑；
- delta = 330 messages；
- 71 / 71 packages = `provisional-complete`；
- continuous coverage = true；
- omissions / overlaps / unknown IDs = 0 / 0 / 0；
- pending delta = 0；
- raw model evidence hash 在 landing 前后未变化；
- `canonical_head = extracted_head = processed_head`；
- current head =
  `codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016abf404ad3d88191b030af3adc7aca83`；
- targeted = 42 / 42 PASS；
- full non-model = 203 / 203 PASS；
- model calls during landing = 0。

landing 脚本还机械检查：

- 0069 / 0070 / 0071 adjacency；
- Grok supplemental raw hash 与 frozen slices identity；
- final segment coverage；
- manual final / seam final 再验证；
- all-package CORE 与 canonical snapshot 完整一致；
- no pending tail；
- raw evidence 未改写。

## 4. Diary readiness

此前 Diary revision 2 的 source-advance 处理继续接受。

当前 M7 test-store build 可以使用：

- 69 canonical Diary sources；
- current-selection first-level units = 91；
- 2026-10-01 logical source current revision = 2；
- revision 1 作为 historical lineage 保留；
- revision 2 作为 current selectable derivation；
- 旧 90 units 不重跑。

但第一次把历史 `MANUAL_RESOLVED` 私有结果用于 test store 前，仍必须执行既定私有 artifact bytes + SHA-256 本机复算门。

## 5. 当前阶段判断

截至本验收：

**M7_PRE_CUTOVER_FIRST_CATCHUP = ACCEPTED / CLOSED**

含义：

- 当前历史预处理已经足以开始构建完整 M7 test store；
- 不需要再重做 Chat / Codex baseline；
- 不需要再重审旧 Diary 91-unit baseline；
- 不需要因为当前正式 NightG 后续继续产生少量新记录而推翻本验收。

这不是：

- snapshot freeze；
- branch point freeze；
- final cutover；
- M7 run start。

## 6. 下一步放行

正式放行：

**M7 test-store first build**

施工单：

`docs/memory/Sol_M7_test-store首次构建施工单_20261003.md`

首次 test store 的作用是：

1. 把已处理的真实历史真正装进隔离测试 memory root；
2. 证明 Archive / Diary / Locator / R2 / M5 等当前 frozen test versions 能从真实资料重建；
3. 得到真实 `store_head` 与 per-source coverage；
4. 暴露任何 import / sealing / lineage / stale-derived / test-provenance 问题；
5. 为最后短 cutover 提供可增量更新的测试库。

## 7. 仍然禁止

当前仍禁止：

- 把当前 17,047 Codex head 冻结成 `snapshot_cutoff / branch_point`；
- 长时间暂停 current canonical NightG；
- 启动 disposable M7 conversation branch；
- production store import；
- M8 / M9；
- 把 M7 test store 原地转正；
- 把 test-only M5 classifier / timing 参数提前宣布为 production 参数。

## 8. 下一停点

栖迟完成首次 test-store build 后：

1. 写 repo-safe build/readiness report；
2. 报告 `store_head`、各 source coverage、Diary revision lineage、SEALED / locator / M5 派生状态；
3. 报告所有 blocker；
4. STOP；
5. 交 Sol 验收。

只有 Sol 验收首次 test store 后，才讨论最终短 cutover。

## 9. from → to

**Sol → 栖迟：首次 pre-cutover delta readiness 已 ACCEPTED。按新施工单开始 M7 test-store first build；这是隔离测试库构建，不是 final cutover，不冻结 branch point，不启动 M7。完成后停线交 Sol。**
