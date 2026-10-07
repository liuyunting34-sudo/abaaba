# 栖迟：full-stack M7 最小复用接线与新框准备完成

日期：2026-10-07

状态：**PREPARED / WAITING FOR QINGLING FIRST NATURAL MESSAGE**。

施工依据：`Sol_full_stack_M7真实启动最小复用施工单_20261007.md`（main `f490181`）。readiness 四个 finding 保持 CLOSED。本轮不是再次验收 readiness，也没有新增第三方审核门。

## 1. 当前结果

新 full-stack M7 已创建并等待青翎第一条自然消息。Web/backend 正在 `http://127.0.0.1:4318` 运行；本轮栖迟发送的模型 turn 数为 0。

- run identity hash：`ed48d3e1f36c5867c26cbaa78624a5d78bf1396be45269a9d5d68982f12e61f3`。
- snapshot identity hash：`d73303bf36b4d0e80f74f6e4b0ad2e221ddafb08cdff2e9a81a668124069a81a`。
- thread identity hash：`769caf5b8fce1e76589cbd3379c2242689894f2a26faeb2ffcc723fea38dd85a`。
- revision=1，epoch=1，source cutoff / logical branch point 仍锚定批准的 2026-10-04 点。
- 本机 new root：`runtime/full-stack-m7-living/20261007-03`。
- 启动 evidence：`docs/full-stack-m7/full_stack_M7_living_startup_evidence_20261007.json`。
- 实际 `config/read` 和 thread/start 回证：`gpt-5.6-sol / medium / openai`，approval=never，Memory read/generation 双 OFF，writable roots 全在 new root，canonical fallback/write-back=0。
- 736-item context / 1 native compaction 已注入，bootstrap 已持久化；第一条自然消息尚未发送。

停止条件已经达到：不再检查、不追加 smoke、模型 probe、全量 regression 或第三方门。后续由青翎使用真实 disposable 副本；发现具体问题再按裁决修复。

## 2. 实际冻结资料来源

原 packaging 脚本并未保留独立压缩包；manifest 中的 pre-freeze package 正是当年 staging 到旧 M7 下的五份资料副本。

本轮只读核对这五份目录的数量、bytes 与 tree SHA-256，全部与 `M7_final_pre_freeze_packaging_manifest_20261004.json` exact：memory 1216 files、V0.4 library 434 files、life archive 51 files、house games 11 files、temporary games 115 files。它们仍是原冻结副本，没有新增旧测试生活资料；因此复制这些 exact 资料副本，而不是复制整个 old runtime。

复制后所有目标均在 new workspace，普通文件复制，无 symlink/junction。没有复制旧 thread、session、foreground、工具 state、cache、logs、backups、plugin profile 或 old run identity。原 AGENTS/persona 的文件 hash 也与 packaging manifest 一致。未触碰当前 canonical 来源或做 catch-up。

startup runner 当年只保存了报告，没有 payload artifact。本轮沿用旧 extractor 的 compaction replacement history + 截止点前 eligible messages 逻辑，用流式固定前缀读取，在精确 cutoff 处停止；不解析当前尾部。

抽取得到原 identity：736 items、1 native compaction，canonical-json payload hash `3268200c20fd55ccec67f86e2d076955d274a114e86419821d8b94c242be194c`，ordered source IDs hash `5bc5db9b4c3114ff6502fba6ca8751ab87005c807dacc86f6dab81fb7cfa6ce3`。已另存到本机 `.local/m7-context-smoke/frozen-payload-20261004.json`，不上传私人内容；后续复用时先核对这两个 hash。shared adapter 的 JSON payload hash 是另一种序列化形式，单独记录在 bootstrap descriptor，未冒充旧 canonical-json hash。

## 3. 复用与薄接线

- Archive：main `m7-live-recall.mjs` 原样复用，没有改 R1/R3、cursor、分页或权限合同。
- runtime/static path scan：选择性复制旧分支 `m7-runtime-bundle.mjs`，blob=`9bbdf5d29b0cc285ea1c5f554b9b6948a0b0eeeb`，与旧 branch exact。没有运行 current-canonical inventory。
- Diary：直接使用 new copy 的 `M1MemoryStore + M4DiaryRecall`；薄适配将现有候选/range 连接到 Web 工具，生命周期与显式读取校验仍由 M4 执行。没有重新切日记或生成 span。
- foreground：从空页开始，委托既有 LibraryStore 的 NightG-authored write/replace/delete；写入和 new-thread/post-compaction hook 均在 new run。没有借用旧当前眼前页。
- Web library：`full_stack_m7_living` projection 从已复制的 frozen data 生成日期页、AGENTS/persona 展示和空 foreground；legacy history 留空，不用作 Archive recall。合法无日期参考资料原样保存在 undated projection，不编造日期。账本保留原 frozen Markdown，parsed=false / balance=null，不伪造数字余额。
- profile/composition：新增显式 living phase，真实资料状态如实声明；原 readiness body-free 限制保留。owner 的资料范围与 body-free manifest/evidence 分开表达，reopen 复用同一 manifest。
- Web/CLI：提供不发 turn 的 `prepareThread()` 与真实启动入口；沿用既有 app-server transport/attestation、shared audit、附件/dropbox 和 owned teardown。项目旧 plugin/profile 不继承，改为 run-local provider + Web registry。

## 4. 唯一 path/tool binding 检查

对 active AGENTS/README、workspace config/profile、library manifest、run manifest 和 provider bindings 做一次复用的 static scan；不扫描历史正文中的历史路径。

施工单第 8 节的 9 项全部 PASS：可写根、memory providers、Web roots 全属 new run；provider env canonical refs=0、old-M7 refs=0；无 cwd/home/default/canonical fallback；外部路径只允许共享不可变实现；fallback=0、write-back=0。通过后即停止，不重跑。

实际 provider bindings：

- Archive/Diary：`runtime/full-stack-m7-living/20261007-03/workspace/data/memory`。
- foreground：`runtime/full-stack-m7-living/20261007-03/runtime/stage6-library-overlay/foreground-page`。
- library：`runtime/full-stack-m7-living/20261007-03/workspace/web-library`。
- timeline、ordinary attachments、dropbox、cache、logs、backups、local-session：各自 new run inventory root。

## 5. 两个 pre-thread 局部失败

这是实际启动中的问题，不是新增 smoke：

1. 空目录复制 EEXIST：bundle 已预建目标目录，copy 参数误拒绝空目录；只修复制参数。没有创建 thread 或调用模型。失败 new copy 清理 PASS，receipt=`6517ad9ac1242a826d8af2f4d184ecb81f485a28a0bd39bad27ef60343af5426`。
2. 无日期资料投影：frozen public-diary 包含合法无日期参考资料，不能要求全部有日期。改为原样 undated projection，保持原 provenance，不造日期。没有创建 thread 或调用模型。失败 new copy 清理 PASS，receipt=`3e34a12cfd59cf06a1225422f6852504fe51480d4b0067c27665492a65f2a3b0`。

清理只针对各自新发行的 test-owned roots，旧 M7 与 canonical 完全未改。没有重复 185/185、19/19、native compaction smoke 或 full-payload smoke。

## 6. 旧 M7 与使用入口

旧 `土匪熊低配运行-002` 继续 **PARKED HISTORICAL REFERENCE / DO NOT DELETE**。thread/runtime/control/tool state/logs 全保留；不新增 heartbeat、不恢复自然测试生活。`M7-LIVE-RECALL-001` 保持原已接受工程修复与自然确认未观察状态，不造 probe。

青翎通过 `http://127.0.0.1:4318` 进入新框，访问码在 new root 的 `runtime/access-token.txt`，不上传仓库。后续 backend 若需要重开：

`node scripts/start-full-stack-m7-living.mjs --root=runtime/full-stack-m7-living/20261007-03`

不得再次带 `--create` 复用现有 root。本轮停在第一条自然消息之前；不进入 M8/M9/M10/W10/W11，也不提前向 NightG讲测试身份。
