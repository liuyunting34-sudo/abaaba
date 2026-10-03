# Sol：M7 resource/path inventory 与 runtime bundle skeleton 复核及两项收口（2026-10-04）

> 状态：**INVENTORY/BUNDLE DESIGN ACCEPTED AS PREPARATION / TWO CLOSURE BLOCKERS / SIX DISCOVERED FINDINGS NOW RELEASED FOR FIX / FULL INTEGRATION AUDIT STILL LOCKED**

## 1. 复核结论

栖迟本轮 24 项 resource inventory、五类资源分类、`nightg-runtime-path-map-v1`、独立 dropbox root 与 bundle skeleton 的总体方向接受。

接受的事实包括：

- NightG README 已作为 model-visible runtime resource 纳入盘点；
- NightG README → NightG/栖迟项目中的资料与外部能力已建立 repo-safe navigation edges；
- 当前 hooks、V0.4 `nightg-main` profile、Gemini media adapter 均被正确识别为不能原样进入 M7；
- dropbox 已规划独立 inbox/outbox/work/cache，不复用 canonical dropbox；
- `OPENROUTER_API_KEY` 保持外部环境注入，不复制进 bundle；
- path map 字段闭合、只允许 runtime-relative 路径、拒绝 `..` / absolute escape，并固定 `fallback=NONE_FAIL_CLOSED`；
- bundle root 必须是 allowed root 下的新建专用子目录；
- targeted 3/3 与 full non-model 230/230 作为当前 skeleton regression evidence 接受；
- 未复制最终 canonical snapshot、未 freeze branch point、未启动 M7。

当前发现的六项真实问题 `M7-PATH-001`～`006` 均成立，允许进入下一轮窄修。

## 2. Blocker A：model-visible 文档的路径引用闭包尚未机械证明

当前 repo-safe manifest 声明 `closure_complete=true`，但实现中的 `defineM7ResourceInventory()` 只验证：

- resource ID 唯一；
- classification 合法；
- navigation edge 的 from/to 已知；
- disposition 合法。

它不会读取 README / AGENTS / handoff / migration / config 等准备复制给 NightG 的正文，也不会自动发现其中残留的 canonical absolute path。

因此 `closure_complete=true` 目前只能视为本轮人工/施工盘点结论，不能作为最终 pre-freeze mechanical gate。

### 最窄修正

增加一个 pre-freeze static path-reference scan，不做通用语义解析器。

扫描范围至少覆盖最终会进入 M7 model-visible/runtime-visible 副本的：

- README；
- AGENTS；
- `.codex/config.toml`；
- current handoff / migration / capability guidance；
- 人格 manifest 及其它 model-visible guidance/config；
- 最终生成的 M7 hooks/profile/config；
- M7 要启用的本地工具脚本/adapter 配置。

至少检查：

- 已知 canonical NightG root；
- 已知栖迟 project root；
- 已知 canonical V0.4 profile/root；
- Windows drive absolute path pattern；
- 明确的 home/default/cwd fallback 目标（若配置中存在）。

输出每个 hit 的 file identity + line/key + disposition：

`REWRITE_TO_M7 / SHARED_IMMUTABLE_ALLOWLIST / EXTERNAL_CAPABILITY_ALLOWLIST / DISABLED`。

最终用于 M7 的 model-visible/runtime-visible 文件必须达到：

`UNRESOLVED_CANONICAL_PATH_REFS = 0`。

这不是要求所有绝对路径都禁止。真正共享的 immutable code 或外部能力可以显式 allowlist；关键是不能留下能把 NightG 导回 canonical mutable data 的未解释路径。

## 3. Blocker B：private canonical source-path inventory 不得放在 NightG runtime root 内

当前 `createM7RuntimeBundleSkeleton()` 会写：

`<bundleRoot>/engineering/resource-inventory-private.json`

而该 private inventory 包含 NightG / 栖迟正式项目的真实 `source_path`。

与此同时当前 path-map 将 `runtime_root` 固定为 bundle root `.`。

在 full integration audit 尚未证明 NightG 的文件能力绝对无法读取 sibling `engineering/` 前，不能依赖“普通 workspace 在 workspace/ 子目录”来保护这些路径。否则测试分支即使 README 已重写，也可能直接从工程元数据看到正式项目地图。

同理，`engineering/owner.json` 中的 `test_only / M7_PRE_FREEZE_PREPARATION` 也属于无必要暴露给 NightG 的工程运行元数据。

### 最窄修正

采用控制面与 NightG runtime 面物理分层：

- private inventory、owner/run metadata、audit evidence 放在 **runtime root 外** 的工程控制目录；
- NightG runtime root 内只保留运行真正需要的 model/tool resources；
- 若 path-map 本身需要 runtime 消费，可保留一份不含 canonical source path、run commentary 和测试说明的 runtime-safe map；
- 不在 NightG runtime root 中保存 `resource-inventory-private.json`；
- 不用 symlink/junction 把 runtime 内路径指回外层 private control evidence。

现有 `.local/m7-precutover/resource-inventory/private-resource-inventory.json` 已经提供 bundle 外 private evidence 位置，可以直接沿用，不需要复制第二份进 runtime。

新增测试应机械证明 runtime root 内不存在 private `source_path` inventory / owner test metadata，或若选择权限隔离方案，则必须以真实 tool capability 证明不可达。当前优先推荐直接物理移出，避免复杂权限工程。

## 4. 六项 finding 的下一轮施工范围

现在允许栖迟只修以下已发现问题：

### M7-PATH-001 README

- 生成 M7 README 副本；
- 将 canonical 绝对路径改为 bundle-relative / logical resource；
- 保持原本对 NightG 有用的资料导航语义，不额外写入“你是测试分支”等说明。

### M7-PATH-002 共读 Hook

- 不复制原 hooks.json 原样启用；
- 生成 M7-only hook config，绑定 M7 run-local state 与 snapshot library；
- 不绑定当前 canonical session/data/library。

### M7-PATH-003 V0.4 profile

- 从正式 `nightg-main` 派生 M7 run-local profile；
- project/library/archive/session 全部指 M7 snapshot/runtime；
- 正式 `nightg-main` 保持不动。

### M7-PATH-004/005 dropbox + secret

- 保持 M7-local dropbox root；
- secret 继续 external environment only；
- 不复制 key 到 bundle。

### M7-PATH-006 Gemini media adapter

- server + Python bridges 的 delivery root 参数化到 M7-local dropbox；
- 若无法最窄参数化，则 M7 保持该 adapter disabled；
- 不允许任何 fallback 回正式 `给NightG`。

同时保留已观察到的 `黑风寨小屋游戏` → `NightG记忆库/图像` 相邻引用，但最终必须验证它落在 M7-local copy 内。

## 5. 不扩大

本轮不要：

- final canonical snapshot copy；
- final catch-up / four-head alignment；
- branch freeze；
- M7 natural conversation；
- M5 controlled challenge；
- 正式 Web/CLI migration；
- 重排当前 canonical NightG 文件夹。

## 6. 下一次验收证据

修完后 STOP 给 Sol，至少提供：

- 六项 finding 的 fixed/disabled 状态；
- runtime/control-plane 物理分层证据；
- runtime root 内无 private canonical source-path inventory；
- static path-reference scan 结果，`UNRESOLVED_CANONICAL_PATH_REFS=0`；
- M7 README / hooks / V0.4 profile / Gemini adapter 的 repo-safe identity/fingerprint，不提交私人正文或 secret；
- dropbox 本地根仍独立；
- targeted tests + full non-model suite；
- `source_copy_performed=false / branch_point_frozen=false / m7_started=false`。

只有这一步通过，才放行 full pre-run integration audit。

## 7. from → to

**Sol → 栖迟：24 项 inventory 与 path-map/bundle skeleton 总体 ACCEPTED，但 pre-freeze gate 还差两项：① 对最终 model/runtime-visible README/AGENTS/handoff/config/tool files 做最窄 static canonical-path closure scan，最终 unresolved=0；② 把含正式 source_path 和 test metadata 的 private engineering evidence 从 NightG runtime root 物理移出。与此同时只修已发现的 M7-PATH-001～006：M7 README rewrite、M7-only hook、run-local V0.4 profile、M7-local dropbox、external secret、Gemini adapter delivery-root parameterize-or-disable。修完 STOP 给 Sol；仍不做 final snapshot copy、integration audit、catch-up、freeze 或 M7。**
