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
  - Chat：新版 v2 四份 JSONL + manifest 已从原始导出重生成并完成机械对账；PKG-0001～0006 已完成 A/B/C/D 修复；PKG-0007 clean canary 已接受；PKG-0008 / 0009 已按 Sol 七点裁决落盘为 7 / 11 个 resolved segments 并完成；PKG-0010 的 Gemini v3 两次真实执行出现输出合同失稳并已 supersede；Gemini task prompt 已改为 v4，0010 v4 + GLM v3 clean canary 已由 Sol 接受，Chat canary throttle 已解除；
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
- Sol PKG-0008 / 0009 稀疏 FLAGGED 裁决：`docs/memory/Sol_Chat_PKG0008_0009稀疏FLAGGED裁决与Gemini_v3最小修正_20260928.md`（commit `2d57910c0571731023644f43ff4ce4537d70da55`）。
- Sol PKG-0010 Gemini v4 复核：`docs/memory/Sol_Chat_PKG0010_Gemini_v4复核与canary节流解除_20260928.md`（commit `32751b01d8bfc0f921767e7d98b4d418561172dd`）。
- Sol PKG-0011～0013 Gemini 工具授权异常裁决：`docs/memory/Sol_Chat_PKG0011_0013_Gemini工具授权异常裁决与v5最小护栏_20260928.md`（commit `b6b0dd8e6fdab82358d065e4d31d21d09731743f`）。
- Sol v5 重测放行修正：`docs/memory/Sol_Chat_PKG0011_0013_v5重测放行修正_20260928.md`（commit `9f57a68ce3c862e13d0644d9831164632716e9ac`）。该路线随后被青翎重新审议：不改 task prompt，改由经青翎完整审阅并批准的无脚本 Skill 承担工具边界，0011～0013 已按新 Skill clean rerun。
- Sol PKG-0011～0013 集中边界裁决：`docs/memory/Sol_Chat_PKG0011_0013集中边界裁决与0014单包观察_20260928.md`（commit `3f248bcff4091d4ae5ea7d5ac7f5de1494a5ef22`）。
- Sol PKG-0014 集中裁决：`docs/memory/Sol_Chat_PKG0014集中裁决与Gemini偏粗停线_20260928.md`（commit `0db0c8d0794efa5d73927307f455541b0aa6e81e`）。
- Sol PKG-0015～0018 集中复核：`docs/memory/Sol_Chat_PKG0015_0018集中复核与批量审核恢复_20260929.md`（commit `22ef0e700d280fcb59b4f8191eebe973358f46ab`）。
- 栖迟 PKG-0016 / 0017 裁决落盘：`docs/memory/栖迟_Chat_PKG0016_0017裁决落盘与六包批次恢复_20260929.md`；repo-safe 结果为 `docs/memory/Chat_PKG0016-0017_resolution_manifest_20260929.json`。
- 栖迟 PKG-0019～0027 高密度批次交接：`docs/memory/栖迟_Chat_PKG0019_0027高密度FLAGGED三部分审核交接_20260929.md`；九包 repo-safe 结果为 `docs/memory/Chat_PKG0019-0027_batch_observation_manifest_20260929.json`。
- 当前 Chat 结论：**PKG-0019～0027 = 3 PASS / 6 FLAGGED / 29 SUGGESTED CUTS / EARLY STOP FOR SOL REVIEW**。审核材料按 11 / 11 / 7 个切点拆为三部分；PKG-0028～0030 保持 0 次提交。
- PKG-0024～0027 已按青翎要求冻结昨夜结果并复跑，详见 `docs/memory/栖迟_Chat_PKG0024_0027复跑结果与PKG0026_GLM网页失败_20260929.md`；repo-safe 结果为 `docs/memory/Chat_PKG0024-0027_rerun_observation_manifest_20260929.json`。
- Sol 最新 backfill 分流：`docs/memory/Sol_Chat全量优先与重跑_复审_难包延期分流_20260929.md`（初始 commit `cfbee168eccb3b562ebf6ec042e6dff9284d7d3f`；PKG-0019～0027 完整分流补全 commit `826a687fe19f79e8f626f339602f136e35ddac43`）。当前不再约 6 包一审，也不因普通语义 FLAGGED / 单个难包中途停线；青翎先完成普通包人工处理，栖迟随后统一盘点“无需再动 / Sol 复审 / 需一次重跑 / 未完成执行”。高密度语义争议同配置最多重跑一次；重跑后能局部裁则进 Sol 复审，仍等于整包重切则难包延期；Sol 最终裁过后不再循环重跑或复审，普通复审清仓后最后处理难包。
- 本次复跑：PKG-0024 = 1 段 / FLAGGED / 3 cuts，PKG-0025 = 7 段 / FLAGGED / 2 cuts，PKG-0027 = 9 段 / FLAGGED / 1 cut；PKG-0026 已保存 12 段 Gemini 结果，但青翎报告智谱网页端连续三次在给出可用 GLM 回答前报错，面板仍停在 `glm_review`。
- 上一轮 PKG-0024～0027 结果作为冻结对照保留，不被本次复跑覆盖；本次尚未据此修改 Skill、prompt 或流程规则。
- 栖迟施工交接：`docs/memory/栖迟_Chat_PKG0008_0009裁决落盘与PKG0010放行交接_20260928.md`；repo-safe 结果为 `docs/memory/Chat_PKG0008-0010_resolution_release_manifest_20260928.json`。0008 = 7、0009 = 11，均 `provisional-complete`。后续 v3 异常记录：`docs/memory/栖迟_Chat_PKG0010_Gemini_v3输出合同失稳分析与暂停建议_20260928.md`；v4 结果：`docs/memory/栖迟_Chat_PKG0010_Gemini_v4重测结果与Sol复核请求_20260928.md`。
- 当前 from → to：**Sol → 栖迟 / 青翎：继续完成当前 Chat 普通包人工处理，不因普通 PASS / FLAGGED 中途停线，也不再按约 6 包召回 Sol。青翎人工处理结束后，栖迟统一读取后台并整理“无需再动 / Sol 复审 / 需一次诊断性重跑 / 未完成执行”四类；需要重跑的包同配置最多重跑一次，重跑后只进入 Sol 复审或难包延期。当前 PKG-0019～0027 完整分流：0019/0020/0021 → Sol 集中复审；0022/0023 → 当轮通过；0024 → 难包延期；0025/0027 → Sol 集中复审；0026 → 保留 12 段 Gemini 复跑，只待后续补缺失 GLM，补完后再进 Sol 复审或难包延期。Sol 最终裁过后不再循环重跑或复审；最后单独清理难包。**
- 整张施工单上一轮审核结论仍为 **RETURN FOR MINIMAL FIX**：Chat v2 / M2 基础子项已接受，Codex stable identity / baseline + delta / high-water 入口仍未完成。
- working branch：`qichi/archive-ingress-v2-20260927`；当前交接 head：`e0dbeeb97359`；Gemini v4 实现 commit：`003b81bfb6acd093a858ed191094fff585c57bfe`；PKG-0010 v4 结果 commit：`1e4a763e98dd98b414abe57e3913a9dd263149f4`。
- 已接受且本次不重开的子项：Chat v2 重清洗与真实机械对账；M2 面板 / 软目标 packing / exchange + halo / 手动增量操作。
- 当前**活动动作**是青翎继续完成剩余 Chat 普通包人工处理；栖迟暂不做逐批 Sol 交接，待青翎人工处理结束后一次性盘点并先完成必要的单次重跑，再把可复审包按批次交 Sol。普通语义难包不阻塞；Codex 入口仍后置。
- 本轮完成事实：
  1. Gemini prompt 升 v2，GLM prompt 升 v3，seam-derived 升 v2；原始 Gemini / GLM 输出与旧 seam 均保留；
  2. PKG-0001/0002/0005 已写 Sol-approved `REPLACE_SEGMENTS`，PKG-0003 已写 `ACCEPT_SEGMENTS`；PKG-0006 保持完成；
  3. repo-safe manifest 已补 SEAM-003 精确 core 边界 ID，私有审查包正文与 SHA-256 未改变；
  4. SEAM-003 resolution 已落盘，PKG-0004 与前六包全部 `provisional-complete`；
  5. PKG-0007 的 Gemini v2 与 GLM v3 各一次均通过合同，无 warning；boundary PASS，mixture 0，suggested cut 0，左 seam 自动 MERGE；
  6. PKG-0008 / 0009 的 Sol resolution 已落盘并机械闭合；PKG-0010 的 Gemini v3 两次真实执行合同失稳已冻结并 supersede；青翎授权简化 task prompt 为 v4；0010 已完成一次 Gemini v4 + GLM v3，boundary PASS、mixture 0、suggested cuts 0、左 seam MERGE，Sol 已接受并解除 canary throttle；Codex 未施工，M7 未开始。
- 青翎人工处理顺序仍为：**Chat 先，Codex 后**。当前先关闭 Chat canary 阻塞；Codex 对话仍在自然增长，正式 baseline / delta 入口稍后继续。
- stop：旧 `Sol_Archive三入口长期预处理与Chat全量入口施工单_20260926.md` 仍保留历史价值，但冲突内容不得作为当前执行规则；不批量调用 Gemini / GLM；不接真实 NightG M7 snapshot；不开始 M8/M9。

## 小网页

- 当前状态：**沿既有 W7 协调继续；本次交接未改变小网页状态**
- 当前首读：`docs/stage7/Sol_W7正式施工单_20260921.md`
- 本次无新的小网页 from → to 变更。

---

更新时间：2026-09-29
更新者：Sol（确认当前 backfill 改为“全量优先、未决集中”；取消约 6 包一审的临时节奏；明确重跑 / Sol 复审 / 难包延期分流；PKG-0024 延期，0025/0027 待集中复审，0026 待补 GLM；M7 继续未放行）
