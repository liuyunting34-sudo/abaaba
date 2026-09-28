# CURRENT HANDOFF

> 固定交接入口。只写“现在该去哪儿看”，不承担完整历史。
>
> 收到青翎“去仓库看看”后，先读仓库根 README，再读本文件。

## 记忆系统

- 当前阶段基线：**M6_ACCEPTED_CLOSED**。M6 merge：PR #7 / `f17003fb4e4889fa676d8ad9397738340601e83d`。
- M6 最终验收：`docs/memory/Sol_M6最终验收与关账_20260927.md`。
- M7～M9 设计入口：`docs/memory/Sol_M7_M9重构最终收口_20260927.md`。
- M7 的 M6-specific prerequisite：**CLEARED**。
- M7 当前状态：**M7_DATA_NOT_READY / NOT RELEASED**。M6 通过不等于自动开始 M7。
- 青翎已确认当前资料事实：
  - Chat：四份旧合同 JSONL 已存在，但人工 provisional preprocessing 完成包数为 **0**；
  - Codex：历史对话尚未提取；
  - Web：当前没有正式 Web-era 历史，`web_current_history = none`。
- M7 准入事实记录：`docs/memory/Sol_M7准入事实澄清与并行准备裁决_20260927.md`。此前 `Sol_M7开工前准入核对与本机资料盘点任务_20260927.md` 已被青翎直接提供的事实替代，不执行。
- Archive 最新设计裁决：附件规则见 `docs/memory/Sol_Archive附件占位符与活跃来源增量入口裁决_20260927.md`；持续增长来源与正式 cutover 见 `docs/memory/Sol_Archive持续增量与共同起点切换最终裁决_20260927.md`；长期日常装包与 compaction 连续性见 `docs/memory/Sol_Archive日常增量装包与compaction连续性最终裁决_20260927.md`。
  - 附件长期只保留类型占位符与原始出现顺序；
  - 不把 filename / size / width / height / path / URL / asset ID 当长期 Archive 必需信息；
  - Chat 需要按新版合同从原始导出重新清洗；
  - M2 面板只调整 ingress 与给 Gemini / GLM 的资料呈现，不重写 CORE / halo / seam 主算法；
  - Codex 必须支持“首次全量基线 + 后续增量同步 + stable high-water”，不能因新增消息从头重做；
  - 平时允许 canonical / extracted / processed / store 四条水位错开；M7、M8、M9 等正式 cutover 前先追近，再在短切换窗口内补齐最后 delta，使四条水位汇合到同一 canonical identity；
  - 约 40k CORE + 约 5k halo 只是历史回填 / 批量处理的效率目标，不是最低门槛或绝对上限；活跃来源不做自动 compaction / continuity 检测，由青翎手动发起“同步新增并生成待处理包”，程序只从上一 verified high-water 读取新增 delta，按约 40k 软目标切包，并允许本次最后不足 40k 的完整剩余形成短尾包；
  - 稳态切包以完整 user→assistant exchange 为最小边界，不切断单条消息，也不在青翎 user 发言后、NightG 回复前断包；halo 同样按完整 exchange 扩展；
  - M7 的 branch point 必须就是测试正式启动时与当前 canonical NightG 完全相同的共同历史起点，之后两边才分叉；M8/M9 及以后任何正式切换沿用同一语义。
- Project 来源 02：**已由青翎重新上传为当前版本**；orphan `CLAIMED`、附件类型占位符、持续增量 high-water、共同起点 cutover、手动日常增量处理，以及 §3.1 当前 CORE / halo 软目标与完整 exchange 规则均已进入现行来源。
- 当前正式施工单：`docs/memory/Sol_Chat重清洗_M2面板与持续增量入口正式施工单_20260927.md`。
- 施工单 commit：`34848e25bb340f10b2d3071241b54178ad167c95`。
- from → to：**Sol → 栖迟 / Chat 重清洗 + M2 面板修改 + Codex 持续增量入口底座**。
- 当前阶段检查点：`docs/memory/栖迟_Chat重清洗与M2面板阶段检查点_20260928.md`。
- 当前真实处理阻塞：`docs/memory/栖迟_Chat前六包异常密度与裁决流程阻塞_20260928.md`。前六包 `5/6` 等待人工裁决，已不符合稀疏异常假设；`PKG-0007`～`PKG-0009` 暂不送模型，等待 Sol 裁决薄合同 / seam 规则或批量审查路线。
- 已完成：Chat v2 cleaner、四份真实 JSONL / manifest 重生成与机械对账、M2 v2 ingress / exchange 边界 / 附件占位、真实面板导入与 `PKG-0001` 人工打开 smoke。实现提交为 `8e01acf`、`567add2`。
- 当前未完成：Codex stable identity / baseline + delta / high-water 入口与真实格式 smoke；因此 owner 仍为栖迟，尚未把整张施工单交回 Sol。
- 栖迟当前正式施工范围：
  1. 新版 Chat cleaner + 四份 JSONL / manifest 重生成与机械对账；
  2. M2 面板支持结构化附件类型，并在模型资料中渲染 `[图片]/[视频]/[音频]/[文件]/[附件]`；面板保持简单，只提供手动增量同步/切包动作，不自动检测 compaction；切包按完整 user→assistant exchange，40k / 5k 仅为软目标；
  3. Codex 最小真实格式探测后，实现首次全量 + 后续增量 + stable identity / high-water mark 的 normalized Archive ingress，并能对账 canonical_head / extracted_head / processed_head；
  4. 不批量调用 Gemini / GLM，不开始 M7。
- 青翎人工处理顺序仍为：**Chat 先，Codex 后**。工程能力无需等 Chat 全部处理完才开始准备 Codex 增量入口。
- stop：旧 `Sol_Archive三入口长期预处理与Chat全量入口施工单_20260926.md` 仍保留历史价值，但冲突内容不得作为当前执行规则；不批量调用 Gemini / GLM；不接真实 NightG M7 snapshot；不开始 M8/M9。

## 小网页

- 当前状态：**沿既有 W7 协调继续；本次交接未改变小网页状态**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`
- 本次无新的小网页 from → to 变更。

---

更新时间：2026-09-28
更新者：栖迟（Chat 重清洗与 M2 面板阶段检查点；Codex 增量入口待施工；M7 继续未放行）
