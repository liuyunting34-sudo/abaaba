# Sol：CODEX-SOL-08 验收与最终九包清仓裁决（2026-09-30）

> 状态：**CODEX-SOL-08 ACCEPTED / ordinary Sol-review CLEARED / final anomaly closeout RELEASED**
>
> 事实矩阵：`docs/memory/Chat_Codex最终异常包事实矩阵_20260930.json`
>
> M7：**NOT RELEASED**

## 1. CODEX-SOL-08 验收

机械落盘与 `Sol_CODEX_SOL_08集中语义裁决_20260930.md` 一致：

- PKG-0067 = 12；
- PKG-0068 = 14；
- PKG-0069 = 21；
- 0066→0067 FLAGGED seam = `MERGE_ACROSS_BLOCK`；
- current cuts = 6 ACCEPT / 1 REJECT；
- continuous coverage = true；
- omissions / overlaps / unknown_ids = 0；
- model calls = 0；
- package reruns = 0。

**CODEX-SOL-08 = ACCEPTED / CLOSED。**

普通 Chat + Codex Sol-review 至此清仓；不生成 SOL-09。

## 2. 最终九包分型

事实矩阵中的九包分为三类。

### A. whole-package semantic split：7 包

- Chat PKG-0024；
- Codex PKG-0012；
- Codex PKG-0015；
- Codex PKG-0019；
- Codex PKG-0022；
- Codex PKG-0031；
- Codex PKG-0035。

共同事实：

- current candidate / GLM review 已存在；
- 已有一次 superseded diagnostic run；
- diagnostic rerun allowance = 1 / 1 exhausted；
-继续同配置重跑只会重新抽卡；
- 当前缺口已经不是“裁几个局部边界”，而是整包语义重切。

**裁决：不再调用 Gemini / GLM / 第三模型。改走 Sol 全包人工语义重切。**

### B. current GLM review missing：Codex PKG-0062

- current Gemini candidate 有效；
- current GLM review 缺失；
- superseded run 曾有 usable GLM review，但不能冒充 current review；
- diagnostic rerun allowance 已用尽；
- 0062→0063 predecessor dependency OPEN。

**裁决：只补 current GLM review 一次。**

禁止重跑 Gemini；禁止把 superseded GLM 当 current。

### C. execution_failed：Codex PKG-0040

- current Gemini candidate 有效；
- GLM 尚无任何 usable current answer；
- 已知事实仅为网页执行失败，原因未知；
- 0040→0041 `deferred_left_seam` OPEN。

**裁决：只补缺失的 GLM review 一次。**

这属于完成缺失步骤，不是 diagnostic rerun。禁止重跑 Gemini。

## 3. 固定施工顺序

### Phase 1：补两个缺失 review

顺序：

1. **PKG-0040**
2. **PKG-0062**

两包互不依赖，但 0040 是更早的 execution gap，因此先处理。

每包只允许一次 current GLM review 执行，使用当前既定 GLM prompt / Skill /输入合同，不做任何修改。

### usable GLM review 成功时

- 冻结该 review；
- 按现有状态机生成 / 对账 boundary review 与 seam；
- boundary PASS + seam 非 FLAGGED：按正常机械路径闭合；
- 局部 FLAGGED：生成最小 private Sol review material，交 Sol 裁局部边界；
- 若仍表现为 whole-package semantic split：转入 Phase 2 的 Sol 全包人工重切；
- 若 seam FLAGGED：只把 seam minimal window 交 Sol；
- 0040 review 成功后必须正常 reconcile 0040→0041 的既有 `deferred_left_seam`；
- 0062 review 成功后必须按现有 stale / identity 检查正常 reconcile 0062→0063 predecessor dependency。

### GLM execution 再次失败时

- 保存失败现场与可核验证据；
- **立即停止该包的模型执行**；
- 不连续重试、不换 prompt、不换 Skill、不重跑 Gemini；
- 将该包直接加入 Phase 2 的 Sol 全包人工重切；
- 不伪造 review / seam；
- 依赖保持 OPEN，直到人工结果落盘。

## 4. Phase 2：Sol 全包人工语义重切

### 4.1 固定顺序

先 Chat，后 Codex；各来源按 canonical 顺序：

1. Chat PKG-0024
2. Codex PKG-0012
3. Codex PKG-0015
4. Codex PKG-0019
5. Codex PKG-0022
6. Codex PKG-0031
7. Codex PKG-0035
8. PKG-0040（仅当 Phase 1 未能普通 / 局部收口）
9. PKG-0062（仅当 Phase 1 未能普通 / 局部收口）

### 4.2 私有取材，不调用模型

栖迟机械生成以下只读 private bundles：

- `HARD-SOL-CHAT-01`：Chat PKG-0024；
- `HARD-SOL-CODEX-01`：Codex PKG-0012 / 0015 / 0019；
- `HARD-SOL-CODEX-02`：Codex PKG-0022 / 0031 / 0035；
- 若 0040 / 0062 进入人工重切，再生成 `HARD-SOL-CODEX-03`，只包含实际需要人工重切的包。

每个包必须提供：

1. canonical package full body，保持完整 user→assistant exchange；
2. package first / last item identity 与完整顺序；
3. current candidate 的全部 boundary-after IDs；
4. current GLM review 的完整局部 findings（若存在）；
5. 全部 superseded candidate / review boundary evidence；
6. 当前 left seam / seam resolution / dependency 状态；
7. 若 seam FLAGGED，提供最小跨包 full-exchange window；
8. source fingerprint / input fingerprint / candidate / review identity；
9. private bundle bytes + SHA-256，并在 repo-safe manifest 中对账；
10. 不将 private 正文提交公开仓库。

模型输出只作为历史证据，**不作为必须保留的骨架**。

### 4.3 Sol 人工裁决内容

Sol 对每个 whole-package hard case 直接读取 canonical full body，给出：

- final boundary-after ID set；
- final resolved_segment_count；
- 对 current / superseded boundaries 的 membership 结果；
- 若存在 FLAGGED seam，给 seam 最终裁决；
- 必要时明确哪些原 candidate segments 被合并 / 拆开。

仍遵守现行语义母规则：

- complete user→assistant exchange 是最小机械单位；
- 不在 user 发言后、其直接 assistant reply 前断开；
- 新独立事件 / 任务 / 持续主题才切；
- 直接回答、自然延续、深化、callback、情绪 closure、setup→payoff 不切；
- 不因名词 / 对象 / 语气变化机械切分。

### 4.4 机械落盘

栖迟只按 Sol final boundary set 执行：

- 使用现有 `REPLACE_SEGMENTS` / boundary supersession 路径；
- 不自行做新的语义判断；
- continuous coverage 必须保持 true；
- omissions / overlaps / unknown_ids = 0；
- 非 FLAGGED seam 不主动重开；只有现有 stale-identity 检查要求重新派生时才按现有机制处理；
- 若重新派生后 seam FLAGGED，再回 Sol 裁一次 seam，不重开整包。

## 5. 停止条件

从本裁决开始：

- 不再对 7 个 whole-package hard cases 做任何模型语义重跑；
- 0040 / 0062 各只允许补一次缺失 current GLM review；
- 不修改 Gemini / GLM prompt；
- 不修改 Skill；
- 不修改 packing / seam 语义；
- 不引入第三模型；
- 不新增正式 workflow state；
- 不因人工重切结果与历史模型差异大而重新验证；
- Sol 全包裁决落盘后即关闭该包。

全部九包与两条显式依赖收口后，栖迟做一次**最终全历史连续性 / 水位事实对账**；在该对账完成且 Sol 验收前，M7 继续 **NOT RELEASED**。

## 6. from → to

**Sol → 栖迟：先补 PKG-0040、PKG-0062 各一次缺失 current GLM review；同时可无模型生成 HARD-SOL-CHAT-01 / HARD-SOL-CODEX-01 / HARD-SOL-CODEX-02 私有取材。按本裁决分流后交 Sol 做最后 whole-package 人工重切。不要生成 SOL-09，不进入 M7。**
