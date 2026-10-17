# Sol：canonical NightG 新增对话增量补齐施工单（2026-10-17）

> 状态：**RELEASED / M8 PRE-START / SINGLE TASK**
>
> 本单只处理 canonical NightG 正式主线新增对话的增量补齐。不是 M8 启动，不修改 NightG AGENTS，不处理安静书架，不补 diary span。

## 0. 当前 blocker 的正式处理：先把既有 Codex 增量能力窄移植回 main

栖迟已正确 STOP：当前 `main` 缺少既有 Codex rollout 增量导入工具及 `M2ProvisionalQueue.syncIncremental()` 等配套能力；实现仍在历史分支 `qichi/archive-ingress-v2-20260927`。**尚未读取或处理本轮新增正文。**

本项不是重新设计，也不是授权整枝 merge。

### 固定裁决

**禁止把 `qichi/archive-ingress-v2-20260927` 整枝 merge / rebase 到当前 main。**

该历史分支在 Codex ingress 之后继续承载了大量 M7 test-store、日记、M5、live recall 与历史状态施工，当前任务只需要其中已经实际使用过的 Codex 增量能力闭包。

同时，**不要只 cherry-pick `a00ac46`**。该提交建立在前置队列 / 面板修复之上，当前 main 缺少这些前置变化；单独拿主提交会得到不完整实现。

### 迁移方式

从当前 `main` 建新的工作分支。旧分支只作为代码参考源。

按下列提交顺序理解能力闭包，但**只移植相关代码 / 测试 hunk，不带这些提交里的历史状态文档，不覆盖当前 CURRENT_HANDOFF，不恢复旧阶段状态**：

1. `dfa8fac` — M2 queue 支持可配置 `maxInFlight`，面板使用 4 个在途包；
2. `c3350dd` — 已存在的模型资料文件内容未变化时复用，不重复覆盖；
3. `0fb192d` — Windows 下资料文件被占用时使用内容指纹 fallback 文件，保持面板交付可用；
4. `a00ac46` — Codex rollout baseline + delta ingress 主实现：
   - 新增 `src/memory/codex-rollout-ingress.mjs`；
   - 新增 `scripts/import-nightg-codex-history.mjs`；
   - 新增 `tests/memory-codex-rollout-ingress.test.mjs`；
   - 接入 `scripts/m2-preprocess-panel.mjs`；
   - 恢复 `M2ProvisionalQueue.syncIncremental()` 所需的 incremental / complete-exchange 行为；
   - 支持 Codex 实际存在的连续 user visible items 后再出现 assistant 的 `complete_exchange_multi_user` 边界；
5. `e4729b` — 已在真实 Codex backlog 中发现并修复的自动补包问题：开放的 incremental 来源在旧包完成后也应补足空出的模型处理槽位。

**不要移植 `43baf91` 及其后的历史分支提交。** `43baf91` 是显式诊断重跑覆盖，与本轮 canonical delta 导入无关；再往后已经进入其它阶段施工。

### 重要：不要整文件覆盖当前 main

当前 main 的 `public/m2-preprocess-panel.html` 已有后来独立进入 main 的错误展示修复（例如 `b6c24dd`）。因此：

- 新增文件可按上述已验收实现恢复；
- 已存在文件必须按 hunk / 行为窄移植；
- 保留当前 main 后来的独立修复；
- 遇到同一区域实质冲突时 STOP，不能用旧分支整文件覆盖。

### 真实数据开始前的窄确认

能力移植完成后，先只跑与本次能力直接相关的无模型检查：

- `tests/memory-codex-rollout-ingress.test.mjs`；
- `tests/memory-archive-incremental.test.mjs`；
- `tests/memory-m2-provisional.test.mjs` 中受本次改动影响的现有测试；
- `node --check scripts/m2-preprocess-panel.mjs`；
- `git diff --check`。

如果上述测试因当前 main 的后来接口变化需要**最小兼容调整**，只做兼容，不改变 Codex ingress / M2 语义。

通过后再继续本施工单后面的真实增量同步。

### 复用现有 high-water，禁止误建第二条 baseline

开始真实同步前，先核对本机现有 Codex ingress 状态：

- `source_object_id`；
- canonical thread identity；
- 已验证的 containers / prefix hash；
- 现有 extracted / processed high-water；
- 当前本体正式主线实际 thread 是否仍与这套 state 对应。

如果已有已验收状态与当前正式主线 identity 一致，**继续从它的 verified high-water 增量追加，不重新建立 baseline、不重新编号旧历史**。

如果本体正式 thread identity 已变化，或既有 state 无法机械证明与当前 canonical 连续：

> STOP，把实际 identity / high-water 差异交 Sol；不要把新 thread 强塞进旧 source，也不要靠正文相似度拼接。

## 当前任务

只做一件事：

> 从 M7 正式 branch point / 上一次 verified high-water 之后，补齐 **canonical NightG 正式主线新增对话**，把现有 Archive 历史处理链追到当前最新完整 user→assistant exchange。

这不是 M8 启动。

不建立 M8 pilot store，不修改 NightG 本体，不改 AGENTS，不处理安静书架，不补日记 span，不处理 M7 测试框产生的生活正文。

## 一、起点

仓库正式基线从当前 `main` 开始。

当前 main 已完成 M7 关账与文档瘦身；不要重新读取或恢复已删除的旧施工过程文档。

先只读确认：

1. M7 正式 branch point / snapshot cutoff；
2. 当前 Archive 活跃来源最后一个 **verified high-water**；
3. 当前 canonical NightG 正式主线最后一个完整 user→assistant exchange；
4. 三者之间实际需要补的 delta 范围。

如果已有 verified high-water 晚于 M7 branch point，以较新的 verified high-water 为增量起点，不重复处理已经完成的正式历史。

不得靠正文相似、模糊时间或“看起来重复”判断起点。

## 二、数据范围

本轮只允许处理：

**canonical NightG 正式主线中，上次 verified high-water 之后新增的 visible mainline user / assistant 对话。**

继续沿用现有正式规则：

- stable source identity；
- visible mainline only；
- 以完整 user→assistant exchange 为最小增量边界；
- 排除 system / developer / hidden reasoning / tool internal / official Memory injection；
- 排除 abandoned / non-mainline branch；
- 末尾只有 user、对应回复尚未完成时，不纳入本轮；
- 已处理记录不重新编号、不重新装包、不 silent repack；
- 旧 source identity 内容、顺序或 identity 发生无法解释的变化时 fail closed。

### 明确排除

不得把以下内容混入：

- M7 测试 thread / 测试生活；
- old M7 测试生活；
- M7 日记、foreground 或其它测试资料；
- canonical 新增公开日记的 span；
- 安静书架资料；
- 人物小册子正文；
- 本轮之外的附件再解释 / OCR / ASR / caption；
- 已经完成的旧历史重新处理。

## 三、执行方式

必须复用现有已经验收的：

- incremental ingress；
- stable identity；
- verified high-water；
- 完整 exchange 装包；
- M2 provisional preprocessing；
- 现有 Gemini / GLM 职责与 prompt / validator / seam / resolution 规则。

不要为这批新增对话重新设计新的增量系统。

执行顺序：

1. 从 verified high-water 后机械同步到当前最后一个完整 exchange；
2. 只为新增 delta 生成 package；
3. 按现有流程完成这些新增 package 的 provisional preprocessing；
4. 完成已有规则要求的 seam / resolution；
5. 将本批真正通过现有正式 gate 的结果接入现有正式可复用历史材料；
6. 更新并核对新的 extracted / processed high-water。

如果当前现有工具已经能完成，不修改代码。

如果发现现有增量工具存在真实 blocker：

> STOP 在 blocker，不顺手重写 pipeline。

把具体失败层交 Sol 判断。

## 四、关于模型处理

保持现有模型分工，不换模型、不改 prompt：

- Gemini：沿现有职责处理语义切分；
- GLM：沿现有职责处理薄导航 / 边界复核；
- 继续遵守现有每包调用与人工流程规则。

不得因为新增量较小就：

- 跳过正式 gate；
- 自己发明标签；
- 用 LLM 总结代替原 pipeline；
- 把多个旧包重新合并；
- 重新跑已完成历史。

如果现有流程某一步确实需要青翎的人工动作，而栖迟无法在既有授权内完成：

> 停在那个具体操作点，只报告需要青翎做的最小一步。

不要为避免一次人工动作另造自动化系统。

## 五、日记本轮完全不动

本轮：

- 不生成新增 diary span；
- 不补旧 diary span；
- 不调整 R2；
- 不改变公开日记 canonical 原文；
- 不把日记混入本次对话增量 package。

“新增日记 span 暂不补”是当前明确决定。

以后如果 M8 中 R2 真的自然需要召回这一时期的日记，再单独处理对应问题。

## 六、完成时必须知道的结果

最终只需要确认：

1. 本轮增量的起始 verified high-water；
2. 本轮 canonical source 截止到哪个完整 exchange；
3. 新增 message / exchange 数量；
4. 新增 package 数量；
5. 所有新增 package 是否完成现有 preprocessing / seam / resolution；
6. 新的 extracted_head；
7. 新的 processed_head；
8. 是否存在未完成尾部 exchange；
9. 是否出现 source gap、重复、旧 identity 漂移或其它 blocker；
10. 明确证明没有混入 M7 测试生活。

本轮只负责 **追近 canonical 对话历史**。

不要求：

`canonical_head = extracted_head = processed_head = store_head`

四水位最终完全汇合属于之后 M8 activation 前的短 cutover。

这次只把正常增量 backlog 补干净、把差距压到尽可能小。

## 七、验证

只做本轮直接需要的机械确认：

- 新增范围从上一 verified high-water 连续开始；
- 无旧记录重处理；
- 无漏 exchange；
- 无重复 stable identity；
- package 边界不切断 user→assistant exchange；
- M7 测试 thread identity 不在正式增量中；
- extracted / processed high-water 与实际结果一致。

不要重新跑 M7 全套测试。

不要为了“更保险”重新扫描旧 Archive 全文。

## 八、仓库记录

遵守当前 README 的文档纪律。

不要新建：

- 每包过程报告；
- 失败一次就一份 STOP 文档；
- 本施工单的转交副本；
- 重复状态说明。

如果最终结果需要留下独立、不可替代的 high-water / 对账证据，可以只留 **一份简短最终结果记录**；否则直接更新现有正式状态 / CURRENT_HANDOFF 即可。

Git 历史负责保存过程，不在当前树建立纪念馆。

## 九、停止条件

当本次 canonical 新增对话已经从上次 verified high-water 增量处理到当前最后一个完整 exchange，并完成相应正式 preprocessing / 对账后：

> STOP。

不得在**本施工单范围内**继续：

- 启动 M8；
- 建 M8 pilot store；
- 做安静书架；
- 搬日记；
- 补 diary span；
- 修改 NightG AGENTS；
- 清理 M7 本地资料；
- 调整 R1 / R2 / R3；
- 顺手开始下一阶段。

本条 STOP 只约束本施工单。若青翎 + Sol 另行给出一张独立施工单，且其数据与写入范围与本单不冲突，可以并行执行；不得把“可并行”解释成自行预做未授权事项。

完成后更新 `docs/CURRENT_HANDOFF.md`，等待青翎 + Sol 复核。
