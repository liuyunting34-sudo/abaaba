# 栖迟：full-stack M7 readiness 三项返修与真实 runtime 补证

> 日期：2026-10-06  
> 工作分支：`qichi/full-stack-m7-readiness-20261006`  
> 状态：**RUNTIME REPAIR IMPLEMENTED / REAL BODY-FREE SMOKE PASS / SOL RE-REVIEW PENDING**  
> 施工依据：`docs/full-stack-m7/Sol_full_stack_M7_readiness正式代码复核_20261006.md`，main review head `4dd5cdf`。  
> 当前实现提交：以固定入口 `docs/CURRENT_HANDOFF.md` 的实现提交为准。

## 1. 当前结论

三个 finding 的最小返修已实现，并取得真实 app-server 的 body-free smoke PASS。新旧两个后端进程、新旧两个 app-server 进程使用同一测试 run / thread / revision / epoch；第二进程从磁盘 reopen，恢复 provider 状态与 audit 去重后完成 teardown。

这是栖迟的实现与本机验证结果。Sol 尚未对本次返修复核或放行；旧 first-live M7 继续保持 parked。

本轮证据：`docs/full-stack-m7/full_stack_M7_runtime_repair_evidence_20261006.json`。

## 2. FS-M7-READINESS-001：真实 app-server 路径

`FullStackReadinessTransport` 继承实际 `AppServerTransport`，通过 `codex app-server --stdio` 启动本机 `codex-cli 0.160.0`。它是 full-stack composition 的默认真实 transport；原 synthetic dry-run 仍显式提供测试 transport，用于内部合同测试。

执行入口：`node scripts/run-full-stack-m7-runtime-smoke.mjs`。入口顺序启动两个独立 Node worker；worker 调用真实 `createApplication`，没有用自制 RPC handler 冒充 app-server。

成功 smoke 在专用 test-only roots 中实际完成：

- initialize、`config/read`、`thread/start`；
- `thread/inject_items` 注入一个 body-free eligible user context item；
- 一次极小 synthetic `turn/start`，收到真实 assistant delta 和 completed terminal；
- 第一 application / app-server 关闭并等待子进程 exit；
- 第二 backend process reopen，同一 thread 实际 `thread/resume` 与 `thread/read`；
- 重建 HTTP reconnect surface（未进行人工浏览器 UI 验收）；
- 实际 `thread/archive`，关闭 app-server 子进程并等待 exit，清理 owned roots，留下 receipt。

成功 smoke 只消耗一个 synthetic model turn；reopen 阶段没有发第二个 model turn。没有调用模型工具、私人历史或 canonical provider；普通附件与 dropbox 只验证 run-local 恢复，未据此宣称真实附件的模型理解质量通过。

## 3. FS-M7-READINESS-002：真实配置回证与 provider 语义

manifest 分开冻结：

| 字段 | 本次事实与依据 |
|---|---|
| `model.name` | `gpt-5.6-sol`，`thread/start` 和 reopen 后 `thread/resume` 返回 |
| `model.effort` | `medium`，同上 `reasoningEffort` 返回 |
| `model.provider` | `openai`，同上 `modelProvider` 与 `thread.modelProvider` 一致 |
| `runtime.transport` | `codex-app-server-stdio`，实际 transport/子进程身份；不充当 model provider |
| official Memory read | `config/read` 的 `memories.use_memories=false` |
| official Memory generation | `config/read` 的 `memories.generate_memories=false` |

每个 app-server 子进程通过 session CLI overrides 设置 exact model / effort / provider 与 Memory OFF，然后从真实 `config/read` 回读；每次 thread start / resume 再核对实际 model、effort、provider、cwd、runtime workspace roots、approval 与 sandbox。缺失或不一致即拒绝，首个 turn 必须等待 attestation 完成，且不能覆盖冻结 baseline。

`attestReadinessBundle` 现在明确标注 `LOCAL_COMPOSITION_ONLY / runtime_verified=false`；它不再把 profile 中的官方 Memory 声明写成 runtime 回证。原 synthetic dry-run 也显式标注只证明内部 composition。

canonical fallback/write-back=0 仍属于本地 composition 合同；本轮没有把它包装成 app-server effective config 字段。

协议依据采用本机生成 schema，并参考 [OpenAI 官方 app-server 文档](https://learn.chatgpt.com/docs/app-server) 的 thread 生命周期与 effective configuration route。

## 4. FS-M7-READINESS-003：磁盘 reopen、独立进程与 audit

`reopenReadinessBundle` 读取 owner + run-manifest，核对 owner root hash、run_id / revision / epoch、manifest hash、roots 与调用方的预期 run；不重新初始化或覆盖 owner root。

`reopenReadinessComposition` 从 run-local composition state 重建 eligible context、Archive/Diary synthetic adapters、foreground state、attachment index、dropbox index 和 audit。只有在创建时已经明确启用并持久化的 body-free synthetic provider 模式才可恢复 synthetic providers；外部 provider 模式仍要求调用方提供依赖。

audit init 验证既有 envelope 的 integrity 和 run identity，并从已有日志恢复 coverage keys。新进程对同一 `smoke.shared.coverage` 写第二个 subsystem envelope 时 `coverage_counted=false`，计数仍为一。

外部 thread/session identities 持久化在 owner root 下，真实 thread/start 返回后立即保存；reopen 更新当前 app-server session identity，并保留原 thread。teardown 可从保存的 ownership 继续；外部清理失败会保留本地 state 供 retry。

真实进程证据：backend PID `30384 -> 30412`；app-server PID `20532 -> 18732`；thread hash 两阶段一致 `69dc7e2b51ae40da8bae51537d3dd0ce0fc7713c6aa8ab2b120e2e9c30a959d3`；run `m7.readiness.b03f489b0803c899cff026bb`，revision=1 / epoch=1。

## 5. 测试、失败与回滚记录

最终相关窄测试：`19/19 PASS`。

- readiness/runtime/missing-dependency 三文件 `10/10`：真实配置字段缺失/不匹配拒绝、turn 前 attestation、独立 backend process reopen、provider 状态恢复、跨进程 audit 去重、owner/manifest mismatch、audit tamper fail closed，以及原 readiness 受影响合同。
- 直接受影响 transport reliability `9/9`：RPC close 与原 Web delivery/recovery 合同。

原 `185/185` 全量非模型基线没有重跑，未追加模型质量或私人历史 probe。

正式成功 smoke 前有两次 pre-turn 启动失败：第一次严格比较发现真实 `sandbox.writableRoots` 与预期列表不同；第二次仅补采事实定位同一差异。实际 app-server 的 workspaceWrite 将 cwd 隐式加入有效可写集合，因此返回的列表只列额外 roots。比较已改为 `cwd + writableRoots` 去重后的有效集合，并保持与 manifest 严格一致。两次失败均未发送 model turn，rollback 均为 PASS。

失败 receipts：`2c65664d91b59790ebd921be1e382fae73116ca1222c37036a29e5c380698383`、`6124b033b0aade5cf33aa245701aba554d440dfdde07e64b6ee3c992cf9bc393`。

成功 teardown receipt：`a25928ecf85b930f7895dd45ad8f8b32cfdc23ae8b69e5d81b0cc1cc41d8aaec`。本轮只清理自行创建的 body-free smoke roots；本地证据 JSON/receipts 留在 `runtime/full-stack-m7-real-smoke/`，当前 first-live M7 未被触碰。

## 6. 停点与下一步

栖迟停止扩大施工，交回 Sol 复核三个 finding 的实现与新证据。当前无已知本轮实现 blocker，正式复核/放行仍未完成。

继续保持：不 teardown current first-live M7、不移动旧 branch point、不读取或导入 NightG 完整私人正文、不建立真实 full-stack NightG thread、不创建真实新 snapshot/run、不启动新测试生活、不进入 M8/M9/M10/W10/W11、不为 `M7-LIVE-RECALL-001` 制造私人历史 probe。
