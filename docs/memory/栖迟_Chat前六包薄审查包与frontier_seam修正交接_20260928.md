# 栖迟：Chat 前六包薄审查包与 frontier seam 修正交接（2026-09-28）

> 状态：**Sol 阻塞裁决的窄施工已完成 / 等待 Sol 读取本机薄审查包**
>
> 上游裁决：`docs/memory/Sol_Chat前六包高密度FLAGGED阻塞裁决_20260928.md`
>
> M7：**未开始**

- working branch：`qichi/archive-ingress-v2-20260927`
- implementation commit：`bbeb17c`

---

## 1. 本机 Sol 薄审查包

已从现有 `PKG-0001`～`PKG-0006` 的冻结原始资料、candidate、review 与 seam evidence 机械生成：

`C:\Users\86130\Documents\黑风寨养熊基地\abaaba\.local\chat-v2-20260928\sol-review\Sol_Chat_PK0001-0006_FLAGGED_review_bundle.txt`

属性与完整性：

- local-only；
- Windows `ReadOnly`；
- `98870` bytes；
- SHA-256：`9674f37092668a413ff9e9ef2498a8412cd0a30b6d42f7293c61bd755b1bf67e`；
- 7 个 `internal_topic_mixture` 条目；
- 4 个 `FLAGGED` seam；
- 18 个去重最小原文窗口。

每个 mixture 条目只携带 package / frozen slice / suggested cut / prompt-model-input identity，并引用切点附近的完整 exchange 窗口。每个 seam 条目只携带左右 package / block / candidate identity、两侧边缘信号、实际跨 seam halo 状态、机械 FLAGGED 理由，并引用接缝附近的完整 exchange 窗口。没有复制 tags / entities / anchor。

私有正文文件没有进入 Git，也不进入正式 Archive data root。青翎只需把上述本机只读文件上传给 Sol；无需逐包复制正文。

---

## 2. 仓库机械清单

repo-safe 清单：

`docs/memory/Chat_PK0001-0006_FLAGGED_review_manifest_20260928.json`

它记录：

- 六包 input fingerprint / block / candidate / review / seam identity；
- 7 个 mixture 的 frozen range、suggested cut message ID、reason 与 window ID；
- 4 个 FLAGGED seam 的左右 identity、edge signals、halo-context 布尔值与 window ID；
- 18 个窗口的 start / end / message ID 清单；
- local bundle filename / hash / bytes / local-only / read-only 标记。

机械扫描确认该 JSON 不含 `text`、`content`、`tags`、`entities`、`anchor`、`raw_outputs` 或 `accepted_json` 字段。

---

## 3. frontier seam 机械修正

修正位置：

- `src/memory/m2-manual-files.mjs`
- `src/memory/m2-provisional.mjs`
- `tests/memory-archive-incremental.test.mjs`

新派生规则：

1. seam 记录左包是否实际拥有跨该 seam 的 right halo；
2. seam 记录右包是否实际拥有跨该 seam 的 left halo；
3. continuation=true 仍可作为 merge 信号；
4. continuation=false / `none` 只有在该侧实际拥有跨 seam halo 时才是 split 信号；
5. 缺少跨 seam halo 的 false / none 降为 `unknown`，不再与后来拥有 left halo 的新包制造假冲突；
6. 一个已知信号加一个 unknown 时使用已知信号；两个已知信号冲突时仍为 uncertain / FLAGGED；
7. evidence 写入 `m2-frontier-seam-context-v1` 与两侧 halo-context 布尔值。

新增定向测试复现 active frontier：旧包生成时没有未来 right halo，后续新包带真实 left halo 到来。旧 false / none 不再充当 split 反对票，新包的 continuation 证据可以形成 `MERGE_ACROSS_BLOCK`。

---

## 4. 当前六包没有被修正改绿

机械清单证明当前四个 FLAGGED seam：

- `PKG-0001 → PKG-0002`
- `PKG-0002 → PKG-0003`
- `PKG-0003 → PKG-0004`
- `PKG-0004 → PKG-0005`

左右两侧都实际拥有跨 seam halo。因此 frontier 修正规则不适用于它们，现有 seam artifact、decision 与所有模型证据保持原样。

---

## 5. 证据与停车项

- M2 / incremental 定向测试：`23/23` 通过；
- 全套非模型测试：`172/172` 通过；
- 当前五个已形成 seam 用新规则只读重算，Gemini hint 与 GLM PASS/FLAGGED 均逐项保持原值；
- local bundle 独立 SHA-256 与 manifest 一致；
- bundle 文件属性：`ReadOnly, Archive`；
- 模型调用：`0`；
- resolution 写入：`0`；
- `PKG-0007`～`PKG-0009` 模型处理：`0`；
- Codex 增量入口：本次未顺手施工；
- M7：未开始。

下一步只等待 Sol 读取本机薄审查包后，按 A/B/C/D 分流标准作一次集中裁决。
