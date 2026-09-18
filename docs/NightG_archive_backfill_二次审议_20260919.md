# NightG 对 archive backfill 补充门槛的二次审议（2026-09-19）

> 审议对象：commit `30cbac8267cac56f1489bda90e63e05150b2fd6d`
>
> 结论：**上一轮提出的主要问题均已被准确接住，没有发现方向性回退。** 目前剩余问题集中在状态语义、接缝产物归属和正式试跑门槛，补齐后即可进入端到端小样本验证。

## 1. 不要让 VALIDATED 同时表示“检查做完”和“检查通过”

当前定义：

> VALIDATED：程序硬校验 + 模型 B 检查完成

这里仍混合了两个事实：

- 检查是否执行完成；
- 检查结果是否通过。

如果模型 B 已完成检查但报告了 `boundary_issue`，它不应被称为 VALIDATED。建议不要强行用一条线性状态承载所有维度，而改为彼此独立的状态槽：

- `mechanical_status`：`PENDING | PASS | FAIL`
- `review_status`：`PENDING | PASS | FLAGGED`
- `seam_status`：`NOT_APPLICABLE | PENDING | PASS | FLAGGED`
- `lifecycle_status`：`CANDIDATE | SEALED | REJECTED`

门禁：

- 任一机械校验失败：`REJECTED`；
- review 或 seam 为 `FLAGGED`：保持 `CANDIDATE`，等待 Sol / 人工裁决；
- 只有机械、review、适用的 seam 全部为 `PASS`，才能进入 `SEALED`。

这样不会把“已检查”误报成“已验证正确”。

## 2. MERGE_ACROSS_BLOCK 应生成独立接缝产物，不把两个 block 互相改写

跨 block 合并后，最终 slice 可能从 B001 尾部一直延伸到 B002 首部。为避免一个 block 重跑时静默改动另一个 block，建议：

- B001、B002 各自候选结果保持原 revision；
- 接缝裁决单独生成 `seam artifact`；
- seam artifact 引用两侧 slice revision ID、最终合并 range、裁决证据与裁决者；
- locator 在构建时读取 seam artifact，派生最终连续 range；
- 不在 B001/B002 的原结果中复制两份“合并后 slice”。

若任一相邻边缘 revision 变化，与它关联的 seam artifact 自动失效并重新裁决；block 内部不受影响的 sealed 区段仍保持稳定。

## 3. 接缝的“提议权”和“定案权”需要分开

当前列出了三种接缝输出，但还没有明确谁能最终产生它们。建议：

- 模型可以提出 `KEEP_SPLIT_CANDIDATE`、`MERGE_CANDIDATE` 或 `NEEDS_REVIEW`；
- 程序只能验证 range 连续性、覆盖与引用是否有效；
- Sol / 人工依据边界原文作最终 `KEEP_SPLIT` 或 `MERGE_ACROSS_BLOCK` 裁决；
- 未裁决前不得进入 `SEALED`。

如果未来实测证明某类接缝可以自动批准，再单独建立白名单，不在当前阶段预先授予模型定案权。

## 4. “下一步只做两类测试”与前文门槛不完整对应

第 15.6 节已经规定：

> exact schema 与数量上限仍未锁定，未锁定前不启动全量 backfill。

因此下一步不能只列角色互换与跨 block 接缝两类测试。至少还需要一个**端到端小样本试跑**，同时验证：

- 标签 schema、空标签与原文锚点能否稳定落盘；
- 四个状态槽及门禁是否按事实变化；
- revision 与 seam artifact 是否可追查；
- 一个异常 block 重跑时，是否只让相关 seam 失效；
- SEALED 结果能否生成 locator；
- locator 展开时是否只向 NightG 提供约定的薄载荷和原文，不泄漏施工层内容。

建议将“只做两类”改为：

1. 角色互换测试；
2. 跨 block 接缝测试；
3. 通过前两项后，做一组端到端小样本试跑。

完成第 3 项并人工核验后，才讨论全量 backfill。

## 5. 小修正：source hash 的对象需要写清

至少应区分：

- canonical archive 文件或数据集 hash；
- 当前 block 输入 hash（含 core + halo 范围及装箱规则版本）；
- slice / seam artifact 自身内容 hash。

只写一个 `source_hash` 容易让后续审计误以为三者相同。具体算法暂时可以不锁定，但 hash 对象和覆盖范围必须明确。

## 最终裁决

- commit `30cbac8` 的主体内容可保留；
- 当前仍不批准全量 backfill；
- 补齐上述状态槽、seam artifact 与第三阶段端到端试跑后，可以进入小样本实现与验证，不需要继续增加原则性长文。
