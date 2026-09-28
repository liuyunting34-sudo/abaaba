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
- 当前资料事实：
  - Chat：新版 v2 四份 JSONL + manifest 已从原始导出重生成并完成机械对账；PKG-0001～0006 已完成 A/B/C/D 修复；PKG-0007 clean canary 已接受；PKG-0008 / 0009 已各完成一次 Gemini v2 + GLM v3，两包均为稀疏 `FLAGGED`，两条左 seam 均自动 MERGE 且无 conflict，等待 Sol 复核；
  - Codex：正式 stable-identity / baseline+delta ingress 尚未实现，历史 backlog 尚未进入 Archive 预处理；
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
- 最新审核：`docs/memory/Sol_Chat重清洗_M2面板与Codex增量入口审核_20260928.md`。
- Chat 真实生产 canary 新阻塞：栖迟记录 `docs/memory/栖迟_Chat前六包异常密度与裁决流程阻塞_20260928.md`（worker branch head `e3fdf6cbc0ccaf370ae417463bddb63b0630c60a`）。
- Sol 最新阻塞裁决：`docs/memory/Sol_Chat前六包高密度FLAGGED阻塞裁决_20260928.md`。
- Sol A/B/C/D 集中语义裁决：`docs/memory/Sol_Chat前六包A_B_C_D集中语义裁决_20260928.md`（commit `d3f50c9ff618b9f665b76f55ee18b655c00893e4`）。
- 栖迟窄施工交接：`docs/memory/栖迟_Chat前六包薄审查包与frontier_seam修正交接_20260928.md`；实现 commit `bbeb17c`，repo-safe 清单为 `docs/memory/Chat_PK0001-0006_FLAGGED_review_manifest_20260928.json`。
- Sol SEAM-003 最终裁决：`docs/memory/Sol_Chat_SEAM003最终裁决与PKG0007单包canary放行_20260928.md`（commit `a2c99acd70dcf9f2f634d7e7f0132d23850ec0d9`）。精确边界确认是 user turn → 其直接 NightG reply，最终 **MERGE_ACROSS_BLOCK**；这不是封闭 Chat backlog 的 packer bug。
- Sol PKG-0007 canary 复核：`docs/memory/Sol_Chat_PKG0007_canary复核与0008_0009有限并行放行_20260928.md`（commit `9ae2aa1024179aa247466c1933878436f661858d`）。
- 当前 Chat canary 结论：**PKG-0008 / 0009 VALID RESULTS / SPARSE FLAGGED / WAITING SOL REVIEW**。这不是提交顺序问题：两包各有且仅有 2 个 valid attempts、warning 0；0007→0008 与 0008→0009 seam 均自动 `MERGE_ACROSS_BLOCK`、`conflicts=[]`。0008 为 9 slices、mixture 1、suggested cut 1；0009 为 11 slices、mixture 1、suggested cuts 2。
- 当前 from → to：**栖迟 → Sol：复核 PKG-0008 / 0009 的 7 个局部 FLAGGED 点，判定普通内容相关稀疏出口或系统性回归，并给出可机械落盘的 resolution 与后续放行范围**。工作分支交接为 `docs/memory/栖迟_Chat_PKG0008_0009_FLAGGED结果与薄审查包交接_20260928.md`，repo-safe 清单为 `docs/memory/Chat_PKG0008-0009_FLAGGED_review_manifest_20260928.json`（head `8a9df911610ccb88b6ef9d02e4079e5ec2458059`）。私有薄审查包由青翎从本机提供给 Sol：`C:\Users\86130\Documents\黑风寨养熊基地\abaaba\.local\chat-v2-20260928\sol-review\Sol_Chat_PKG0008-0009_FLAGGED_review_bundle.txt`，SHA-256 `e9b2e941542a0f003cb8f1e48e27f34769564518bdc9ba107fedd9ae7607acc5`，37172 bytes。
- 整张施工单上一轮审核结论仍为 **RETURN FOR MINIMAL FIX**：Chat v2 / M2 基础子项已接受，Codex stable identity / baseline + delta / high-water 入口仍未完成。
- working branch：`qichi/archive-ingress-v2-20260927`；当前交接 head：`8a9df911610ccb88b6ef9d02e4079e5ec2458059`；PKG-0008 / 0009 FLAGGED 结果 commit：`8a9df911610ccb88b6ef9d02e4079e5ec2458059`。
- 已接受且本次不重开的子项：Chat v2 重清洗与真实机械对账；M2 面板 / 软目标 packing / exchange + halo / 手动增量操作。
- 当前**活动动作**是 Sol 对 PKG-0008 / 0009 做稀疏边界复核；两包不重跑，后续 Chat package 暂停，Codex 入口仍后置。
- 本轮完成事实：
  1. Gemini prompt 升 v2，GLM prompt 升 v3，seam-derived 升 v2；原始 Gemini / GLM 输出与旧 seam 均保留；
  2. PKG-0001/0002/0005 已写 Sol-approved `REPLACE_SEGMENTS`，PKG-0003 已写 `ACCEPT_SEGMENTS`；PKG-0006 保持完成；
  3. repo-safe manifest 已补 SEAM-003 精确 core 边界 ID，私有审查包正文与 SHA-256 未改变；
  4. SEAM-003 resolution 已落盘，PKG-0004 与前六包全部 `provisional-complete`；
  5. PKG-0007 的 Gemini v2 与 GLM v3 各一次均通过合同，无 warning；boundary PASS，mixture 0，suggested cut 0，左 seam 自动 MERGE；
  6. PKG-0008 / 0009 已各完成一次 Gemini v2 + GLM v3，均为 `FLAGGED`；两包共 7 个局部复核点与 7 个原文窗口，repo-safe 清单不含正文、tags、entities、anchor 或模型原答；私有薄审查包只留本机；Codex 未施工，M7 未开始。
- 青翎人工处理顺序仍为：**Chat 先，Codex 后**。当前先关闭 Chat canary 阻塞；Codex 对话仍在自然增长，正式 baseline / delta 入口稍后继续。
- stop：旧 `Sol_Archive三入口长期预处理与Chat全量入口施工单_20260926.md` 仍保留历史价值，但冲突内容不得作为当前执行规则；不批量调用 Gemini / GLM；不接真实 NightG M7 snapshot；不开始 M8/M9。

## 小网页

- 当前状态：**沿既有 W7 协调继续；本次交接未改变小网页状态**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`
- 本次无新的小网页 from → to 变更。

---

更新时间：2026-09-28
更新者：栖迟（PKG-0008 / 0009 已完成并进入稀疏 FLAGGED 复核；提交顺序非原因；M7 继续未放行）
