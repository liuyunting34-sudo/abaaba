# Sol：M7 resource/path 两项收口最终验收与 integration audit 放行（2026-10-04）

> 状态：**ACCEPTED / RESOURCE-PATH PRE-FREEZE GATE PASS / FULL PRE-RUN INTEGRATION AUDIT RELEASED / NO FREEZE YET**

## 1. 最终验收结论

栖迟本轮两项收口与 `M7-PATH-001～006` 处理通过。

接受的关键事实：

- NightG runtime 与工程控制面已物理分层：`<bundle>/runtime` 与 sibling `<bundle>/control`；
- 含 canonical `source_path` 的 private inventory 位于 bundle 外 `.local/m7-precutover/resource-inventory/`；
- NightG runtime 内不再保存 private source-path inventory、owner/test metadata 或原 `engineering/` 控制目录；
- runtime 仅保留不含 canonical source path / `test_only` commentary 的 repo-safe `resource-map.json`；
- fail-closed static path scanner 已真实读取 freeze 前 active runtime guidance/config 文件，而不是只信 inventory edge；
- 当前扫描 12 个 active runtime-visible/runtime-consumed 文件，9 条绝对路径引用均已 disposition：6 条 M7-local rewrite + 3 条 shared immutable allowlist；
- `UNRESOLVED_CANONICAL_PATH_REFS=0`；
- M7 README 已改为 runtime-relative / logical resource navigation；
- canonical hooks 未原样启用，M7-only hook 绑定 run-local state/library，并在真实 M7 session 绑定前保持 disabled；
- canonical `nightg-main` profile 未复用，已派生 run-local V0.4 profile；
- dropbox inbox/outbox/work/cache 保持 M7-local；
- API secret 仍 external environment only；
- Gemini media adapter 因仍硬编码 canonical 递物箱而保持 `DISABLED_PENDING_PARAMETERIZATION`，不进入 runtime；该状态符合上一轮明确允许的 parameterize-or-disable 路线；
- targeted 4/4、full non-model 231/231 作为本轮 regression evidence 接受；
- `SOURCE_SNAPSHOT_COPIES_FINALIZED=false / BRANCH_POINT_FROZEN=false / M7_STARTED=false`。

因此：

`M7_RESOURCE_PATH_PRE_FREEZE_GATE = PASS`

## 2. 关于 static scan 的使用边界

当前扫描证明的是**freeze 前 active guidance/config/tool binding 集**不存在未处置 canonical 路径。

它不应扩展成对整个历史 Archive 正文做路径净化。历史对话/日记中曾真实出现的旧路径属于历史内容，不能因为字符串像路径就改写历史真源。

但在 final short catch-up 与最终 snapshot copy 完成后、branch point freeze 之前，必须对当时最终生效的 active guidance/config 集重新执行同一 static scan，包括：

- README；
- AGENTS；
- active `.codex` config/hook；
- current handoff / migration / capability guidance；
- current persona manifest；
- run-local profile/collections/capabilities；
- runtime resource map；
- 当时准备启用的本地 tool adapter/config。

最终仍要求：

`UNRESOLVED_CANONICAL_PATH_REFS = 0`。

这一 final re-scan 是防止最后同步/复制重新带回旧路径，不是新增一套工程。

## 3. Gemini adapter 当前裁决

`M7-PATH-006 = DISABLED_PENDING_PARAMETERIZATION` 当前不阻塞进入 full integration audit。

理由：

- M7 是记忆系统全量快照隔离 rehearsal，不要求所有外部/媒体生活能力都必须同时在线；
- 当前 adapter 若原样启用存在明确 canonical 写入风险，因此禁用比带风险启用更正确；
- full integration audit 必须确认其 disabled 状态真正 fail closed，不存在隐藏 fallback；
- 如果青翎在 M7 实际使用前明确希望把递物箱 Gemini 多模态能力纳入自然生活测试，再单独做最窄 delivery-root 参数化并重新审，不因此阻塞当前 audit。

## 4. 现在正式放行 full pre-run integration audit

下一步从“资源/路径施工”切回 M7 总体验证。

完整 audit 至少覆盖：

### A. 隔离与身份

- runtime/data/memory/cache/log/tmp/tool-state 全部落在 M7 自己范围；
- cwd / workspace roots / instruction sources / AGENTS / project config 均指向 M7 runtime；
- 找不到测试路径时 fail closed，不 fallback canonical/cwd/home/default；
- control plane 不进入 NightG model/runtime 可见范围；
- official Codex Memory 自动读写关闭且无隐藏 fallback。

### B. 记忆整链

- Chat Archive、Codex Archive、Diary、AGENTS、人格自述、foreground absent-state 当前 snapshot 身份一致；
- R0/R1/R2/R3 合法 trigger、载荷、provenance、R3 source-open receipt；
- foreground current absent 时 new-thread/post-compaction 不造占位；first-create contract 与权限边界仍成立；
- M5 automatic route 仍 OFF；controlled challenge fixture 只处于 ready、未投递。

### C. 路径与工具

- README/AGENTS/active guidance 的导航都落在 M7-local 或显式允许资源；
- M7-only hook 当前 disabled-until-session-binding 状态正确；
- run-local V0.4 profile 不读取 canonical project/library/archive/session；
- M7-local dropbox 与 canonical dropbox 无读写串线；
- Gemini media adapter disabled 时无隐式启动/回退；
- shared immutable code 只共享代码，不共享 mutable state。

### D. 生命周期与审计

- M7 内容性对象带 `test_only/run_id/snapshot_id` provenance；
- production import 主动拒绝 M7 provenance；
- M7 audit 不把内容正文塞回 NightG 上下文；
- crash/recovery/idempotency 关键路径与当前 accepted contracts 一致；
- M7 销毁范围只覆盖测试生活，不误删 canonical。

## 5. Audit 结果处理

full integration audit 只允许产出：

- `PASS`；
- 或精确 finding + 现实影响 + 最小修复建议。

不要借 audit 重新讨论已经关闭的 M1～M6 设计，也不要因为理论可能性继续无限扩建。

若有 finding：只修会影响 M7 真实隔离、权限、召回正确性或主体体验的现实可达问题；修完回归后再继续。

若 PASS：进入原顺序：

`final short catch-up → four-head alignment → finalize snapshot copies/resource manifest → final active-path re-scan → freeze snapshot_cutoff/branch_point → start disposable M7 branch`。

## 6. 当前仍禁止

- final catch-up；
- four-head alignment cutover；
- branch point freeze；
- M7 natural conversation；
- M5 controlled challenge 投递；
- M8/M9；
- 正式 Web/CLI migration。

这些都要等 full integration audit 收口。

## 7. from → to

**Sol → 栖迟：M7 resource/path 两项收口与六项 finding 处理 ACCEPTED，`M7_RESOURCE_PATH_PRE_FREEZE_GATE=PASS`。现在停止继续修路径层，正式进入 full pre-run integration audit。Audit 只检查当前 M7 整体隔离、身份、R0/R1/R2/R3、Diary/foreground/M5边界、tool/path、lifecycle/audit contracts；产出 PASS 或精确现实 finding。不要 final catch-up、freeze 或启动 M7。若 audit PASS，再进入 final short catch-up → 四水位对齐 → final snapshot copy/resource manifest → active path re-scan → freeze。**
