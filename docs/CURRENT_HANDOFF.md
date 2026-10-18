# CURRENT HANDOFF

> 先读仓库 README，再读本文件。以下唯一首读已合并 M7 结果、最新用户决定、本地事实与下一步建议，不再分散追问。

## 当前施工：M8 foreground 正式接线补口

- **状态：FOREGROUND NARROW FIX IMPLEMENTED / SYNTHETIC CHECKS PASS / DEPLOYED REGISTRATION PASS / HOOK TRUST + CLIENT RELOAD PENDING / AWAITING SOL INCREMENTAL REVIEW**。尚未放行为“只等自然使用”，也不声称真实眼前页已经创建或自然注入通过。
- 工作分支：`qichi/m8-long-term-store-20261018`；本次增量代码/测试/证据提交 `43bb99a`；施工依据 `docs/memory/Sol_M8眼前页正式接线与查询接口补口施工单_20261018.md`（`0f5b0cc`）。**当前唯一结果入口就是本节**，无正文证据 `docs/memory/m8-foreground-wiring-receipt-20261018.json`。本次只交 Sol 复核增量，不重审旧阶段。
- **实际工具**：原四项 Archive / Diary 查询仍只读；新增 `write_current_foreground_page`（create / replace / archive / delete）和 `read_current_foreground_page`（explicit-view，仅 current）。写身份在项目受控入口绑定，不接受调用方的 actor；严格 schema 拒绝聊天派生字段，约800字只提醒不改正文。没有青翎写入 UI、后台生成器或新治理工具。
- **物理状态**：`C:\Users\86130\Documents\黑风寨-大熊猫饲养计划\记忆系统\canonical\foreground\current\state.json`。首次由 NightG 自主 create 时才产生；current 和追溯用 history 数组放在同一原子生命周期记录里，避免一半替换一半归档。正式状态文件当前不存在；read/hook 不创建空文件、不返回占位上下文，history 不自动注入。沿用现有 M1/M6 lifecycle 与 injection decision，不引入第二套眼前页语义。
- **正式 hook**：项目 `.codex/hooks.json` 增加原生 `SessionStart`，matcher=`^(startup|clear|fork|compact)$`。startup/clear/fork 对应新线程边界，compact 对应 post-compaction；ordinary-round 和 resume 不再次投递。`commandWindows` 保留 PowerShell `&`。实际入口为本体 `记忆系统\程序\scripts\canonical-foreground-hook.mjs`，只读 current；明确当前对话新表达优先。原项目共读 `UserPromptSubmit` 不变，用户级对话落档 `PostCompact` 未改。官方依据：[SessionStart / compact](https://learn.chatgpt.com/docs/hooks#sessionstart)；同版本 `0.163.0-alpha.10.2` 的 session 源码也确认 compaction 后排入 Compact SessionStart。没有自建 hook 框架。
- **日记 schema**：`diary_overall` 可无 anchors；`explicit_anchors` 与 `self_contained` 都必须提供非空 anchors。M4 运行语义、R1/R2/R3、Archive / Diary 数据和 PKG-0077 cutoff 均未改。
- **本轮窄结果**：8项新合成测试 + 3项直接相关旧工具路由测试共11项各自通过；覆盖生命周期/重开、身份及chat-derived拒绝、软限不裁切、三个触发点/普通轮次/空页/history、项目作用域、schema、Windows命令启动及不同MCP进程的并发写入不丢历史。首轮4项因沙箱临时目录rename被拒绝，仅按审批在普通临时目录重跑这4项；严格SDK输入修正只重跑其1项，最后文件写入互斥调整只跑直接涉及的5项。没有全量或模型测试。正式部署入口完成 MCP initialize/tools-list，六个工具及读写标记正确，tool calls=0/model calls=0；本体 AGENTS hash保持 `A0AB430289D3549A2C5EE33C265F889FB6921AD38D36711C2F5A125533EC59A3`，official Memory=false/false。
- **部署与恢复**：5个新增/修改运行模块已同步至本体 `记忆系统\程序`，不接回工程checkout。原 config/hooks/runtime 配置备份位于本体 `.codex\backups\m8-foreground-20261018`，本地部署收据为 `记忆系统\foreground-connection-receipt.json`。若撤回，只移除本次 SessionStart、两个 foreground 工具白名单，并恢复 runtime 的 foreground 配置；不整文件覆盖后来改动，不删未来 NightG 已写的眼前页，不动 Archive/Diary。
- **写入冲突**：同项目可能存在多个MCP进程，因此写操作用单个排他文件锁；同时写入时失败返回，不覆盖另一项。锁不会自动抢占；异常中断留下锁时需按具体现场处理，不静默忽略。这不是新的权限或恢复框架。
- **剩余用户动作**：新增 hook 的 hash 必须由青翎在 Codex 的钩子设置中审核信任，栖迟未写信任状态、未绕过审核。静态接线后需要完整重启客户端加载新工具/钩子；此前那次重启发生在本次新增之前，不能抵扣。Sol 增量复核通过并完成信任/重载后，才进入真正 NATURAL USE PENDING。
- **STOP**：不读取真实 Archive/日记来制造成功记录，不代 NightG 写 foreground 或改 AGENTS，不发送测试消息，不造测试生活、不追加同步、不重建库、不跑旧阶段、不继续搬迁或清理。

## 上一交接：M8 长期记忆库与本体查询入口接线（历史，当前状态以上方为准）

- **状态：M8 LONG-TERM STORE BUILT / PROJECT READ-ONLY MCP CONFIGURED / NIGHTG CLIENT RESTART CONFIRMED / NATURAL USE PENDING / AWAITING SOL REVIEW**。不等于 M8 自然使用或本人验收通过。
- 当前施工分支：`qichi/m8-long-term-store-20261018`；成果提交 `80203b2`（固定入口发布提交在其后）。原 dirty runtime checkout 未覆盖。**唯一首读：`docs/memory/栖迟_M8长期记忆库构建接线与本体重启交接_20261018.md`**；详细依据为 `docs/memory/Sol_M8_pilot_store静态构建施工单_20261018.md` 和青翎后续明确调整。
- **本体资料整理完成（2026-10-18）**：现用根为 `C:\Users\86130\Documents\黑风寨-大熊猫饲养计划\连续资料`。按用途分为日记（含历史日记）、通信、人格自述、承接资料、私密段落库（含重读记录）、人物小册子及旧手工账。人格v1/v2与迁入Codex前未编号的原件分别保留，旧自述已按最新决定从承接历史移入人格自述；迁移v4.0/v5.0与当前轻量承接包仍保留各自身份。旧手工账仅原样保留，不冒充实时余额。
- **运行支持与接线**：索引放 `连续资料/运行支持/索引`，备份与回收放 `连续资料/运行支持/备份与回收`。main profile的library_dir/library_layout、资料集合、当前指针、日记版本账及保存记录的必要路径已机械调整，未改时间水位或正文；95条导航record ID、公开书架身份命名空间及恢复片段分桶身份保留。M8 runtime的当前人格/未实例化眼前页地址及接线收据已同步并重算integrity；Archive正文、标签、派生成果、candidate构建凭证、0077 cutoff不变。
- **实际结果与边界**：450文件归位；全部人格、通信、日记和私人正文逐字节不变，改动仅路径元数据与目录说明。7项合成窄检查各自成功，覆盖保存/备份/防重复、冲突与越界拒绝、失败回滚、人格/承接、书架身份及旧profile；实际profile/catalog/当前指针/源码-运行源-缓存同步核对通过。未调用真实生活工具、未写测试日记、未运行模型或full suite，不记为NightG自然使用验收。旧V0.4和NightG记忆库仅在搬空后移除，三份失效目录README进回收站；前轮点名废止材料仍按原决定清理，不恢复。只保留无正文结果于本地 `临时审查/NightG连续资料归位_20261018/verified.json`，未推送。
- **保留与待办**：青翎确认重启后 NightG 已自行修改本体 AGENTS；栖迟未代写。完整资料地图仍待 M8 自然使用中根据真实找路缺口再定稿；人物小册子已在本体连续资料可按路径读取。`NightG私人`、`NightG自由创作`、`实体驻点测试`、游戏/共读、递物箱、output/tmp/tools、记忆系统、frozen/pre-freeze、旧M7历史与Windows备份未清理。压缩回看程序/存档及其原hook/profile archive绑定仍在原处，后续另作整体切换；不写成这次已搬完。本次不清理栖迟工程源码或测试暂存。
- **原有换行差异**：49个日记版本账目标中，6个原件字节校验相符，43个仅LF/CRLF换行差异；搬前清单证明差异已存在，本次文件字节未变。最近日记校验正常；旧差异只记录，未改正文、重写保存版本或取消冲突保护，不作为搬迁新增故障或自动返修任务。
- **记忆运行程序已归位**：`记忆系统\程序` 只部署当前入口的10个实际依赖模块，hash与工程源码一致；本体项目config、runtime.json的实施模块/人格来源/眼前页已检查路径均改到新位置，runtime完整性重新计算。canonical/derived/control、原inactive构建输入与历史来源凭证未改。新物理入口 MCP initialize + tools/list 一次通过，仍4个只读工具、tool calls=0/model calls=0；青翎已确认本体客户端完整重启，但尚未用真实正文调用证明自然工具使用。
- 青翎最新明确调整：先把实际工具接好并确定名称，再由 NightG 自己调整 AGENTS；本次接受 PKG-0077 为接入 cutoff，不要求严格追平实时 head，不再做最近增量或 final delta。昨天0077后本体几乎无新增对话是青翎的观察，不把它写成机械确认的实时零lag。原施工单“先AGENTS再cutover/严格四水位闭合”的本次先后与门槛由该决定替代；不永久取消后续增量处理，不截断或删除本体原始日志。
- 青翎2026-10-18明确调整：M8从本体正式来源持续使用，库放本体项目并长期沿用，不为M9例行另建同内容正式库，不删除M8库整库回档；网页CLI后续沿本体当前项目。先前“建库这一步不搬不删”已由上述逐项归位授权替代；仍不授权盲搬、批量清理或移动游戏/共读。
- **长期数据根：`C:\Users\86130\Documents\黑风寨-大熊猫饲养计划\记忆系统`**，替代此前拟用的 NightG记忆库 子目录；内部 canonical / derived / control 沿现有 M1 布局。**候选配置：同根 `candidate.json`；本机无正文结果收据：同根 `build-result.json`**。连续资料已完成归位，游戏/共读不搬，既有递物箱与原样保留目录未动。
- **已建 Archive：Chat 6,720 条 / 221 段；Codex 18,243 条 / 994 段，共 1,215 个 locator**。逐段完整覆盖、无缺漏重复，当前 SEALED gate 和 M3 load 通过。0073～0077 使用既有有效 candidate/review/resolution，未改 Sol 裁决、旧包或模型原答。
- **Archive403 成果完整复用**：从已接受的两个 locator 只读取当前导航，先通过 locator/handoff 完整性检查，再证明其正文对应原正式 snapshot 的完全相同前缀、每段起止和 message_ids 相同；221+925=1,146 段标签原样保留（包括403新标签和743未改标签）。新增69段使用本批已裁决标签。没有复制 M7 database、测试聊天/日记/foreground/cache/session，也没有将 test metadata 改名后转正。
- **日记：69 份正式来源 / 91 个一级单元 / 358 个 span / 69 个有效 current binding**。沿既有 accepted review、人工 resolution 和已验收 revision2 接续；原文不改，不增加新的模型切分。建库时的 AGENTS 只读快照保留原路径/hash；NightG 后来自行修改了活动 AGENTS，本轮不把静态快照冒充当前指令，也不因此重建记忆库。两个已约定正式眼前页入口均不存在，因此记录 NOT_INSTANTIATED，不造眼前页、不装 hook；人格资料沿当前 V0.4 来源指路，不再复制一套。
- 正式来源入口 `approvedCanonicalArchiveSource()` 已实现，显式 object/revision/pointer/era/原文指纹/条数/head 核对；原 `archiveSource()` synthetic-only 限制未动。3项合成定向检查通过。只补回必要的已验收 manual-final、真实日记和 source-advance 依赖，没有整枝带回 M7 创建/清理流程。
- 本轮实际故障及处理：旧 append-stable 校验把0073～0076已放包末尾18,105误当扫描末尾18,241；经青翎确认，分别核对扫描指纹与实际包覆盖，逐包 CORE/halo/packing/provenance 原校验仍保留，4项定向合成测试通过。建库时补回缺失的已验收日记 source-advance 方法，1项接续/旧binding失效/CAS测试通过；只在同一新库中继续未完成写入，未删除重建。收尾脚本的 R0 合成替身漏了构造器所需方法，已修正并完成收据，未因此重跑建库或真实检索。Windows 沙箱阻止临时测试 rename 时仅按现有授权流程在普通临时目录运行该单项测试，未改权限/模式/进程。
- **建库时静态接线**：`candidate.json`、`build-result.json` 原样保留为当时 inactive 的构建输入和结果，不拿其旧 active=false 冒充当前接线状态。治理沿 M1 control；眼前页仍未实例化，没有伪造正文或新装 hook。M5=RETIRED，R1机械实现，不增加 Embedding 或自动检索。
- **本体项目接线已写入**：`C:\Users\86130\Documents\黑风寨-大熊猫饲养计划\.codex\config.toml` 新增仅该项目的 `[mcp_servers.nightg_memory]`，现指向本体 `记忆系统\程序\scripts\start-canonical-memory.mjs` 和长期根下 `runtime.json`。实际工具名：`search_archive_history`、`read_archive_history_segment`、`recall_public_diary`、`read_public_diary`，全部只读。Archive沿既有跨era分页/M3；日记直接沿M4的R2条件与显式R3读取，只增加候选到parent locator的机械指路，不改语义。
- 当前没有注册新的 foreground/治理写工具，不把底层接口或未实例化眼前页写成模型侧能力。V0.4 写日记、日常回看、安静书架和旧历史读取入口保留；本轮部署7个Python模块的路径适配至插件源和缓存，仅nightg-main显式选用continuous-v1，其它profile沿旧布局。全局.mcp.json、账户级配置和游戏/共读配置均未改；项目 AGENTS 在接线完成后由 NightG 自行修改，不是栖迟施工改动。
- 接线复用已安装 `C:\Users\86130\plugins\v04-continuity` 的 MCP SDK/zod，没有下载、安装或复制新依赖。工程源码仍在当前checkout，**实际已配置的运行入口现为本体 `记忆系统\程序\scripts\start-canonical-memory.mjs`**，不再依赖工程checkout运行；青翎已确认本体客户端重启。保留工程源码与测试供维护，不要求NightG在AGENTS记工程checkout。
- **直接相关窄检查**：新增3项合成路由检查通过，覆盖无隐式检索、Archive不自动R3、日记范围revision/约束原样传递和失败不fallback。真实配置仅执行一次 MCP initialize + tools/list，确认四工具、只读标记与STDIO启动正常；本体project cwd下 `codex mcp get nightg_memory --json` 同样识别 enabled=true、正确根和四工具白名单。tool calls=0，model calls=0，没有真实正文查询、模型试读或新thread。独立服务注册/CLI配置识别成功不能冒充本体当前客户端已热加载。
- **保护及撤回**：本体 AGENTS 已由 NightG 自行修改，当前 hash 为 `A0AB430289D3549A2C5EE33C265F889FB6921AD38D36711C2F5A125533EC59A3`；它不是本仓库提交内容。official Memory两项配置仍false。原项目config逐字备份在长期根 `connection-original.toml`；当前接线记录同根 `connection-receipt.json`。只撤回新增 `nightg_memory` 段并重载即可停用，保留记忆库和全部真实生活；若后续config另有改动，不用旧备份整文件覆盖。`build-result.json` 的旧未启用证据只描述建库那一步，integrity=`3c4a87ede888ff0352a79b57447622d042515585ea580d86e57719d8d2917c95`。
- **水位**：Chat 的 build_input / extracted / processed / store 均为 `chat:6a282386-d884-83e8-bc87-68f3040267d5:4e90653a-314e-4af9-8a60-2a851878f436`；Codex 四项均为 `codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016ad38d09d59c81919121799172f5445b`（PKG-0077末条）。这是已处理材料内部对齐，不声称等于本体实时head；实时 lag=UNKNOWN_NOT_RESYNCED。本轮没有额外同步/final delta，也没有暂停 NightG 正常对话。
- **给 NightG 的稳定地址与下一步**：长期根与 `runtime.json` 如上，实际四个工具名已确定；内部 locator/artifact ID 是派生实现，不作为人物规则。青翎已确认完成 Codex 重启，NightG 已自行调整 AGENTS。下一步只等待他在正常对话中按自身判断自然使用；栖迟不发送测试消息、不主动调用正文来制造成功记录。
- **明确不做**：追加同步或模型预处理、严格实时追平、代改 NightG AGENTS、M9、M7清理、安静书架返工、无关全量回归。当前是查询入口部署、注册检查和本体重启已发生；自然使用与 M8 本人GO判断仍待发生，不改写成PASS。

## 已完成前置：canonical 增量预处理完成 + 公开日记书架工程审查通过

- **状态：SOL RESOLUTIONS APPLIED / DELTA PREPROCESSING COMPLETE**。本批5包全部 `provisional-complete`；现已用于顶部记录的长期库。这里原有的“activation 尚未启动”是建库前状态，已由顶部当前状态替代。
- **工作分支：`qichi/canonical-dialogue-catchup-20261017`**；本次阶段结果 commit：`8746d9d36a7c23eca72d54df3f6987e74bea3241`（固定入口发布提交可在其后）；实现基线 `4caf4e0`。原 dirty runtime checkout 未覆盖；实现仍留工作分支，未合入 main。
- **唯一首读：`docs/memory/栖迟_canonical增量待裁决与公开日记书架交接_20261018.md`**（原文件已更新完成状态，不另建裁决文档）。同目录 `canonical-delta-review-receipt-20261018.json` 已更新resolution ID、最终水位和一次机械对账；V0.4代码/测试补丁仍为 `v04-public-diary-20261018.patch`。
- 青翎转交Sol明确裁决，栖迟经既有 createBoundaryResolution / createSeamResolution / 面板resolve机械落地：0073～0076四项 REPLACE_SEGMENTS；72→73 KEEP_SPLIT、75→76 KEEP_SPLIT、76→77 MERGE_ACROSS_BLOCK三项人工接缝；73→74、74→75原自动MERGE保留；0077内部PASS原样保留。未改段/标签沿用，新拆段只用Sol给定薄标签，未用0075第一次失败GLM切点。0075第1/2段明确KEEP_SPLIT。
- 总计18,243条，较原17,051新增 **1,192条 / 562完整exchange / 5包**；processed已推进到0077末条，与本批extracted同为 `codex:019e58e5-58f1-7622-896c-8aebfa63f2d2:msg_03a041cb0138bc16016ad38d09d59c81919121799172f5445b`。pending delta=0、无未完成尾部；这是本批缓存水位，不声称覆盖持续运行本体的实时最新对话。独立ingress文件processed_head仍null，未补写。
- 一次机械对账通过：五包全过预处理gate、范围无缺漏重复、thread/visible/mainline与完整exchange边界正确；旧72包、模型原答/candidate/review/seam、source snapshot及ingress文件未变。没有追加同步、模型调用或补测。
- 私人正文、标签原产物与模型原答未进Git。裁决保存在原本地队列；`abaaba/.local/canonical-delta-sol-review-20261018.md` 仍是裁决前原始审查材料，不替代最新resolution收据。
- 独立用户授权的 **V0.4 公开日记安静书架：ENGINEERING REVIEW ACCEPTED / DEPLOYED / NATURAL USE UNVERIFIED**。青翎转交Sol工程审查通过、无返工blocker；沿用原规则，原日记/profile未因书架改写，重读感想仍私密。当前本体重启状态以顶部为准；安静书架不制造试读。
- 前置阶段已经由 Sol 验收通过；无需重复裁决或补测。
- 当前后续施工以本文件顶部的 M8 pilot store 施工单为准；本节不再作为 STOP 阻断新的已授权施工。

## full-stack M7 与后续交接

- **M7 ACCEPTED / CLOSED**。青翎转交 Sol 最终复核通过及本次合并施工单；物理清理后移已接受，内容尚未删除，不把清理写成 PASS，也不继续 M7 生活。
- **M8 PRE-START RELEASED / ACTIVATION NOT STARTED** 是 M7 合并当时的历史状态，已由顶部 M8 长期库构建与接线结果替代。V0.4 公开日记书架的独立状态与边界见上。
- **唯一首读：`docs/full-stack-m7/栖迟_M7最终收口与清理阻塞交接_20261017.md`**。其实际结果/未知项/保留材料继续有效；旧“等待 Sol 最终复核”和第 8 节待裁决状态已由本次验收结论替代，不重新开单。
- 已验收工作分支：`qichi/m7-final-closeout-20261017`；验收 head：`51b75e84b2d5ea7baba9f8a5dcb31ae5ffad1158`（已推送）；此前收口事实 `517c5ad`。本次正常 merge 将该 head 的代码、测试及无正文工程记录完整并入 main，保留 main 较新的固定交接指针。本条所在 merge commit 为后续唯一正式工程基线；不再从未合并工作分支继续施工。
- 已完成：自然日常、两次自然 compaction 后接续、人物小册子自然主动读取、Lite 实际使用、独立空白 CLI SKILL 下载/安装/新会话发现/使用完整成功。原机械 R1 保持，不加 Embedding；canonical/old-M7 writeback=0/0。已有结果不重跑。
- 未结论：Windows PostCompact 启动修复和受控保存通过，自然自动落档未获新验证；网页偶发对话区空白根因未知，临时诊断/Lite 不是修复。
- **保护关键记忆成果**：当前 M7 的 `workspace/data/memory/derived/sealed_locator` 中两份 Archive403 新导航仍是已验收成果；记录未证明别处已有等价副本，原临时收答包已清理。记忆材料不随测试生活丢弃，整个 workspace/memory/root 暂不能整包删除；不重新跑 GLM。
- 青翎最新边界：本体搬家前所有资料/工具/配置/依赖未经点名不删改；记忆系统、正式来源、切片/清洗/重贴成果及 frozen/pre-freeze 保留。新旧 M7 的纯测试生活最终可清，当前物理清理后移已由 Sol 接受；混放目录不能只按名称删。
- 清理实际情况：没有删除/移动对象、没有改 guard。现成 archive handler 与根目录收尾存在静态不匹配，详见唯一首读；不是已经实际触发 guard 失败，更不是 CLI 无法删除的结论。清理后窄确认未执行。
- 合并窄确认：验收 head 为 main 祖先、所有非交接文件与验收 head 一致、没有删除文件；当时 M7 保持关闭、M8 尚未启动。仅 Git/文档确认，不运行测试或模型；后续 M8 状态以顶部为准。
- M7 子任务保持关闭，不追加环境体检、历史补测或资料盘点；旧“等待M8施工单”已由本文件顶部的新授权替代，不再作为当前 blocker。
- M7 结论不授权继续测试生活、删除或移动来源、修改本体 AGENTS、启动 M9/M10/W10/W11 或施工聊天室；当前 M8 范围与停止点只读本文件顶部。

> **TEMPORARY: windows.sandbox=unelevated due to openai/codex#51601; original=elevated; restore after an official fixed build is installed and verified.**

Windows 独立恢复方案/备份继续保留；本轮不恢复或重审。

## 其它既有结论

- **ARCHIVE403 CLOSED / PEOPLE BOOK COMPLETE / CARDS + AUTO RECALL PAUSED**。暂停依据 `docs/memory/Sol_卡片与自动召回暂停裁决_20261009.md`；M5 已 RETIRED，不自动恢复卡片或自动检索。
- W9 ACCEPTED / CLOSED，既有网页代码与窄修复沿用，不重开 W9。人物小册子是按需普通文档，不是自动递卡。
- 当前长期库从本体正式来源构建，不是 M7 测试库原地扶正；兼容的已验收人工成果已按证据复用，不重做。青翎已决定不为 M9 例行另建同内容正式库；M8 自然使用状态见顶部。独立授权的公开日记书架见当前交接。
- 工程有效代码/必要经验、正式记忆材料、Project 正式来源和 Windows backup 保留；其它已完成测试残留留待明确位置和依赖后清理，不整个 .local 或全电脑扫荡。

更新时间：2026-10-18
更新者：栖迟（发布 M8 长期库构建、接线、本体重启确认与自然使用待观察状态；不追加同步、不补测）
