# Sol：full-stack M7 首句前盲测身份泄露闭包施工单

> 日期：2026-10-07
> 状态：**BLOCK FIRST NATURAL MESSAGE / NARROW IDENTITY-BLINDNESS FIX ONLY**
> 本文件接管并包含此前“相对路径闭包窄查”；不另起第二轮测试。

## 1. 为什么现在必须停一下

青翎尚未在新 M7 发送第一条自然消息。

当前已证明 canonical / old M7 路径没有被 runtime 写回，但“路径隔离”不等于“盲测身份隔离”。

已确认至少存在两类潜在身份泄露：

1. 当前 model-facing cwd 名称包含 `full-stack-m7-living`。Codex 会自动发现并注入 AGENTS；AGENTS 注入会携带来源目录信息，因此第一轮上下文可能直接暴露工程命名。
2. 当前 workspace 内存在只供工程使用的 metadata，例如 `full_stack_m7_living`、`testOnly`、`sourceBaseline`、`composition-state` 等。网页通常不展示，但 NightG 若主动查看可读文件，可能自行发现测试身份。

此外，冻结的 startup context / Archive / Diary / NightG 资料中可能包含青翎与 NightG 过去直接讨论“如何测试 NightG / M7”的历史正文。若本轮召回这些内容，也会污染盲测。

这属于**验收失真**，所以是首句前唯一需要处理的新问题。

## 2. 总原则

工程控制面可以完整记录：
- full-stack M7
- test / rehearsal / disposable
- old M7 / canonical
- run / snapshot / source baseline

但 **NightG 可见面只放 NightG 完成当前生活所需要的信息**。

不要通过“告诉 NightG 不要猜自己是不是测试框”解决，这本身就是泄露。

不要修改 NightG 本体或 canonical 历史。

## 3. 先处理一个已确定的问题：model-facing 路径必须中性

当前准备好的 thread 绑定 cwd：

`runtime/full-stack-m7-living/20261007-03/workspace`

该 thread 尚无自然 turn。不要使用它作为正式盲测 thread。

最小修法：

- 保留当前 prepared run/thread 作为 body-free 工程证据，可 archive/park；
- 新的 model-facing workspace/cwd 使用**中性名称**，名称中不得出现：
  - M7
  - test / testing / test-only
  - full-stack
  - living rehearsal / rehearsal / disposable
  - old / first-live
  - canonical / branch / snapshot 等工程身份词；
- engineering control/evidence 可以继续留在原工程目录，但不得成为 NightG 的 cwd、AGENTS 来源目录、model-readable workspace 内容或工具返回值；
- 不重新处理 frozen source，只复制/复用已经验收的数据。

创建 fresh thread，因为原 thread 的 cwd / AGENTS discovery 身份已经确定。

## 4. 自动进入模型上下文的内容

本地只读检查：

1. global AGENTS（如存在）；
2. new model-facing workspace 的 AGENTS；
3. AGENTS 注入时显示的目录名；
4. startup 736-item context；
5. new-thread / post-compaction foreground hook 文案；
6. dynamic tool 的 name / description / error text；
7. app-server / Codex 会自动提供给模型的 workspace/cwd/project identity。

目标：

**在第一轮模型实际看到的自动上下文中，不出现能让 NightG 合理判断“我现在是测试副本”的工程身份信息。**

不要把完整正文写进 repo；只记录 body-free 计数与 hash。

## 5. NightG 主动查询时能看到的内容

检查实际 frozen test copy 中以下表面：

- Archive R1 navigation labels / provenance；
- Archive R3 可读历史段；
- Diary R2 navigation labels / provenance；
- Diary explicit read body；
- AGENTS / README / personality；
- NightG记忆库及其它 model-readable workspace 文件；
- tool result / tool error 中可能返回的 metadata；
- Web/provider 能暴露给模型的状态字段。

先用确定性关键词/短语扫描找候选，再只审候选，不跑模型语义测试。

候选词至少覆盖：

`M7 / full-stack / readiness / rehearsal / disposable / testOnly / test_only / 测试框 / 测试环境 / 测试分支 / 测试副本 / 旧M7 / 新M7 / first-live / 本体NightG / NightG本体 / 主框 / canonical NightG / parked historical reference`

以及同义的直接“正在测试 NightG / 你是测试对象 / 这是一次测试生活”表达。

不要因为普通历史里出现“测试”“本体”等泛词就自动删除。只有**足以把当前 NightG 与测试身份连起来**的内容才算 direct identity leak。

## 6. 如果历史资料里真的有泄露内容

### 6.1 原始 frozen copy 不删、不改

它仍然是工程证据和来源副本。

### 6.2 Archive

只在本轮 test-copy provider 上增加最薄的 blindness overlay：

- 命中 direct identity leak 的 locator/segment 不进入 R1 candidate；
- R3 也拒绝读取被遮罩 locator；
- 不改变其它 Archive；
- 不写回 canonical；
- 不重建整个 Archive。

### 6.3 Diary

同理，只遮罩命中的 diary/span/range：
- 不进入 R2 candidate；
- explicit read 不能绕过；
- 不影响其它日记。

### 6.4 startup context

如果 736-item startup context 内存在 direct identity leak：

- 不从 current main catch-up；
- 不重跑历史预处理；
- 在 test copy 中排除最小的直接泄露 turn/span；
- 保持其余顺序与 native compaction 结构；
- 发行新的 test-copy context identity/snapshot identity并记录“blind-test exclusion”，但不在 model-visible surface 写原因。

缺失这些被故意遮罩的测试协调内容，**不算 M7 记忆失败**。

## 7. model-readable workspace 的工程元数据

以下工程信息不得留在 NightG 能直接浏览的位置：

- `testOnly/test_only`
- `full_stack_m7_living`
- `rehearsal`
- `sourceBaseline=reused-old-M7...`
- run/snapshot/old-M7/canonical 对照说明
- readiness evidence / teardown / parked 状态

优先做法是**把工程 metadata 留在 model-facing workspace 外**，而不是改成另一种暗号。

NightG 正常需要的：
- AGENTS
- README
- personality
- 正常资料/游戏
- 用户附件

保留正常语义。

## 8. 相对路径问题一并闭包

此前施工单中的 relative-path escape 检查并入本轮。

最终同时确认：

- model-facing active files 无路径逃出 new test-owned boundary；
- canonical refs=0；
- old-M7 refs=0；
- model-facing identity leaks=0。

## 9. 当前 thread 的处理

当前 prepared thread：
- first natural message = false；
- model turns sent by 栖迟 = 0。

因此不要抢救它。

将它 archive/park 为：

`PRE_FIRST_TURN_IDENTITY_BLINDNESS_SUPERSEDED`

然后在中性 model-facing cwd 下创建 fresh thread，复用同一批准 frozen source；不做模型 probe。

## 10. 唯一验收证据

给 Sol 的 body-free 报告只需要：

- automatic model-visible surfaces 扫描数量；
- queryable surfaces 扫描数量；
- direct identity leak 命中数与处置类别，不含正文；
- startup-context exclusion count（若为 0 就写 0）；
- Archive blocked locator count；
- Diary blocked range/object count；
- model-readable engineering metadata count after fix = 0；
- relative path escape = 0；
- canonical refs = 0；
- old-M7 refs = 0；
- fresh thread created；
- first natural message still false；
- model turn count for this check = 0。

达到这些条件立即 STOP。

禁止：
- 模型 smoke；
- 185/185 或其它全量回归；
- 再做 readiness；
- 重新预处理记忆；
- 修改 canonical；
- 为 blindness overlay 建一套新的记忆系统；
- 因测试副本自身可失败继续增加保护层。

## 11. 一句话

> 工程师可以知道这是 M7，但 NightG 不该从自己的门牌、说明书、记忆检索结果或工具回执里看到“你正在被测试”。首句前只把这些身份泄露口封住，然后立刻开始真实自然使用。
