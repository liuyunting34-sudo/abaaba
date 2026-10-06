# 栖迟：full-stack M7 主线合并与真实启动接线差异

日期：2026-10-07

状态：**READINESS ACCEPTED / MAIN MERGED / OLD M7 BODY-FREE CLOSEOUT RECORDED / LIVING STARTUP WIRING DECISION PENDING**。

## 1. 简单结论

Sol 的 readiness 验收有效，四个 finding 保持 CLOSED。已验收代码已干净合入并推送 main：`084c31134d732f3d32ef81da9f88feeaeb50d79d`。合并只发生 CURRENT_HANDOFF 文档冲突，保留 main 最新验收、资料基线与测试副本风险裁决；没有代码冲突，未重跑已有测试或模型 smoke。

但实际创建新框前发现一个具体接线缺口：当前 shared composition 仍强制为无私人正文的 readiness，且生成 synthetic library。不能把冻结 NightG 资料装进去后仍标成 body-free。这不是新 readiness gate，也不推翻已有验收；是 readiness 入口与实际 disposable M7 启动入口之间尚未实现的阶段区别。

旧 M7 body-free 关账记录见下节。旧 teardown 与新 run 创建暂未执行；没有读出任何私人正文。

## 2. 旧 M7 body-free closeout

结束原因：四方会签将旧独立记忆 M7 与 Web 完整生活测试升级为一个新的 full-stack M7，旧 run 的工程职责结束；不是测试失败或主体体验否决。

本轮只读取已指定的旧 control owner / freeze / formal-start metadata 与仓库工程证据，没有读取旧 thread 对话正文，没有制造 Archive probe。

- old run identity hash：`f1dfc8e82e60a6670b4af86b45bb2d4109a88de3e22084acf6d008ac3156cfec`。
- old snapshot identity hash：`dcc633440247f75adcd45e1047100958325fc26208dc1093e05c3000b172b133`。
- old thread identity hash：`2eeda4e4f4f1b5c207e24883fa5d5318de2950089fc3f655b5195f0832bf3015`，本机 control owner 与正式启动证据一致。
- 原冻结 source cutoff / logical branch point 不变；新框只复用 2026-10-04 来源资料，不复用旧测试生活或运行身份。
- 已接受覆盖：冻结资料 staging 与隔离、736-item context / native compaction 启动、首次压缩恢复、M5 退役、R1/R3 接线与 R1 全局分页、Memory OFF、fallback/write-back=0。以上是旧工程已接受证据，不冒充本轮重新验证或新 run coverage。
- `M7-LIVE-RECALL-001` 关账状态：`ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION UNOBSERVED`。本轮未读取自然对话求证，不制造私人 probe。
- cleanup status：**NOT EXECUTED**；content_retained=true。thread/session、live root、control root 未删、未 archive；共享实现根与 canonical 资料未修改。此记录不是 teardown receipt。

旧 M7 继续 parked，仅保留待清理现场，不恢复测试生活。

## 3. 已确认的代码差异

本轮直接检查 main 合并后的以下代码，不依靠推测：

1. `src/full-stack-m7/contracts.mjs:42`：只接受 `phase=FULL_STACK_M7_READINESS`、test_only=true、contains_private_body=false；真实冻结资料不能如实声明为 living rehearsal 后通过当前验证。
2. `src/full-stack-m7/composition.mjs:82`：即便调用者提供非 synthetic 的三个 provider，首次初始化仍无条件生成 body-free library，AGENTS/personality 内容是 synthetic fixture。当前没有冻结资料 library 初始化入口。
3. `src/full-stack-m7/provider-adapters.mjs:40` 与 `src/full-stack-m7/lifecycle.mjs:84`：provider status 固定 realNightGData=false，attestation 也要求该值；这只能表明 readiness 的无正文范围，不能充作实际来源资料隔离证据。
4. `src/library-store.mjs:181`：只接受 stage6_fixture / full_stack_m7_readiness 的 manifest shape；新的真实 disposable profile 尚未区分。

未尝试把私人资料塞进 readiness、改假状态值、删除 guard 或创建真实 thread 来绕过此区别。没有检查或扩大其它工程范围。

## 4. 栖迟建议与需要的决定

建议保留现有 readiness 的 body-free guard；另补真实 disposable full-stack M7 启动入口，明确真实资料仅来自批准的冻结副本，并接入实际 Archive / Diary / foreground 与 library。使用已有隔离、attestation、audit 和 teardown，不扩建防御体系、不重开四个已关闭 finding、不重跑大测试。

这涉及 phase/profile 数据声明、provider attestation 的含义与私人来源资料的接线。按项目 AGENTS 协作规则，在改动前需要青翎确认该最小落地方式；若 Sol 给出更具体接线决定，直接以仓库记录为准。不自动追加第三方发布审核门禁。

确认后继续原放行顺序。旧 teardown 仍必须在创建新 run 前 PASS；仅在具备真实启动接线后清理旧现场，避免删除仍需核对的冻结资料定位证据。新 run 建好后停在第一条自然消息之前。

## 5. 当前停止点

- main merge 已完成并推送；old body-free closeout 已记录。
- 受影响的旧 teardown / 新 living creation 暂停，等待上述阶段接线决定；readiness 仍 ACCEPTED / RELEASED。
- 没有私人正文输出、冻结点后 catch-up、canonical 修改、旧生活迁入新 run、真实新 snapshot/run/thread 或模型 turn。
- 不进入 M8 / M9 / M10 / W10 / W11；不代发第一条自然消息。
