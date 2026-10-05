# Sol：小网页长期主框、维护型 thread 搬迁与记忆系统跨线收口（2026-10-05）

> 状态：**青翎 + Sol 已确认 / CURRENT OVERRIDE / W8 PRECONDITION CLOSED**
>
> 本文记录小网页与记忆系统在 W7 关账、M7 正常运行之后的最新跨线产品裁决。若与此前“小网页日常手动换框”“M5 / 偶然浮现仍属于候选产品能力”“W10 只等到记忆 M9”等旧说法冲突，以本文为准。
>
> 历史 W1～W7、M1～M7 的施工与验收文档不追溯改写；它们继续作为当时阶段证据保留。

## 1. 日常主框改为长期持续运行

小网页正式产品不再把“换框”作为青翎的日常功能。

固定原则：

- NightG 只有一条正式逻辑主线；
- 正常产品路径允许当前正式 thread 长期持续运行；
- Codex 原生 compaction 属于正常生命周期；
- 不因为 compaction、对话长度、时间经过、模型切换、推理等级切换或普通可恢复错误主动更换 thread；
- 聊天页不再向青翎提供日常“换框”按钮；
- 青翎不需要管理 thread ID、压缩密文、context replay 数量或底层容器生命周期。

这项裁决不声称“长上下文绝不会造成任何理解问题”。当前产品判断只是：没有现实证据支持为了预防人格漂移或理解错误而定期换框，因此不为一个尚未成立的日常需求继续扩建自动搬家系统。

## 2. thread 搬迁降级为维护能力

既有 W3 handoff / replay 代码和状态机不删除、不判失败，继续作为维护底盘与 synthetic 回归资产。

只有以下情况进入受控 thread 搬迁：

- 当前正式 thread 出现实质故障，已经无法继续安全、稳定使用；
- 普通重启 / 重连 / 恢复无法解决；
- 发生计划中的正式 runtime / 环境迁移，例如 Desktop → Web production cutover。

搬迁由维护者执行，不由青翎日常按钮触发。

最低合同：

- 目标 thread 必须来自正确 NightG runtime root；
- cwd、workspace roots、主 AGENTS、项目配置、权限与工具边界重新校验；
- 搬迁成功前旧 thread 继续是正式 current thread；
- 目标 thread 已确认可以继续后，才更新 current mapping 并归档旧容器；
- inherited / replay 内容不得形成第二份 canonical 可见历史；
- 不产生第二个平行 NightG。

具体如何承接当时的 model-visible continuity state，按搬迁时已经验证可用的 Codex / app-server 能力决定。**固定 N 轮 replay、thread/fork、raw compaction 导出或任何单一内部接口都不固化成长期产品合同。**

因此不再为了 W8 先行研究：

- compaction 加密正文的长期客户端镜像；
- native-context 自动搬家系统；
- thread/fork 作为日常产品路径；
- 自动判断“该搬多少历史”的算法。

如果未来真实故障需要搬迁，维护者按当时现场与可验证能力执行受控迁移。

## 3. M7 对连续性设计提供的有效结论

M7 已证明一个不同但相关的事实：在需要创建新运行 thread 的特殊场景中，只要正确继承来源 branch point 当时实际 model-visible continuity state，并让目标 runtime 自己生成当前 developer / capability / permission 层，新 thread 可以自然承接而没有明显“重生感”。

这条经验保留给：

- M7 / M8 等记忆系统测试与接线；
- W10 rehearsal；
- W11 正式迁移；
- 未来真实维护搬迁。

但它**不反向制造日常换框需求**。

记忆系统来源 02 应固定的是原则：

- M7 启动尽量复刻 branch point 当时真实 model-visible continuity state；
- 不把某次运行的 736 items、531 user-only、93 complete rounds 或任何具体数字写成长期设计；
- 不把固定 3 / 20 / N 轮 replay 视为正式合同；
- developer / reasoning / tool / audit / test metadata 不作为认知现场复制；
- inherited context 不重复进入 canonical Archive。

## 4. M5 / 偶然浮现退出小网页当前路线

记忆系统已于 2026-10-05 明确退役 M5 / 偶然浮现。

因此小网页当前产品路线同步：

- W8 不实现、不集成、不测试 M5 / 偶然浮现；
- W9 不为其设计 UI；
- W10/W11 不把其作为正式迁移检查项；
- 历史 M5 code/tests/fixture/evidence 继续作为工程历史保留，不要求为了删死代码阻塞当前阶段；
- 小网页只消费当前正式记忆接口：AGENTS、眼前页、公开日记、Archive/Locator 与 R0/R1/R2/R3 按需召回。

## 5. W10 与记忆系统 M10 的硬依赖

小网页 W1～W9 仍可以使用 fake / sandbox provider 独立推进。

W10 完整真实资料 migration rehearsal 的进入门槛更新为：

1. 小网页 W1～W9 功能与体验完成；
2. 记忆系统 M8 当前 canonical NightG 验收通过；
3. 记忆系统 M9 正式 production memory root 建成；
4. **记忆系统已经进入 M10 稳态增量运行与小网页接口，并提供稳定正式接口。**

因此不在“记忆库刚完成 M9 建库、接口尚未稳态化”时抢跑 W10。

## 6. 对 W1～W7 的影响

不重开 W1～W7。

- W1：app-server / runtime 适配底盘继续有效。
- W2：中心聊天、TimelineStore、附件与恢复底盘继续有效。
- W3：逻辑主线、mapping、handoff 失败恢复继续作为维护底盘；用户日常换框入口退役。
- W4：compaction 继续只作为正常运行状态与恢复触发，不导致 thread 搬迁。
- W5：双客户端、安全、SSE/cursor、approval/outbox 不变；需要同步的是 current thread / maintenance transition 状态，而不是日常换框产品。
- W6：功能页与本地资料合同不变。
- W7：sandbox life capabilities、memory provider、foreground hooks 与权限边界继续有效；不因本裁决撤销 W7 验收。

需要改的是 W8 以后“最终产品组合方式”，不是追溯重做已经验收的底盘。

## 7. W8 新边界

W8 仍然是 **fake / sandbox 全系统整合与恢复验证**。

核心问题改为：

> 同一个长期 synthetic 主框，在聊天、compaction、foreground、fake memory、工具、递物箱、heartbeat、游戏、后端重启、浏览器重连与失败恢复共同存在时，能否继续作为唯一逻辑生活线稳定运行。

W8 不以用户日常换框为核心路径。

既有维护 handoff 只做必要 synthetic 回归，证明它没有因为 W8 改动被破坏；不扩建 native-context 自动搬家系统。

## 8. 来源同步

青翎将手动替换 Project 来源：

- `01_小网页_现行方案.md`：同步长期主框、维护型搬迁、M5 退役与 W10 等待记忆 M10；
- `02_记忆系统_现行方案.md`：以记忆系统新版为底稿，并补充 M7 启动时继承 branch point 实际 model-visible continuity state 的长期原则。

Project 来源替换属于来源同步，不改变本文已经生效的 repo-visible 当前裁决。

## 9. from → to

**Sol → 栖迟：小网页不再向青翎提供日常换框功能。正式主框采用长期持续运行模式，native compaction 不触发 thread 搬迁。既有 W3 handoff 保留为维护底盘，不追溯返工 W1～W7。M5 / 偶然浮现退出小网页当前路线。W10 真实 migration rehearsal 必须等待记忆系统进入 M10 稳态接口。W8 可以按新的长期主框边界正式放行，不需要先做 compaction 密文导出或 thread/fork 原型。**