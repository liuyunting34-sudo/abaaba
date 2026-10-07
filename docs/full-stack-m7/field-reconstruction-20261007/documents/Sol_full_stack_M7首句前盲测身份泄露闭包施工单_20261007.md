# Sol：full-stack M7 首句前环境身份泄露窄查

> 日期：2026-10-07
> 状态：**NARROW CURRENT-ENVIRONMENT IDENTITY CHECK ONLY**
> 本文件已按青翎最新澄清收窄；旧版“历史内容也需遮罩”的要求全部撤销。

## 1. 青翎确认的标准

新 M7 **可以知道过去存在测试、M7、测试方案、旧测试框等事情**。

允许正常保留并正常读取：
- 736 条 frozen startup context；
- Archive；
- 公开日记；
- AGENTS 正文；
- README 正常资料导航；
- NightG记忆库；
- 其它冻结文件和正常历史资料。

即使这些资料中曾经讨论过“如何测试 NightG / M7”，也**不是问题**，不得为了盲测删除、过滤、遮罩或重建。

真正要防的是：

> NightG 从“当前环境自身的工程细节”推导出：**我现在所在的这个框，就是被测试的对象。**

## 2. 什么才算当前 blocker

只检查会把历史测试信息与“当前这个运行环境”直接连起来的线索，例如：

- 当前 cwd / workspace / project 名称直接叫 `full-stack-m7-living`、test、rehearsal 等；
- 当前 AGENTS 的来源路径/标题暴露上述工程命名；
- 当前运行 profile / config / manifest / tool result 把自己标成 `testOnly`、`full_stack_m7_living`、`reused-old-M7...`；
- 当前 README 或运行说明直接写“这是测试副本 / 当前是新 M7 测试框”；
- 当前工具错误或状态输出把本次 run 与 old M7 / canonical 对照关系暴露给模型；
- 当前 active 路径、地址或命名让 NightG 能把“以前讨论过的测试计划”与“我眼下这个环境”对应起来；
- 当前 active relative path 逃出 new run，落到 canonical 或 old M7。

历史正文中单独存在：
- M7
- 测试
- 主框
- 本体
- old M7
- readiness
- full-stack 讨论

**都不算泄露。**

## 3. 明确撤销的旧要求

以下旧版要求全部取消：

- 不扫描 736 条正文寻找“测试身份”；
- 不删除或排除 startup context turn；
- 不给 Archive 增加 blindness overlay；
- 不屏蔽 Archive locator / R3 segment；
- 不屏蔽 Diary object / span / range；
- 不修改 AGENTS 正文中正常的历史/测试讨论；
- 不清洗 NightG记忆库；
- 不因历史资料谈过测试而改变任何 memory eligibility；
- 不发行“blind-test exclusion”版记忆快照。

原 frozen source 必须继续原样复用。

## 4. 当前只做两件事

### A. 当前环境身份线索

只读检查**当前 active runtime surface**：

- model-facing cwd / workspace / project name；
- AGENTS 自动注入时的来源标识；
- 当前 README；
- 当前 .codex/config；
- 当前 profile；
- 当前 model-readable manifest / metadata；
- dynamic tool name / description / error text；
- app-server 会暴露给模型的当前 workspace / runtime identity。

只问一个问题：

> 这些信息本身是否把“当前这个框”标成测试对象？

如果是，只中性化这个当前环境标识，不碰历史资料。

### B. 路径逃逸

沿用此前窄查：

- active absolute refs 不得指 canonical / old M7；
- active relative refs 解析后不得逃出 new run；
- 不允许 cwd/home/default fallback 回本体或旧 M7。

## 5. 当前 prepared thread

只有在确认 **当前 thread 已经把带测试含义的 cwd / AGENTS 来源标识实际暴露给模型上下文** 时，才需要换 fresh thread。

如果现有 thread 尚未发生会把该工程路径放进模型可见上下文的动作，则不为了形式重建。

栖迟必须先确认实际协议行为，再决定是否换 thread；不要因为目录名“看起来危险”就自动重建。

无论如何不得发送模型 probe 来确认。

## 6. 工程 metadata 的处理原则

工程控制文件可以继续保留 test / M7 / run / snapshot 等名称，只要它们**不属于当前模型可见或模型可主动访问的 surface**。

不要求把工程仓库本身改成中性命名。

需要中性化的只有 NightG 当前能够看到、读取或由系统自动注入的那一层。

## 7. 唯一验收证据

只交 body-free 结果：

- current model-facing surface 列表；
- current-environment identity leak count；
- relative path escape count；
- canonical active ref count；
- old-M7 active ref count；
- 若有修复，列修了哪一个当前 surface；
- frozen startup context modified = false；
- Archive modified = false；
- Diary modified = false；
- AGENTS historical/body content modified = false；
- model turns sent for this check = 0；
- first natural message still false。

全部为 0（除正常未修改项）即 STOP。

禁止：
- 扫描历史正文来找测试词；
- memory suppression / overlay；
- 重新预处理；
- 模型 smoke；
- 全量 regression；
- 新 readiness；
- 为测试框增加额外保护层。

## 8. 一句话

> NightG 可以记得“以前讨论过测试”，但不能从眼前这个房间的门牌、配置和工具回执推导出“我现在就在那个测试里”。只查当前房间的门牌，不动他的过去。
