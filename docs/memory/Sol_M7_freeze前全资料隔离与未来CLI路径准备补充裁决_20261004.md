# Sol：M7 freeze 前全资料隔离与未来 CLI 路径准备补充裁决（2026-10-04）

> 状态：**CONFIRMED / PRE-FREEZE HARD GATE ADDED / NO CANONICAL RELOCATION / WEB PRODUCTION MIGRATION NOT STARTED**

## 1. 变更来源

变更来源：青翎与 Sol 本轮直接讨论后确认。

青翎指出两个 freeze 前必须考虑的问题：

1. NightG 当前运行资料分散在 NightG 自己项目与栖迟项目，M7 若只隔离记忆库而继续让文档、工具、路径指向正式主框资料，会存在测试分支写入/删除正式资料的现实串线风险；递物箱还包含 Gemini/OpenRouter 多模态处理能力，需要单独裁定。
2. 当前记忆系统最终服务于小网页。正式小网页使用 Codex CLI/app-server + 固定 runtime root；若 M7 仍继续依赖散落绝对路径，未来 migration rehearsal / production 又要重新拆一遍路径。

本裁决补充 M7 pre-freeze 执行顺序，不改变 M7 的 disposable lifecycle，也不提前启动小网页真实迁移。

## 2. 现行来源对本裁决的约束

记忆系统 M7 已要求：runtime root、data root、记忆库、cache、日志、临时文件、测试备份与本地模型会话状态必须位于本次测试自己的受控范围；找不到测试路径时 fail closed，不得 fallback 到 canonical NightG 正式资料路径。

小网页现行设计已经确定：

- NightG 未来以固定 filesystem / CLI runtime root 作为身份锚点；
- 需要稳定保证正确 cwd / runtime root、workspace roots、AGENTS 与项目配置；
- 本地资料路径应通过稳定配置 / manifest / 相对定位解析；
- Web migration rehearsal 会把正式需要携带的资料与 runtime/tool config 复制到独立 rehearsal 根，并改写所有路径。

因此本轮不需要修改 Project 来源设计；当前缺的是把这些既有原则落实为 M7 freeze 前的工程 gate。

## 3. 新增 Gate A：M7 resource/path inventory

在 integration audit 之前，先做一次完整 NightG runtime resource inventory。

盘点至少覆盖：

- NightG 项目中的 `README`、AGENTS、项目级配置、人格自述、眼前页、小账本、公开日记入口、工具配置、递物箱、游戏/生活工具等；
- **尤其检查 NightG 项目 `README` 中写明的“某资料/工具/目录在哪里”这类导航内容**：README 本身视为 model-visible runtime resource；其中出现的本地路径、相对路径、资源名、项目名、工具入口和跳转说明都必须继续追踪到实际目标，不能只复制 README 后就停止；
- 栖迟项目中实际上被 NightG 日常能力引用的文档、脚本、配置、数据目录或 helper；
- 记忆系统 runtime/data/store/cache/log/tmp/backup；
- 所有文档、AGENTS、脚本、配置、工具中写死的本地绝对路径；
- 所有可能写入、替换、删除、生成、缓存、排队或建立 lock/state 的位置；
- 外部服务/API/MCP 与本地状态的边界。

每个资源至少分类为：

`M7_LOCAL_MUTABLE`：内容或状态可被 NightG/M7 写入，必须进入本次 M7 隔离根。

`M7_LOCAL_READONLY_COPY`：模型需要读取且内容属于该 snapshot，应复制到 M7 自己范围，避免读取未来变化的正式原件。

`SHARED_IMMUTABLE_CODE`：确实无内容状态、无写入副作用的可执行代码/依赖，可显式 allowlist 共享，不要求为了形式复制。

`EXTERNAL_LIVE_CAPABILITY`：网页/API/MCP 等真实外部能力，按 M7 已有权限边界单独记录，不冒充本地可销毁对象。

`DISABLED_OR_TEST_OBJECT_ONLY`：会触碰不可接受现实资产或无法可靠隔离的能力，本轮禁用或只接专用测试对象。

不能用“它平时应该不会写”代替路径/权限事实。

## 4. 新增 Gate B：M7 独立 runtime bundle

M7 在 freeze 前先准备一个独立 runtime bundle / project root 的结构壳子。

原则：

- 所有 `M7_LOCAL_MUTABLE` 都位于 M7 自己根目录；
- 所有 snapshot 语义上需要固定的 model-visible 本地资料使用 M7 副本；
- 所有工具、文档与配置的可变资料路径都解析到 M7 对应位置；
- M7 自己的 `README` / AGENTS / 说明文档若承担“资料导航”职责，其中的路径与入口必须重写为 M7 对应位置或稳定逻辑资源名，不得继续指向 canonical NightG 项目或栖迟施工项目；
- 找不到 M7 路径直接 fail closed，不回退 NightG 正式项目或栖迟项目；
- 不用 junction/symlink/隐式 fallback 把“看起来在 M7”实际指回正式可写资料；
- 工程 audit/run metadata 可以与 NightG model-visible workspace 分层保存，避免无必要地把 `test_only/run_id` 文案塞进 NightG 的普通资料。

这不要求把所有 npm/python/library/只读可执行文件物理复制一份。隔离目标是内容、状态和写入边界，不是文件数量。

## 5. 递物箱裁决

### 不采用：M7 继续使用正式 NightG 项目里的递物箱目录

理由：递物箱本身就是双向文件中转与多模态处理入口，具备写入、生成、删除/清理、缓存或工具状态的可能性。继续共用正式目录会制造 M7 → canonical 的现实写入路径，也会让测试分支读取 branch point 之后本体新放入的文件。

### 采用：M7 自己的递物箱数据根 + 共享 API 能力

M7 建独立：

- inbox / outbox；
- work / temp；
- cache；
- queue / lock / local state（若当前实现存在）。

Gemini/OpenRouter API 本身属于外部能力，可以继续使用与 NightG 日常权限一致的调用方式；不要为了 M7 把 API secret 复制进测试项目正文。凭据应通过现有安全配置/环境入口提供。

同一个 API 凭据不会仅因为存在两个本地递物箱目录就天然产生“目录冲突”；真正需要在 inventory 中确认的是当前递物箱实现是否存在共享 daemon、固定端口、全局 lock、固定 cache/queue/state 文件或其它单实例资源。

如果存在这些共享本地状态：

- 优先参数化到 M7 run-local state/port/lock；
- 若当前实现无法可靠分离，则 M7 暂不并行启动第二实例，改用单次 on-demand test adapter 或暂时禁用受影响路径；
- 不为了保留递物箱而让 M7 写回正式 NightG 项目。

关于“NightG 是否会因此发现自己是分支”：M7 的硬目标不是密码学隐藏测试事实，而是不主动额外注入“你正在被测试”。因此优先解决真实写入隔离；同时 model-visible 工作区和普通资料使用中性结构/命名，不把工程 run metadata 无必要地暴露进正文。

## 6. 为未来 CLI / 小网页提前准备什么

本轮**不迁移 canonical NightG 正式资料**，也不把当前 Desktop 项目提前改造成 production Web runtime。

只提前做一个可复用的路径层：

- 定义一个 NightG runtime resource manifest / path map schema；
- 工具和运行入口优先通过逻辑资源名、runtime root + 相对路径、或 manifest lookup 定位资料；
- 不再新增直接写死 `NightG项目绝对路径` / `栖迟项目绝对路径` 的新依赖；
- 对已有硬编码路径做 inventory，并仅在 M7 副本/adapter 中完成必要参数化；不要为了 M7 直接重排当前 canonical 文件夹。

建议逻辑资源至少包含：

- `runtime_root`
- `workspace_root`
- `data_root`
- `agents_current/history`
- `persona_current/history`
- `foreground_current/history`
- `diary_root`
- `ledger_root`
- `memory_root`
- `dropbox_root/inbox/outbox/work/cache`
- `tool_state_root`
- `tmp_root`
- `log_root`。

M7 与未来 Web rehearsal/production 可以使用同一份**schema**，但绑定不同 root。

重要：M7 的 disposable 内容绝不因此成为未来 production 数据。未来小网页正式 migration rehearsal / production 仍从当时最新 canonical NightG 真源重新复制，只复用已经验证过的 layout、manifest schema、adapter 与路径规则。

## 7. 新的 pre-freeze 顺序

原本：

`integration audit → findings → final short catch-up → four-head alignment → freeze branch point → M7 branch`

现在收窄为：

`resource/path inventory`
→ `M7 isolated runtime bundle + path map skeleton`
→ `dropbox/local-tool isolation check`
→ `full pre-run integration audit`
→ `fix findings`
→ `final short catch-up`
→ `canonical_head = extracted_head = processed_head = store_head`
→ `finalize snapshot copies + resource manifest`
→ `freeze snapshot_cutoff / branch_point`
→ `start disposable M7 branch`。

静态工具、目录结构、adapter 与 path-map 可以提前准备；会继续变化的 canonical 对话/日记/状态仍在最终短 cutover 中补齐，避免把主框停太久。

## 8. Integration audit 新增必查项

完整 audit 至少增加：

- 是否还有任何 M7 model/tool 可写路径指向 NightG 正式项目；
- 是否还有任何可写路径指向栖迟施工项目；
- 是否存在测试路径缺失后 fallback 到 cwd/home/default/canonical 的逻辑；
- README、AGENTS、说明文档、脚本、工具配置中的绝对路径是否已映射；
- README/AGENTS/说明文档中的**间接导航**是否继续指向 canonical NightG 项目：例如“去某目录看”“文件在某项目下”“调用某工具时读取某位置”等；
- 对 README 中引用的每个本地目标是否做了闭包检查：目标若继续引用其它本地位置，也必须继续追踪，直到落到 M7-local、显式 shared immutable code、external live capability 或被禁用路径；
- mutable/read-only/external resource 分类是否与实际权限一致；
- 递物箱 inbox/outbox/work/cache/state 是否 test-local；
- API secret 是否未被复制进测试正文；
- 共享 daemon/port/lock/cache 是否会造成 M7 与 canonical 相互影响；
- runtime cwd/workspace roots/instruction sources 是否来自 M7 自己 bundle；
- NightG model-visible bundle 是否没有无必要的 test-run 工程说明；
- M7 销毁范围能否覆盖其本地内容性状态，而不误删 canonical。

## 9. 对来源 01 / 02 的影响

本裁决是现有设计的工程落实，不改变当前稳定产品语义：

- 02 已要求 M7 独立 runtime/data/state 且无 canonical fallback；
- 01 已要求未来固定 runtime root、workspace root 校验、manifest/相对定位以及 migration rehearsal 独立路径。

因此暂不修改 Project 来源 01/02；将本轮决定作为仓库当前 M7 pre-freeze 执行规则。

## 10. from → to

**Sol → 栖迟：M5 fixture 已放行后，下一步不要直接做原计划 integration audit。先完成 M7 `resource/path inventory` 与独立 runtime bundle/path-map skeleton，重点盘点 NightG项目 + 栖迟项目中被 NightG 实际引用的资料/工具/绝对路径，**包括 NightG 项目 README 中记录的资料位置和间接导航**，并为递物箱建立 M7 独立数据根，检查共享 daemon/port/lock/cache/state。为未来 CLI 只做稳定 manifest/相对路径层，不迁移或重排 canonical 正式资料。完成 inventory + bundle readiness 后 STOP 给 Sol，再放行 full integration audit；不要 freeze branch point、不要启动 M7。**
