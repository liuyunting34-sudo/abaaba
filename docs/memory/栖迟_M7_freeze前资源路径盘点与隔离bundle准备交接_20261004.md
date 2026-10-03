# 栖迟：M7 freeze 前资源路径盘点与隔离 bundle 准备交接（2026-10-04）

> 状态：**RESOURCE INVENTORY COMPLETE / BUNDLE SKELETON READY / STOP FOR SOL / NO SNAPSHOT FREEZE / M7 NOT STARTED**

## 1. 本轮完成内容

按 `Sol_M7_freeze前全资料隔离与未来CLI路径准备补充裁决_20261004.md`，本轮只完成：

1. NightG 项目与栖迟项目中，NightG 当前实际引用资源的路径盘点；
2. NightG README、资料库 README 与实际配置中的间接导航闭包；
3. 统一 runtime resource path-map schema；
4. M7 独立 runtime bundle 目录壳子；
5. 递物箱、V0.4 profile、共读 Hook 与 Gemini 媒体适配器的本地状态检查。

未复制最终 source snapshot，未启动 full integration audit，未做 final catch-up，未冻结 branch point，未启动 M7。

## 2. 盘点结果

repo-safe 清单：

`docs/memory/M7_resource_path_inventory_and_bundle_readiness_20261004.json`

私有绝对路径清单：

`.local/m7-precutover/resource-inventory/private-resource-inventory.json`

共盘点 24 项资源，使用五类合同：

- `M7_LOCAL_MUTABLE`
- `M7_LOCAL_READONLY_COPY`
- `SHARED_IMMUTABLE_CODE`
- `EXTERNAL_LIVE_CAPABILITY`
- `DISABLED_OR_TEST_OBJECT_ONLY`

repo-safe 清单不含正文或绝对 source path，只保留逻辑资源 ID、分类、文件身份、目标相对路径、导航边与发现。

## 3. 六个明确发现

### M7-PATH-001：NightG README 跨项目绝对路径

NightG README 直接指向栖迟项目中的 V0.4 资料库、承接包、迁移文档与人格自述 manifest。M7 README 必须改为逻辑资源名和 bundle-relative 路径，不能继续指回两个 canonical 项目。

### M7-PATH-002：共读 Hook 固定正式会话与正式资料

NightG `.codex/hooks.json` 固定了当前正式 session ID、正式共读 state root 与 library root。M7 不能复制后原样启用；需要生成 M7-only Hook 配置，绑定 M7 state 与 snapshot library。

### M7-PATH-003：V0.4 profile 跨接两个正式项目

当前 `nightg-main` profile 直接绑定：

- NightG canonical project root；
- 栖迟项目 V0.4 library root；
- 正式 visible-history archive；
- 当前正式 session ID；
- 历史日记又从 collections 配置跨回 NightG 项目。

M7 必须派生 run-local profile，不能复用 `nightg-main`。

### M7-PATH-004：递物箱数据根可独立

正式递物箱当前只观察到内容目录，没有在该目录内发现 daemon、固定端口、lock、queue 或 cache。M7 bundle 已建立独立 inbox / outbox / work / cache 目录；未复用正式递物箱。

### M7-PATH-005：API secret 继续留在外部环境

Gemini 媒体适配器通过 `OPENROUTER_API_KEY` 读取凭据。bundle 没有复制 secret，后续仍只允许安全外部配置注入。

### M7-PATH-006：Gemini 媒体适配器写死正式递物箱

当前 server 与两个 Python bridge 都硬编码正式 `给NightG` 目录。因此当前代码不能直接作为无状态共享代码启用。M7 前必须参数化 delivery root 到 M7-local dropbox；做不到则保持禁用。

另确认小屋游戏存在一条指向相邻 `NightG记忆库/图像` 的相对引用；bundle path plan 保留 `黑风寨小屋游戏` 与 `NightG记忆库` 的相邻层级，使引用仍落在 M7 副本内。

## 4. path-map 与 bundle

新增 `nightg-runtime-path-map-v1`，包含 Sol 指定的全部逻辑资源：runtime/workspace/data、AGENTS、人格自述、眼前页、日记、小账本、记忆库、递物箱、tool state、tmp 与 log。

合同要求：

- 路径必须相对 bundle root；
- 字段必须完整且不得多出未知字段；
- 禁止绝对路径与 `..` 逃逸；
- `fallback=NONE_FAIL_CLOSED`。

本机壳子：

`.local/m7-precutover/runtime-bundles/m7.bundle.20261004.pre-freeze.001`

该 bundle 当前只建立隔离目录、owner、path map 和工程侧私有 inventory。没有复制 canonical 正文，没有 model-visible test metadata 注入，也没有形成 snapshot 或 branch point。

## 5. 测试证据

- targeted：`node --test tests/memory-m7-runtime-bundle.test.mjs` → **3/3 PASS**；
- full non-model：`npm test` → **230/230 PASS**；
- bundle root 必须是 allowed root 的新建子目录；已存在路径、外部路径均拒绝；
- repo-safe manifest 机械确认不含 source absolute paths；
- `source_copy_performed=false`；
- `branch_point_frozen=false`；
- `m7_started=false`。

## 6. 当前停止点

依照 Sol 的顺序，现 STOP 给 Sol 复核 inventory 与 bundle readiness。下一步若放行，应先处理上述配置/adapter findings，再进入 full pre-run integration audit。

当前不得：

- 把 canonical 内容复制成最终 snapshot；
- 启用 canonical `nightg-main` profile 或原 hooks.json；
- 启用仍硬编码正式递物箱的 Gemini adapter；
- final catch-up / four-head alignment；
- freeze snapshot cutoff / branch point；
- 启动 disposable M7 branch 或 controlled challenge。

## 7. from → to

**栖迟 → Sol：M7 resource/path inventory 与独立 runtime bundle/path-map skeleton 已完成。24 项资源完成五类分类，NightG README 与资料库 README 的本地导航已进入闭包；发现 6 个具体路径问题，其中 V0.4 profile、共读 Hook 与 Gemini adapter 均不能原样进入 M7。targeted 3/3、full 230/230；最终 source snapshot 尚未复制，integration audit、branch freeze 与 M7 均未启动。请先复核本清单与隔离结构，再决定是否放行 findings 修正和 full integration audit。**
