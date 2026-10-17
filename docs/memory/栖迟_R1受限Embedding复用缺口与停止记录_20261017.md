# R1 受限 Embedding：复用缺口与停止记录

日期：2026-10-17；执行：栖迟。

状态：**BLOCKED: NO DIRECTLY REUSABLE PROJECT EMBEDDING CAPABILITY / NOT IMPLEMENTED / NO TESTS RUN / LOCAL ONLY / STOP**。

## 授权与结论

依据 `docs/memory/青翎转交_R1受限Embedding候选扩展施工单_20261017.md`。这是青翎转交的新明确任务：只为现有显式 Archive R1 补充受限语义候选，不恢复自动召回或卡片。

本轮只完成前置复用检查。当前工程没有查到可直接复用的 embedding 实现、项目依赖、已接线本地模型或适配接口，因此执行施工单的缺口 STOP 条款。**未实现 semantic candidate，不声称六项窄验证已通过。** 不是已证明方案不可行，也不是宣称整台电脑不存在任何 embedding 软件。

## 已核对的工程事实

- 当前工程实际链路：`src/full-stack-m7/living.mjs` 通过 `openM7ArchiveLiveRecall` 接入 Archive；`src/memory/m7-live-recall.mjs` 为显式查询、来源与日期过滤、跨来源分页包装；底层 `src/memory/m3-locator.mjs` 的 `M3Recall.search()` 调用机械 `score()`。
- 机械匹配为日期 / 来源筛选、标签完全匹配、子串、已配置别名和 ngram 字符片段重叠；按既有规则排序，每页最多三条。没有把 ngram、别名表或固定同义词冒写成 embedding。
- `package.json` 只声明 Node >=22 和项目脚本，没有 dependencies / devDependencies；检查本地项目文件，未发现项目 package-lock、requirements、pyproject 或 node_modules。当前已知远端 main 同样没有 embedding 依赖或实现。
- 对项目 `src`、`scripts`、`tests` 的 embedding / embedder / sentence-transform / transformers / onnx / fastembed / vectorize / ollama 等实现与依赖入口进行定向检索，未找到可接线能力；现有命中为人工切片提示中禁止 embedding 的文字，不是实现。工程文件清单也未发现 embedding / vector 模块或本地 ONNX / safetensors 模型。
- 已有 Python 路径用于连续对话保存与日常资料工具。Python 解释器存在不等于已具备可复用的语义向量模型；本轮未把它推定为 embedding 能力。

检索只限当前工程及其 Git 中的已知 main，不扫描用户其它工程、模型缓存或私人资料。没有读取 Archive 正文来判断内容、生成摘要或制备向量；源码中的载入函数仅静态阅读，没有调用真实 Archive / locator。

## 缺口与影响

缺少可直接接入的本地文本向量模型及其运行依赖 / 调用接口，因而无法在不新增能力的前提下证明“词法不命中但语义相关”的候选。未选择模型、下载权重、安装依赖、启用网络、接账号 / 服务、扩建索引框架或改权限。

现有机械 R1 保持不变，可继续原样使用；自然语言与薄标签措辞不同造成的漏召回风险仍在。本轮不会改善该现象，也不影响 R2 / R3 的既有行为。

需青翎 + Sol 决定的是：是否另行授权引入一项明确的本地 embedding 能力，或者提供此前已接入、可复用能力的工程入口。不是要求青翎自行挑模型或承担技术选型；本轮不自行开展选型、下载或安装。

## 结果与停止

- 仅保存施工单、此缺口记录并更新固定交接入口，提交为本地文档提交；不推送。
- 不改任何实现、数据、标签、AGENTS、日记或网页；不触发模型、检索、R3、smoke 或 full suite。六项窄验证因实现前置缺失而未执行，不标 PASS。
- 不重启 / 切换运行 checkout，不修改、删除或重建 M7 thread / runtime，不改变 Windows sandbox。
- 青翎本次明确延长测试期，覆盖此前“本轮日常试用结束后等待”的当前任务状态；但另外两项任务尚未收到，不推测或施工。此前已有结果与待观察项保持有效。
- **STOP，等待青翎 + Sol 对此缺口作决定。** 暂停自动卡 / 自动召回等既有决定不因本单改变；以后若获准补齐前置能力，再按原六项窄验证施工，不重审旧阶段。
