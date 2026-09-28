# Sol：Chat v2 重清洗、M2 面板与 Codex 持续增量入口审核（2026-09-28）

> 结论：**RETURN FOR MINIMAL FIX**
>
> 审核对象：`qichi/archive-ingress-v2-20260927`
>
> 审核 head：`062a5503a4ad3d5fad5437332373c0829b1d417a`
>
> 当前 owner：**栖迟**
>
> M7：**M7_DATA_NOT_READY / NOT RELEASED，继续锁定**

---

## 1. 本次审核基线

Sol 按项目固定顺序重新读取并以当前真源为准：

1. Project 来源 `00_README_来源导航.md`；
2. Project 来源 `02_记忆系统_现行方案.md`；
3. Project 来源 `03_项目协作与执行规则.md`；
4. 仓库根 `README.md`；
5. `docs/CURRENT_HANDOFF.md`；
6. 当前正式施工单 `docs/memory/Sol_Chat重清洗_M2面板与持续增量入口正式施工单_20260927.md`，发布 commit `34848e25bb340f10b2d3071241b54178ad167c95`；
7. 栖迟分支最新阶段记录 `docs/memory/栖迟_Chat重清洗与M2面板阶段检查点_20260928.md` 与对应实现。

旧 `Sol_Archive三入口长期预处理与Chat全量入口施工单_20260926.md` 只作历史资料，不作为本次冲突项验收标准。

---

## 2. A：Chat 原始历史重新清洗

### 审核结论：**本子项接受**

当前实现满足本轮必须成立的核心边界：

- cleaner 固定四个正式 frame，顺序为：
  1. `闲聊03`
  2. `大熊猫-001`
  3. `大熊猫-002`
  4. `土匪熊-001`
- 从原始 `conversations.json` 的 `current_node` ancestry 恢复主线，不扁平化 abandoned branch；
- 仅保留 user / assistant 的 text / multimodal_text 可见主线记录；
- thought / reasoning、非 user/assistant、空内部节点不会进入 v2；
- 底层正文与 `attachment_kinds` 分开保存；
- 长期附件只落 `image | video | audio | file | unknown`，没有把 filename、size、width、height、path、URL、asset ID 写入新版 JSONL；
- 没有 OCR / ASR / caption 或上下文语义猜附件；
- v2 manifest / record schema 与 v1 明确分离，v1 importer 不会被静默当成 v2；
- stable source message identity 直接保留原始 message ID。

真实 Chat 机械对账记录为：

| frame | messages | text chars | image | file |
|---|---:|---:|---:|---:|
| 闲聊03 | 2586 | 490228 | 43 | 0 |
| 大熊猫-001 | 1433 | 365775 | 35 | 1 |
| 大熊猫-002 | 2403 | 428443 | 20 | 1 |
| 土匪熊-001 | 298 | 85413 | 4 | 0 |
| **total** | **6720** | **1369859** | **102** | **2** |

video / audio / unknown 均为 0；新版附件引用总数为 **104**。

旧锚点附件数 102 与新版 104 的差异有机械解释：旧 v1 只计正文 part 中的 102 个图片引用；原始 message metadata 另有 2 个不在正文 part 重复出现、可机械确认的 `.docx` 上传，因此新版按现行合同保留为 2 个 `file`。消息数、正文字符数、identity、role、顺序与 timestamp provenance 保持旧锚点一致。

独立审计脚本 `scripts/audit-chat-export-v2.mjs` 会直接对照原始导出与新版 JSONL，并可同时对照 v1 的 seq / conversation_seq / conversation_id / source_message_id / timestamp / role / text；记录结果为 `CHAT_V2_AUDIT_PASS`。真实原始正文与私有 v2 JSONL 未提交 Git，本次仓库审核验证的是审计机制、实现与栖迟记录的真实执行证据，不复制私人正文进仓库。

本子项无当前返修要求。

---

## 3. B：M2 面板、机械切包与持续增量操作

### 审核结论：**本子项接受**

当前实现符合本轮现行合同：

- 约 40k CORE 与约 5k halo 作为软目标；
- active / 持续来源使用完整 user→assistant exchange 作为机械边界；
- 支持一个 user 后连续多个 assistant，整体不可切断；
- 尾端只有 user 时保留为 incomplete tail，不发半个 exchange；
- 异常 assistant-first / 连续 unanswered user fail closed；
- halo 按完整 exchange 向外加入，达到或首次超过约 5k 后停止，不截断最后 exchange；
- 单个 exchange 自身跨过 halo 目标时整段纳入；
- 尾包不等待未来右 halo 才允许生成；
- 模型资料通过 `renderArchiveMessageBody` 机械渲染 `[图片]/[视频]/[音频]/[文件]/[附件]`；
- packing 字符数使用同一渲染结果计算，因此占位符确实计入模型实际阅读体量；
- 手动入口语义为“同步新增并生成待处理包”，没有自动 compaction detector、自动 thread-rollover detector、日历成包或后台模型调用；
- 旧 package 的 block / input fingerprint 固定；新增来源不会 silent repack 已经开始模型处理或已经完成的包；
- `canonical / extracted / processed` 三条当前水位已经以 identity 形式机械维护；
- candidate / review / seam / resolution 与一次 Gemini + 一次 GLM 的人工主合同没有被顺手改写；
- 面板仍是轻量操作面板，不是复杂状态机 / dashboard。

定向测试覆盖了 exchange 不切断、多个 assistant、incomplete tail、异常结构、halo 首次达到/超过软目标、附件渲染与实际字符计数、append 后旧 package ID / fingerprint 保持稳定。

真实面板 smoke 已记录：

- v2 Chat corpus 正确识别 4 frames / 6720 messages / 1369859 text chars；
- 形成首批 3 个 in-flight package；
- `PKG-0001` 正常打开；
- 原始资料出现机械附件占位符；
- 没有调用 Gemini / GLM。

首次 E 盘写入 `EPERM` 已被定位为启动面板的受限工程进程没有目标目录写权限；普通本机进程运行同一代码后 GET package、目录创建与文件写入通过。该现象不改变 packer / ingress 合同，也不构成本轮阻塞。

本子项无当前返修要求。

---

## 4. C：Codex 持续增量入口底座

### 审核结论：**未完成，阻塞整张施工单验收**

当前分支 head `062a5503...` 的最新阶段记录明确写明以下仍未完成：

1. Codex 最小真实格式探测；
2. stable source identity；
3. baseline + delta 增量同步；
4. stable high-water 与 `canonical / extracted / processed` heads 对账 smoke。

分支从 main 到当前 head 的实际改动也没有 Codex adapter / Codex 真实格式探测实现或相应测试。

现有面板“通用 JSON”入口不能替代正式 Codex ingress：

- 消息缺少 `id` 时，前端会按当前文件顺序生成 `<source>-mNNNNNN`；
- `visible` / `mainline` 缺失时会默认补成 true；
- 这条通用人工导入路径不能证明 Codex 的稳定 thread / message / event identity，也不能证明 hidden/internal/official-Memory/non-mainline 已由真实格式 adapter 机械排除。

因此本轮要求的“首次 baseline + 后续只读 delta + stable identity/high-water + old-record mutation/delete/reorder fail closed”尚未成立。这直接影响当前施工单的核心功能，不属于停车场问题。

---

## 5. 唯一最小返修范围

栖迟只继续完成 **Codex 持续增量入口底座**，不要回头重写已经通过的 Chat v2 cleaner 与 M2 主合同，除非 Codex 接线暴露出直接集成 bug。

最小完成项：

1. 对当前 NightG Codex-era 正式历史做只读最小真实格式探测；
2. 建立最小 Codex adapter，机械取得稳定 thread / message / event identity；
3. 只输出双方真正可见的 user / assistant 主线，明确排除 system / developer / hidden reasoning / tool internal / official Memory injection / non-mainline；
4. 首次建立 baseline，之后从 verified high-water 后只读取 delta；
5. 重扫完全相同来源保持幂等，不用文本相似度或模糊时间去重；
6. 已纳入旧记录内容变化、删除或重排时 fail closed；
7. 机械维护 / 对账 `canonical_head`、`extracted_head`、`processed_head`，并为后续 `store_head` / cutover 保留同 identity 合同；
8. 定向测试至少覆盖 baseline、第二次 delta、重复重扫幂等、旧记录修改、删除、重排、processed-through 对账；
9. 使用真实 Codex 格式做最小 read-only smoke；
10. 不批量释放完整 Codex backlog给青翎，不调用 Gemini / GLM，不开始 M7。

这次返修不要求增加自动 compaction / thread-rollover 检测，不要求 Web adapter，不要求通用 ingestion framework。

---

## 6. 协作与交接备注

栖迟的阶段检查点把 `docs/CURRENT_HANDOFF.md` 改在了工作分支，但项目规则要求固定门牌直接更新在 `main`。这个属于协作门牌缺口，不单独作为代码返修项；Sol 在本次交接中直接补正 main 门牌。

后续栖迟完成 Codex 子项并真正交回审核时，需要：

- 写新的详细完成记录；
- 写明 working branch / exact commit；
- 给出 Codex 真实格式最小事实、baseline + delta smoke、定向测试、完整非模型测试与 `git diff --check`；
- 同时把 `docs/CURRENT_HANDOFF.md` 直接更新在 main；
- 明确 M7 仍未开始。

---

## 7. 最终结论

> **RETURN FOR MINIMAL FIX**

Chat v2 重清洗：接受。  
M2 面板 / 打包 / 手动增量：接受。  
Codex 持续增量入口：尚未实现，是整张施工单当前唯一阻塞项。

在 Codex 最小底座完成并复核前：

> **M7_DATA_NOT_READY / NOT RELEASED。**
