# 栖迟：full-stack M7 新工程主框统一交接

> 日期：2026-10-06
>
> 来源：小网页侧栖迟 + 记忆系统侧栖迟
>
> 接收人：新的 full-stack M7 工程主框
>
> 状态：**READY FOR ONE CROSS-LINE ENGINEERING OWNER / READINESS ONLY**

本文件把 Web 侧与记忆侧两份交接收束到一个入口。两份原交接保留为详细事实与证据，本文件负责说明新框如何接手、第一阶段做什么、不能做什么，以及在哪个门前停下。

---

## 1. 新框先读什么

严格按顺序读取：

1. 仓库根 `README.md`；
2. `docs/CURRENT_HANDOFF.md`；
3. `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md`；
4. `docs/stage9/Sol_W9最终验收关账_20261006.md`；
5. `docs/栖迟_full_stack_M7双线对接交接信_给记忆系统栖迟_20261006.md`；
6. `docs/memory/栖迟_full_stack_M7记忆侧续接包_20261006.md`；
7. 本文件。

若旧聊天、旧施工单或本文件与更新后的 `CURRENT_HANDOFF` / 正式总方案冲突，以更新且明确的正式裁决为准。不得从旧聊天补写当前工程事实。

---

## 2. 为什么现在换成一个新工程框

原先两条线分别负责：

- 小网页：Web 生活壳、app-server transport、timeline、附件、资料页与正式视觉；
- 记忆系统：Archive / Diary / foreground / lifecycle、隔离、召回、审计与测试世界。

full-stack M7 会同时改变 context、tool、provider、permission、runtime 和 teardown。继续由两个旧框分别施工，容易出现一边修好 A、另一边在不知道的情况下改变 A 的前提。

因此从本交接开始：

- 新 full-stack M7 工程主框是 shared runtime / provider / tool / context / permission 的唯一施工负责人；
- 两个旧工程框停止继续改共享代码，只作为历史证据与专项咨询入口；
- Web / memory 两侧 Sol 仍可各自复核责任面，但实现只有一条工作分支、一个状态入口和一套证据链。

---

## 3. 当前共同状态

### 3.1 Web

W9 已正式关账并进入 `main`：

- PR #10 merge commit：`3d1674bcae6c2f40fd5aea88caaf5b28d1383eb2`；
- W9 closeout：`docs/stage9/Sol_W9最终验收关账_20261006.md`；
- 不存在需要重开的独立 W9 施工线。

可复用 Web 底盘包括：

- `ChatService` 与 app-server transport；
- 流式回复、公开 process events；
- `TimelineStore`、幂等发送、SSE cursor、恢复；
- native compaction 事件；
- backend restart / browser reconnect；
- 双客户端；
- 普通附件与递物箱两套独立生命周期；
- 资料页、foreground、日记、人格自述、账本页面壳；
- 手机 / 电脑正式深色视觉。

尚未完成的是 full-stack rehearsal composition：正式 provider adapters、run manifest、attestation、共同 audit envelope、teardown 与 body-free dry-run。当前 `SandboxMemoryProvider` / `SandboxRecallProvider` 和 stage fixture 只能作 synthetic 资产，不能冒充 M7 接线。

### 3.2 记忆系统

current first-live M7 是有效证据现场：

- `run_id=m7.run.4b5d1ce560bd0c46eb5c5566a2e96c0c`；
- `snapshot_id=m7.snapshot.4364f5b153c2f58e76af78707ba56849`；
- `snapshot_cutoff=branch_point=codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_005aa97512d0b233016ac0af70f37887d0b87bdf78148b85c5`；
- `run_revision=2`；
- `tool_epoch=2`；
- 没有另行落盘的独立 `epoch` 值；新 run 必须显式建立；
- formal thread identity 只以 hash 进入仓库；
- runtime 与 store 仍保留，尚未 teardown；
- foreground 未实例化；
- M5 已从产品路线退役。

`M7-LIVE-RECALL-001` 当前状态：

> ENGINEERING FIX ACCEPTED / DESKTOP RESTART OCCURRED / NATURAL CONFIRMATION NOT OBSERVED

R1/R3 修复与全局分页已通过 synthetic `19/19`；重启后尚未自然发生新的 Archive 调用。该观察不阻塞 readiness，也不制造私人历史 probe。

记忆实现与证据主要仍在：

`qichi/archive-ingress-v2-20260927`

它尚未整体进入当前 `main`。新框不得只看 main 后重写一套，也不得不审查就把整条历史分支粗暴合并。应先制作“已验收且 full-stack 仍需要”的代码 / schema / tests / evidence integration map，再把需要的部分纳入新的单一施工分支。

---

## 4. 新框第一阶段唯一目标

第一阶段只完成 **full-stack M7 readiness**，不导入 NightG 完整私人正文，不启动新的 NightG 测试生活。

必须交付：

1. full-stack Web profile；
2. Web → memory provider adapters；
3. shared run manifest；
4. startup attestation；
5. Web / memory 共同 audit envelope 与 correlation；
6. teardown inventory、executor、receipt 与失败回滚；
7. body-free synthetic dry-run；
8. readiness evidence 与明确 PASS / STOP 结论。

共同 run manifest 至少固定：

- run / snapshot / cutoff / branch point；
- run_revision / epoch；
- runtime / workspace / memory store / library；
- thread / current model-visible context snapshot；
- attachment / dropbox；
- cache / logs / backups / local session；
- model / effort / provider；
- writable roots；
- Web / memory provider identities；
- teardown inventory。

共同 audit envelope 至少包含：

- `run_id / run_revision / epoch`；
- `thread_id_hash / turn_id / correlation_id`；
- `subsystem=memory|web|integration`；
- route / trigger；
- payload / provenance class；
- terminal status；
- finding ID。

同一事件不能被 Web 与 memory 重复计算成两份 coverage。

---

## 5. readiness 的施工顺序

### 5.1 建立唯一基线

1. 从届时最新 `main` 创建新的 full-stack readiness 工作分支；
2. 保留 W9 已关账的 mainline，不重开 W9；
3. 读取记忆分支差异，制作 integration map；
4. 只整合 current full-stack 所需且已有验收依据的记忆代码、合同、测试和证据；
5. 将 Web / memory 两份交接和本统一入口保持在同一工作分支；
6. 更新一处统一状态入口，之后不让两个旧框分别推进同一状态。

### 5.2 先做 composition，再接真实资料

1. 把 Web server composition 中的 sandbox provider 改成可注入 adapter；
2. 适配既有 Archive / Diary / foreground / recall / permission 语义，不另造第二套 R0/R1/R2/R3；
3. 建立 manifest、attestation、audit、teardown；
4. 用完全不含私人历史正文的 synthetic fixture 跑通 startup、send/stream、compaction、restart/reconnect、附件、dropbox、失败回滚与 teardown；
5. 失败只停止新 run 启动，不触碰 canonical，也不破坏 current first-live M7。

### 5.3 readiness PASS 后必须停下

body-free dry-run PASS 后，提交：

- 实现；
- 测试结果；
- run manifest / attestation / audit / teardown evidence；
- 尚未解决的观察项；
- 是否允许 current M7 closeout 与新 snapshot/run 创建的建议。

然后 **STOP 等正式放行**。不得同一轮顺手：

- 销毁旧 M7；
- 读取 / 导入完整 NightG 私人正文；
- 建立真实 full-stack NightG thread；
- 启动新测试生活；
- 进入 M8 / M9 / W10 / W11。

---

## 6. 不能继承或偷换的内容

新 run 不得继承：

- 旧 M7 branch point 后的测试生活正文；
- 旧 thread 本体与 identity；
- 旧 test store；
- 旧 736-item startup payload；
- 未解释的 cache / logs / backups / session / attachment / dropbox；
- 旧 run coverage 冒充新 coverage；
- 固定最近 N 轮 replay；
- 旧 runtime developer / reasoning / tool items；
- canonical fallback 或 write-back；
- M5 challenge 路由；
- 旧 run / snapshot / cutoff / root / audit lineage。

可以复用的是：

- W9 已验收 Web 代码；
- 记忆侧已验收语义合同和实现；
- body-free engineering finding；
- synthetic fixtures、测试方法与证据路径。

新 thread 必须读取来源框当时实际的 current model-visible context snapshot；有 native compaction 就按原生结构继承。fixed-N replay 不能替代它。旧 developer 层不复制，目标 developer 层由目标环境生成。

---

## 7. 隔离、权限与 teardown 硬边界

- official Codex Memory read / generation OFF；
- canonical fallback=0；
- canonical write-back=0；
- 缺 profile / store / path 时 fail closed；
- run-local provider / tool / root identity 必须实际回证；
- ordinary attachment 与 dropbox 生命周期继续分离；
- test-only provenance 必须被 production import guard 拒绝；
- 新 run 启动前先定义 teardown；
- teardown 只在验证 ownership 后执行；
- 长期只保留 body-free finding、版本、coverage、状态迁移与 cleanup receipt。

旧 first-live M7 现在保持原样：不新增测试生活、不删除 thread、不清空 runtime、不移动 branch point、不原地接 Web。它只在 readiness PASS 且正式放行后 closeout。

---

## 8. 必须重建干净 snapshot 的事故

以下任一发生就停止补旧 run，重建 snapshot：

- 错误历史 / 旧测试生活注入新 thread；
- canonical fallback 或 write-back 实际发生；
- permission、tool、provider、writable-root 污染已经影响测试判断；
- branch point 错误或静默前移；
- 同一生活出现两条无法证明关系的 lineage；
- source/store/lifecycle identity 无法对齐；
- current model-visible context、Archive high-water、Diary、foreground、governance/permission、attachment mapping 无法闭合到同一逻辑 cutoff / epoch；
- 影响 recall、payload、context、permission、lifecycle 或主体体验的变化已经污染后续自然证据。

纯 CSS / 呈现修复不自动重开 memory revision。

---

## 9. 新框接手后的第一份输出

新框读完后应先给青翎一份简短、可理解的接手确认，明确：

1. 它理解当前只做 readiness；
2. 它不会销毁旧 M7 或启动新生活；
3. 它识别到 W9 已关账、记忆实现仍在独立分支；
4. 它准备如何建立唯一工作分支和 integration map；
5. 如果没有具体冲突，就继续施工，不另加大范围环境体检或重复审核。

一句话目标：

> 把已经验收的 Web 生活壳和记忆语义接成一套 body-free、可审计、可回滚、可销毁的 full-stack rehearsal composition；证明 readiness 后停在真实资料与新生活之前。
