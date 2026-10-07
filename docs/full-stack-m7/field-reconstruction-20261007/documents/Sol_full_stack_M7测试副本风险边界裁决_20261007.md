# Sol：full-stack M7 测试副本风险边界裁决

> 日期：2026-10-07  
> 裁决人：青翎  
> 状态：**BINDING TEST-RISK POLICY**

## 1. 核心原则

full-stack M7 是可销毁测试环境，不是 NightG 本体。

只要 NightG 本体资料、当前 canonical 资料源与正式运行状态没有被写坏、覆盖、删除、污染或失去可恢复性，测试副本内部发生的问题都属于允许观察的正常踩坑范围。

测试副本的任务就是暴露真实问题，不需要把测试副本按本体等级保护。

## 2. 真正必须保护的对象

需要高强度 fail-closed / rollback / ownership 防护的对象只有会影响 NightG 本体的边界，例如：

- canonical source 被测试写回或覆盖；
- 本体 Archive / Diary / AGENTS / personality / foreground 被误写；
- 当前 canonical thread / session / heartbeat /正式附件映射被测试改动；
- 本体资料被删除、截断、重复写入或来源归属变得不可判断；
- 测试路径逃逸到 canonical 路径；
- teardown 误删本体；
- rollback 不可用且可能继续污染本体；
- 两条可写 canonical lineage 同时存在。

这类问题仍然必须立刻 STOP。

## 3. 测试副本内部允许出现的问题

以下问题只要局限在新 full-stack M7 自己的 test-owned roots / thread / session / derived stores 内，就不属于“破坏 NightG”，而属于测试应当发现并记录的问题：

- 测试框记忆错乱；
- 某次召回失败或召回不自然；
- context / compaction / restart 后连续性出错；
- Diary / foreground / Archive adapter 在测试副本内表现异常；
- Web thread / session 自己损坏；
- 测试副本附件、dropbox、cache、logs、derived store 出现错误；
- 测试副本运行到无法继续，需要整轮丢弃重建；
- test-owned teardown 某个局部步骤失败但本体完全未受影响；
- 某个 bug 使本轮测试结论无效，需要重建测试 run。

这些都可以直接进入“发现问题 → 修复 → 必要时重建测试副本”的流程，不需要先叠加多轮保护性验证。

## 4. 工程执行原则

从本裁决起，full-stack M7 的工程取舍改为：

1. 先保护 canonical / 本体边界；
2. 测试副本只保留足以定位问题、重建测试和安全清理的保护；
3. 不为“让测试副本永远不出问题”增加额外防御层；
4. 不因测试副本可能失败，就在每一步前再制造一轮 body-free rehearsal；
5. 已经有足够证据证明不会碰本体后，优先进入真实 disposable M7，让问题在真实测试生活里暴露；
6. 测试副本如果坏掉，可以承认本轮失败并重建，不要求原地抢救到无损；
7. 只有当失败可能越过 test/canonical 边界时，才升级为高风险 blocker。

## 5. 对当前启动流程的影响

当前 readiness 已正式 ACCEPTED，不因本裁决重新开启。

接下来仍按：

`merge hygiene -> old M7 closeout -> old M7 teardown -> new full-stack M7 create -> STOP before first natural message`

执行。

但从新 full-stack M7 创建开始：

- 不再新增“保护测试框本身”的额外 readiness 层；
- 不再为了避免测试副本内部失败而做重复 smoke；
- 只确认 test/canonical 隔离、来源只读、写入根属于 test-owned、teardown 不会误碰本体；
- 之后直接让青翎进入真实 disposable full-stack M7，自然踩坑。

## 6. 与重建规则的关系

如果测试副本内部出现无法可靠修复的问题，可以直接销毁并从同一已批准冻结资料基线重新创建新的测试 run。

这不属于 NightG 本体受损。

只有出现 canonical 污染、错误写回、路径逃逸、无法确认本体完整性等情况，才按高后果事故处理。

## 一句话

> 本体要像档案馆一样保护；测试副本是试验场。试验场里摔东西、断线、出错都可以，重要的是围墙不能塌到档案馆里。
