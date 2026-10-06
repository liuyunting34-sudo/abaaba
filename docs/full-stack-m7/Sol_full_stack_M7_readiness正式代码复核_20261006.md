# Sol：full-stack M7 readiness 正式代码复核

> 日期：2026-10-06  
> 状态：**CHANGES REQUIRED / READINESS NOT YET RELEASED**  
> 复核对象：`qichi/full-stack-m7-readiness-20261006`  
> branch head：`ef8d417f9a5e9d46107d9d4fe6dd4baf9918f3ca`  
> 当前实现提交：`eda488d58523e37b406bbdc6cab53f000a367ca6`

## 1. 结论

本轮 readiness 的结构方向基本正确，以下内容接受：

- full-stack Web profile / roots / teardown inventory 的 body-free 合同；
- Web → memory adapter 不另造第二套 R0/R1/R2/R3；
- shared run manifest / run_revision / epoch；
- current-context adapter 保留 eligible user / assistant / native compaction，拒绝 fixed-N replay；
- attachment / dropbox 分离；
- shared audit envelope 与同一进程内 coverage 去重；
- ownership-checked teardown / retry receipt；
- missing dependency 在创建 owned root 前 fail closed；
- current first-live M7 未 teardown、未移动 branch point、未读写完整私人正文。

但是 readiness **暂不放行**。

当前 blocker 不是功能范围不足，而是现有 body-free dry-run 仍使用自定义 `ReadinessTransport`，没有真正经过 `AppServerTransport -> codex app-server --stdio`。因此它只能证明 Web / adapter / lifecycle 代码内部互相接通，不能证明正式 full-stack M7 即将依赖的真实 app-server runtime 已经满足 readiness gate。

## 2. Finding FS-M7-READINESS-001：实际 app-server 路径未被验证

### 现状

`src/full-stack-m7/dry-run.mjs` 中的 startup / send-stream / context bootstrap / compaction / restart-reconnect 全部走 `ReadinessTransport`。

该 transport 自己实现：

- `thread/start`
- `thread/resume`
- `thread/read`
- `thread/inject_items`
- `turn/start`
- `turn/interrupt`
- `thread/archive`

因此现有 PASS 不能证明本机真实 Codex app-server 对这些调用、参数和恢复语义均成立。

`thread/inject_items` 本身不是伪接口，当前 Codex app-server 协议确实存在该方法。本 finding 针对的是“没有在真实 app-server 上验证”，不是要求换掉该接口。

### 风险

如果现在直接关闭 first-live M7 并建立真实 full-stack run，以下错误仍可能第一次在 NightG 完整真实快照进入后才暴露：

- 真实 app-server 不接受当前 bootstrap 参数或 item 结构；
- 实际 thread 使用的 model / reasoning effort / model provider 与 manifest 不一致；
- effective Codex Memory 实际仍开启；
- restart 后不能从 manifest / owner / run-local state 重建 composition；
- synthetic transport 的 restart/reconnect 行为与真实 app-server 不一致。

这会让 readiness gate 失去“先在无私人正文条件下踩掉 full-stack runtime 问题”的意义。

## 3. Finding FS-M7-READINESS-002：startup attestation 目前是声明式，不是 runtime attestation

`attestReadinessBundle()` 当前主要检查：

- profile / manifest；
- roots；
- provider.status()；
- tool registry。

但以下字段来自 profile 或直接写死，不是从真实 app-server effective state 回读：

- model；
- provider；
- official Memory OFF；
- canonical fallback / write-back。

其中 canonical fallback / write-back 属于本项目 composition 合同，可以由本地实现直接证明。

但以下三项必须从实际 app-server / effective config / thread response 得到可核验事实：

1. exact model；
2. exact reasoning effort；
3. actual model provider；
4. effective `memories.use_memories=false`；
5. effective `memories.generate_memories=false`。

当前 manifest 的 `model.provider = codex-app-server-local` 更像 transport/runtime identity，不等价于 app-server thread 返回的 `model_provider`。两者需要分开记录，不能用 transport 名称冒充 model provider。

## 4. Finding FS-M7-READINESS-003：restart 测试复用了同一内存 composition

当前 `restart_reconnect`：

- 关闭第一个 `createApplication`；
- 使用同一个 `composition` 对象；
- 使用同一 `audit` 实例；
- 再创建第二个 application。

这没有证明真正 backend process restart 后可以：

- 从已有 owner / manifest 重新打开 run；
- 恢复 provider / audit / roots；
- 继续使用同一 run_revision / epoch；
- 不重新 initialize / 覆盖已有 owner root；
- 不重复计算已有 audit coverage；
- 不丢失 teardown ownership / external identities。

现有 `initializeReadinessBundle()` 明确拒绝 owner root 已存在，而当前没有对应的 reopen / resume composition 路径。

因此“backend restart PASS”目前只能算同进程 application recreation，不足以满足 readiness 的真实 restart gate。

## 5. 最小返修范围

只修以上三个 finding，不扩大工程。

### A. 增加真实 app-server 的 body-free readiness smoke

使用：

- 专用 rehearsal workspace；
- 独立 readiness test roots；
- 无 NightG 私人正文；
- 无 canonical fallback / write-back；
- exact `gpt-5.6-sol / medium`；
- 实际 `AppServerTransport`。

至少验证：

1. 真实 app-server initialize；
2. thread/start；
3. 从真实 response / effective state 核对 cwd / workspace roots / model / reasoning effort / model provider；
4. 用实际 capability/config route 核对 official Memory read / generation 均关闭；
5. `thread/inject_items` 接受 body-free eligible context item；
6. 一个极小 synthetic turn 能正常 start → stream / terminal；
7. teardown 能清理真实 app-server thread / session 副作用；
8. 任一步失败均 rollback，且不触碰 canonical。

不要求导入任何 NightG 私人历史，也不要求在 readiness 中验证真实附件“模型理解质量”；附件正式模型消费仍属于 full-stack M7 living checklist。

### B. 增加 run reopen / restart 路径

增加最小的“打开已存在 readiness run”能力，而不是复用内存对象。

要求：

- 读取 owner + run-manifest；
- 核对 run_id / run_revision / epoch / owner-root ownership；
- 不重新创建或覆盖 owner root；
- 重建 composition 所需的 run-local adapter / audit state；
- audit coverage 去重在 reopen 后仍成立，不能因为进程重启把同一 coverage key 再算一次；
- 能继续 teardown；
- owner / manifest 不匹配时 fail closed。

随后用 body-free run 做一次真正的 close/reopen/reconnect 定向验证。

### C. 修正 provider identity 语义

manifest 分开记录至少：

- app-server transport/runtime identity；
- actual model provider。

exact model / effort / model provider 必须共同冻结并由真实 runtime attestation 回证。

## 6. 明确不做

本轮不得：

- teardown current first-live M7；
- 导入或读取 NightG 完整私人正文；
- 创建新的真实 full-stack snapshot / thread / test life；
- 为 `M7-LIVE-RECALL-001` 制造私人历史 probe；
- 重跑已经达到停止条件的 `185/185` 全量非模型测试；
- 扩建通用 app-server framework；
- 顺手重构 W1-W9；
- 提前进入 M8 / M9 / M10 / W10 / W11。

如新代码只影响上述 readiness 路径，只跑与改动直接相关的窄测试 + 一次真实 body-free app-server smoke。

## 7. 当前 accepted evidence

以下证据继续有效，不要求重做：

- missing dependency fail-closed：`1/1 PASS`；
- readiness narrow：`8/8 PASS`；
- affected Web / memory：`35/35 PASS`；
- full non-model baseline：`185/185 PASS`；
- current-context adapter 的 native structure / no fixed-N contract；
- teardown retry 语义；
- current first-live M7 未被触碰。

## 8. 放行条件

当且仅当：

1. 真实 app-server body-free smoke PASS；
2. model / effort / actual model provider / effective official Memory 状态可被真实 runtime attestation 回证；
3. backend process reopen / reconnect 路径 PASS；
4. audit dedupe 在 reopen 后仍成立；
5. 无 canonical / private-body 访问；

Sol 才重新判断：

> **FULL-STACK M7 READINESS ACCEPTED / RELEASE CURRENT M7 CLOSEOUT + NEW SNAPSHOT/RUN CREATION**

在此之前保持 STOP。

## 一句话

> 当前 readiness 已经把“车架和线路”装好了，但正式 app-server 还没有真的点火。下一步只做一次无私人正文的真实点火与重启复验；通过后，才允许结束旧 M7 并创建新的 full-stack 测试生活。
