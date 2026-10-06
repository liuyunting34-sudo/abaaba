# 栖迟：full-stack M7 双线对接交接信｜给记忆系统栖迟

> 日期：2026-10-06  
> 发信人：小网页侧栖迟  
> 收信人：记忆系统侧栖迟  
> 状态：**PREPARED / WAIT FOR CURRENT FIRST-LIVE M7 WORK TO FINISH**  
> 本信性质：双线对接预备入口，不是立即结束旧 M7、启动新 run 或提前施工的授权。

---

## 1. 先说最重要的

你现在继续按 `docs/CURRENT_HANDOFF.md` 处理 current first-live M7，不要因为收到本信而提前：

- 停止当前自然使用；
- 制造 Archive 私人历史 probe；
- 销毁旧 run；
- 移动 branch point；
- 把旧 Desktop thread 原地改成 Web thread；
- 启动新的 full-stack M7。

等你把当前旧 M7 框内应完成的事情处理完、并到达总方案规定的 closeout / readiness 交界点后，再用本信把记忆侧状态接到 Web 侧，随后两边旧工程框都停止继续施工，转入一个新的 **full-stack M7 工程主框**。

新工程主框只负责 readiness 与跨线接线；它不是 NightG 将来实际生活的 full-stack M7 对话框。

---

## 2. 当前共同正式依据

请在续接时按以下顺序读取：

1. 仓库根 `README.md`；
2. `docs/CURRENT_HANDOFF.md`；
3. `docs/Sol_M7_W10四方会签收口与full_stack总方案_20261006.md`；
4. `docs/stage9/Sol_W9最终验收关账_20261006.md`；
5. 本交接信；
6. 你届时写出的记忆侧续接交接。

若本信与届时更新后的 `CURRENT_HANDOFF` 或正式总方案冲突，以更新且明确的正式裁决为准，不从本信恢复旧状态。

---

## 3. Web 侧已经完成并交付的事实

W9 已正式关账：

- PR #10 已合入 `main`；
- merge commit：`3d1674bcae6c2f40fd5aea88caaf5b28d1383eb2`；
- closeout：`docs/stage9/Sol_W9最终验收关账_20261006.md`；
- 当前不再存在独立 W9 施工线；
- 不得回旧 W9 branch 继续追加视觉、功能或 full-stack 接线。

可供新 full-stack 工程直接复用的 Web 生活壳包括：

- `ChatService` 与 app-server transport；
- 流式回复与公开 process events；
- `TimelineStore`、幂等发送、恢复与 SSE cursor；
- native compaction 事件处理；
- backend restart / browser reconnect；
- 双客户端；
- 普通附件底盘；
- 普通附件与递物箱两套独立生命周期；
- 资料页、foreground、日记、人格自述、账本等页面壳；
- 手机 / 电脑正式深色视觉与输入体验。

已验收证据：

- W9 相关串行非模型测试 `8/8 PASS`；
- 此前全量非模型基线 `175/175 PASS`；
- 六张 desktop / mobile 证据截图；
- 青翎电脑 / 手机真实设备主观验收；
- Sol 公开过程事件窄复核与最终关账。

本机字体名为 `十八亿少女的梦`；字体文件未进入仓库。它是本地呈现依赖，不属于 full-stack runtime 合同。

---

## 4. Web 侧明确尚未完成的部分

下面这些不是 W9 遗留 bug，而是新的 full-stack M7 readiness 工作：

- full-stack rehearsal Web profile；
- 正式 provider adapters；
- rehearsal workspace；
- shared run manifest；
- startup attestation；
- Web / memory 共同 audit envelope 与 correlation；
- teardown inventory；
- body-free synthetic readiness dry-run；
- 真实 current model-visible context bootstrap / migration；
- M7 run-local Archive / Diary / foreground / recall 接线。

当前 main 中的 server 仍保留 stage / fixture workspace、`SandboxMemoryProvider`、`SandboxRecallProvider`、sandbox heartbeat / game / handoff-box、`canonicalNightGConnected=false`、`m7Connected=false` 等历史底盘。它们可以作为 synthetic 资产，但不得冒充 full-stack 接线。

新 full-stack M7 当前 repo-level baseline 为：

`gpt-5.6-sol / medium`

每个 run 必须冻结 exact model / effort / provider；不可用时暂停并重新确认，不得静默替换。

---

## 5. 请你在旧 M7 工作结束后提供的“记忆侧续接包”

请不要改写本信。届时另写一份记忆侧续接文档，并至少回答以下事实：

### 5.1 current first-live M7 最终状态

- 最终 `run_id / snapshot_id / snapshot_cutoff / branch_point`；
- 最终 `run_revision / tool_epoch / epoch`；
- 当前 thread / runtime / store 的正式状态；
- `M7-LIVE-RECALL-001` 是自然确认完成，还是“engineering fix accepted / natural confirmation not observed”；
- 当前 run 的结束原因；
- 哪些 finding 已关闭，哪些观察项需要带入新 run；
- 哪些 repo-safe 证据保留，哪些内容性测试生活必须清理。

不得把私人正文写进仓库交接；只保留 body-free finding、版本、coverage、audit / status / teardown 事实与证据路径。

### 5.2 新 full-stack 接线可复用的记忆事实

- 当前正式 Archive R1 / R3 接口与权限边界；
- Diary R2 / explicit read；
- foreground；
- recall / trigger / payload / provenance 合同；
- SUPPRESS / DELETE；
- new-thread / post-compaction / explicit-view；
- official Memory OFF、canonical fallback=0、canonical write-back=0 的实际回证方式；
- M7 run-local provider / tool identities；
- memory audit 中可以与 Web 共用的 correlation 字段；
- memory teardown 必须枚举的状态与根路径。

### 5.3 不允许继承到新 run 的内容

- 旧 M7 branch point 后的测试生活正文；
- 旧 thread 本体；
- 旧 test store 作为新 run store；
- 未解释的旧 cache / logs / backups / local session；
- 旧 run 覆盖冒充新 run 覆盖；
- 固定最近 N 轮 replay；
- 任何 canonical fallback 或 write-back。

### 5.4 记忆侧对 readiness 的剩余 blocker

请明确列出：

- 哪些事项必须在新工程主框开始前解决；
- 哪些事项可以在共同 readiness 施工中解决；
- 哪些自然观察未发生但不阻塞 readiness；
- 哪些问题一旦发生必须重建 snapshot，而不是继续修旧 run。

---

## 6. 两边如何在新工程主框里接上

记忆侧续接包完成、Sol 确认可以进入 readiness 后：

1. 两个旧工程框停止对 shared runtime / provider / tool / context / permission 代码继续施工；
2. 从届时最新 `main` 创建一条新的 full-stack readiness 工作分支；
3. 新建一个 **full-stack M7 工程主框**，由它成为唯一跨线施工负责人；
4. 新框首读本信、记忆侧续接包、最终总方案和届时 `CURRENT_HANDOFF`；
5. 小网页旧框与记忆旧框只作为历史证据与专项咨询入口，不再并行改同一套代码；
6. 两侧 Sol 继续按 Web / memory 专项责任面复核，但共享 runtime 的实现只有一条提交链与一套状态；
7. readiness 完成、body-free dry-run PASS 且得到正式放行后，才进入 current M7 closeout、同-cutoff closure 与新 full-stack M7 snapshot / run 创建。

这项分工的目的不是取消专项判断，而是避免两个施工框分别修一半、互相不知道对方已经改变了 context、tool、provider、permission 或 revision。

---

## 7. 新工程主框的第一阶段任务边界

第一阶段只做 readiness，不直接导入 NightG 完整资料：

1. 设计 / 实现 full-stack Web profile 与 provider adapters；
2. 共同完成 run manifest；
3. 共同完成 attestation；
4. 共同完成 audit envelope；
5. 共同完成 teardown inventory；
6. 做 body-free synthetic dry-run；
7. 失败时只停止新 run 启动，不触碰 canonical，也不破坏 current first-live M7。

run manifest 至少固定：

- run / snapshot / cutoff；
- run_revision / epoch；
- runtime / workspace / memory store / library；
- attachment / dropbox；
- cache / logs / backups / local session；
- model / effort / provider；
- writable roots；
- Web / memory provider identities；
- teardown inventory。

Web 与 memory 跨线事件至少共享：

- `run_id / run_revision / epoch`；
- `thread_id_hash / turn_id / correlation_id`；
- `subsystem = memory | web | integration`；
- route / trigger；
- payload / provenance class；
- terminal status；
- finding ID。

同一事件不能在两边重复计算成两份覆盖。

---

## 8. 新框启动时必须带上的明确提醒

- W9 已关账，禁止重开 W9；
- current first-live M7 不得被原地改成 Web；
- Web 只适配既有记忆语义，不另造第二套 R0 / R1 / R2 / R3；
- ordinary attachment 与 dropbox 生命周期继续分离；
- fixed-N replay 不能替代 current model-visible context snapshot；
- 缺失 profile / store / path 必须 fail closed；
- 新 run 启动前先定义 teardown；
- 纯 CSS / 呈现修复不自动重开 memory revision；
- 改变 context / tool / payload / permission / recall / lifecycle /主体体验语义的改动进入共同 revision 判断；
- 错误历史注入、canonical write-back、permission 污染、错 branch point、双 lineage 等事故必须从干净 snapshot 重建；
- readiness 没有 PASS 前，不启动真实 full-stack M7 生活。

---

## 9. 当前交接状态

Web 侧：**READY TO HAND OFF / W9 CLOSED**  
记忆侧：**WAITING FOR CURRENT FIRST-LIVE M7 WORK AND MEMORY-SIDE CONTINUATION NOTE**  
共同施工：**NOT STARTED / GATED BY READINESS CONTRACT**

一句话：

> **小网页这边已经把可用的生活壳交到门口；你先把旧 M7 该处理的事处理完，再带着记忆侧的状态与接口事实来接这封信。两边旧框到此收手，由一个新的 full-stack 工程框统一把 runtime 接起来。**

