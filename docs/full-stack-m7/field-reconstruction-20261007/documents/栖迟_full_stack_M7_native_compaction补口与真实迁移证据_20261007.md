# 栖迟：full-stack M7 native compaction 补口与真实迁移证据

> 日期：2026-10-07  
> 工作分支：`qichi/full-stack-m7-readiness-20261006`  
> 状态：**NATIVE COMPACTION REPAIR VERIFIED / SOL FINAL RE-REVIEW PENDING**  
> 唯一施工依据：`docs/full-stack-m7/Sol_full_stack_M7_readiness二次复核_native_compaction补口_20261006.md`（main head `780a903`）。  
> 本轮只处理 FS-M7-READINESS-004；001/002/003 保持 Sol 的 CLOSED 结论。

## 1. 结论与权限

raw/UI 混型已修正，真实 body-free native checkpoint 已迁入 fresh destination thread，目标完成一个极小 synthetic turn，source/destination thread、app-server session 和 test-only owned roots 已完成 teardown。

这是栖迟的实现与本机验证结果，尚不等于 Sol 最终放行。current first-live M7 保持原样，未读取或导入 NightG 私人正文，未创建真实 full-stack snapshot/run 或测试生活。

证据：`docs/full-stack-m7/full_stack_M7_native_compaction_evidence_20261007.json`。

## 2. 最小代码变化

- `context-snapshot.mjs` 只把 raw `compaction` / `context_compaction` 计作 native compaction；app-server UI `contextCompaction` 明确拒绝。reasoning/tool runtime/developer 的既定排除规则保持。
- 本机 raw ResponseItem schema 允许 checkpoint id 缺省或 null。adapter 原样保留，不伪造 id；ordered IDs hash 对这些位置使用 null，payload hash 仍覆盖未改写的最终 eligible items。
- `composition.mjs` 的 descriptor 核对采用同样的 nullable ID 规则。
- 原 dry-run 的注入断言改为识别两个 raw 类型，UI lifecycle 通知仍使用 `contextCompaction`；没有重跑原 smoke。

定向测试 `tests/full-stack-m7-compaction.test.mjs`：`3/3 PASS`，证明两个 raw 类型保留、UI marker 拒绝、eligible items/hash/fixed-N 合同，以及 nullable checkpoint IDs 在 composition 中一致。unit tests 中的 encrypted-content 字符串明确标为假 fixture；真实 smoke 不使用它们。

## 3. 真实 checkpoint 的来源与迁移

入口：`node scripts/run-full-stack-m7-compaction-smoke.mjs`。

使用已验收的 `FullStackReadinessTransport -> AppServerTransport -> codex app-server --stdio`，test-only roots 与 exact `gpt-5.6-sol / medium / openai`、Memory OFF。未重新测试或重开 001/002/003。

实际执行：

1. 创建 body-free synthetic source thread，注入两条自行编写的 user/assistant fixture；source 没有普通模型 turn。
2. 调用真实 `thread/compact/start`，等待该 source 的 completed terminal。确实收到 UI `contextCompaction` lifecycle，但不把它当 raw checkpoint。
3. 本次 compaction 没有在已订阅的 raw notification 形态中直接给出 checkpoint；因此按 `thread/read` 返回的唯一 source rollout path，读取本轮刚创建的那一份 JSONL。先核对 thread response 与 session_meta 的 id/cwd 归属，只使用真实 `compacted.payload.replacement_history`。没有枚举或扫描其它 thread/private rollout。
4. 取得的真实 replacement history 类型顺序为 `[message, compaction]`。adapter 保留两个 eligible items，native count=1，fixed-N=false；raw checkpoint 及 opaque encrypted_content 原样进入 destination composition。
5. fresh destination thread 接受真实 `thread/inject_items`；其 persisted bootstrap 事件的 payload hash/native count 与 descriptor 一致，随后一个极小 synthetic turn 的 stream/terminal 通过。
6. 两个测试 thread 都 archive，两个 app-server session 均关闭；最终全部 owned roots 清理完成。

实际 checkpoint：type=`compaction`，id=`cmp_0dfdc6c351442f59016ac51cadd9cc87d092d6032fc1eff7a4`，encrypted content 长度 1636 bytes；内容 hash=`060331f6e0835c8fa926dca1b2c34d5affc1a87c6725f60bd3cd03751be8ab18`。公开证据只存 metadata/hash，不保存 opaque 正文。

source thread hash=`77926aecfd5a62795ab1de1173c76191ac8da9b802e7a032408aa955b4b0527b`；destination thread hash=`61bc35a0ce9cff8a3de6eb2d98530ac74409808ead80d07b679c02a7fcd2a1e7`，两者不同。

当前窗口 hash=`e85cc4dd60d848b68ddf54eb103eb037ecee19931b02ca8ae4463322552967ce`，native_compaction_count=1。raw `context_compaction` 的协议兼容由定向 unit test 证明；本机这次真实 route 生成的是 raw `compaction`，没有把两者混称为同一观察。

协议依据是本机 0.160.0 schema。官方 [app-server 文档](https://learn.chatgpt.com/docs/app-server) 也区分 `thread/compact/start` 的 UI lifecycle 与 `thread/inject_items` 的 raw model-visible history。

## 4. teardown 的一次局部重试

checkpoint 迁移与 destination turn 首次即通过。destination 清理时，Windows 对空 workspace 返回 `EBUSY`：当时两个外部 thread/session 已清理，source roots 已清完；destination owner/manifest 与失败 receipt 保留用于 retry。

未因此重跑 compaction 或 destination turn。仅执行：

`node scripts/run-full-stack-m7-compaction-smoke.mjs --retry-cleanup runtime/full-stack-m7-native-compaction/body-free-sZ0NJS`

retry 先核对 exact smoke root、owner root hash、manifest hash、原 receipt，要求失败项只为本地 path EBUSY、外部项已 REMOVED/NOT_CREATED，再继续 existing owned teardown。原 PARTIAL_FAILURE receipt 另存 `.partial.json`，没有抹掉失败记录。retry 新增模型调用数=0。

最终 receipts：source `6095992fd5fa6295d18afc1edd2e65befdc90550f90daac84106f21de2f25ab8`；destination `bc2babd1f107ac032967f3cacc9c99878c344684d000679677c3a1b27120b2ba`。destination 初次 partial receipt 为 `304698de9b5c7c37d68082dad6caa6e9d20903652cc230994693ce40b3739c64`。

本轮真实模型操作：一次 native compaction + 一次 destination turn。此前 `19/19`、`185/185`、missing-dependency、runtime/reopen/audit/attachment/dropbox suites 及原 smoke 均未重跑。

## 5. 当前停止条件

栖迟停止施工，交 Sol 对 FS-M7-READINESS-004 做最终复核。无已知本轮实现 blocker；readiness 的最终 ACCEPTED/RELEASE 仍由 Sol 判定。

旧 first-live M7 未 teardown、未移动 branch point；没有私人正文/私人 probe、真实新 snapshot/run/thread、完整测试生活或 M8/M9/M10/W10/W11 施工。
