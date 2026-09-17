# NightG 小网页：阶段 1 Codex 能力矩阵

> 状态：**阶段1与P04补充探针完成，等待 Sol 最终放行阶段2**
> Codex CLI 基线：`0.154.0-alpha.6.2`
> 测试范围：仅隔离夹具、只读账户能力与虚构 task；不接 NightG 真实资料。

## 阶段结论

- 核心聊天链路（创建 / 流式回复 / 落盘 / 重启恢复 / 派生）成立。
- 额度窗口、AGENTS实际生效与桌面端可见性成立。
- 模型目录、官方记忆和压缩完成事件存在不同程度的实验性或不可靠性，均已有不阻塞聊天的备用路线。
- NightG日常白名单工具的后端往返成立：合成dynamic tool完成模型请求、后端执行、结果回传与turn闭合。
- Windows通用shell与逐次审批闭环仍不成立，但按最新产品边界降级为独立停车场问题，不再天然阻塞阶段2。
- 本阶段不修改NightG真实资料、插件、全局hook或权限，不用完全访问绕过故障。

## 验证规则

每项开始前先记录风险、通过行动、失败行动与停止条件。得到足以改变后续路线的证据后立即停止，不做重复确认。

| 编号 | 能力 | 具体排除的风险 | 通过后的行动 | 失败后的行动 | 停止条件 | 当前结论 |
|---|---|---|---|---|---|---|
| P01 | app-server 初始化与只读查询 | 静态 schema 存在，但真实运行时无法握手或读取关键目录 | 固定最小客户端握手，继续虚构 task 探针 | 只修协议适配；必要时改用 daemon/proxy，不进入网页开发 | 初始化成功，并各取得一次诊断、模型、额度接口的可判定回执 | **通过（有限制）**：stdio握手、模型目录、额度与隔离cwd线程筛选可用；实验诊断方法运行时不支持；Windows daemon生命周期不可用 |
| P02 | task 创建、读取、恢复与派生 | 无法稳定维护多个底层 task，导致无感换框架构不成立 | 采用逻辑对话到 task 映射 | 若派生不可用则改为新建 + 尾部承接；若创建/恢复不可用则阶段 2 阻塞 | 隔离目录中的虚构 task 各完成一次确定性操作 | **通过（有限制）**：已有turn的task可跨进程恢复和派生；零turn空task不持久化，不得当作已可靠建框 |
| P03 | 流式消息与 turn 生命周期 | 页面无法可靠显示增量回复或判断一轮真正结束 | 定义统一事件适配层 | 退回可用的完成事件组合；若无法判定结束则阶段 2 阻塞 | 一次虚构回复的开始、增量、完成顺序可重建 | **通过**：5个文本增量；turn开始、完成顺序明确；重启后保留1轮并可恢复 / 派生 |
| P04 | 工具、错误、审批与回传 | 网页无法承载NightG日常白名单工具；或错误地把通用shell审批当成唯一工具路线 | 首期采用网页后端注册的窄dynamic tools；高风险能力以后单独加保护 | dynamic tool失败则停下；Windows shell继续留停车场，不以完全访问绕过 | 一次合成工具完成模型请求、后端结果回传、可见事件与turn闭合 | **日常工具路线通过；shell路线仍阻塞**：dynamic tool完整往返成功；Windows沙箱命令与逐次审批问题降级为独立停车场项 |
| P05 | 模型目录与思考等级 | UI 选择与真实可用值不一致 | 从运行时目录生成选择项 | 使用锁定的受支持默认值，并明确隐藏不可验证选项 | 取得目录并证明一次下一轮设置行为 | **部分通过 / 需适配**：目录结构与思考档位可读，显式GPT-5.5+low已成功生效；当前缓存兼容错误令目录只返回GPT-5.5，首期不得据此认定只有一个模型 |
| P06 | 5 小时与周额度 | 网页只能猜额度或展示陈旧数据 | 直接显示真实读取结果 | 隐藏额度组件并明确“当前不可取得”，不自行估算 | 接口返回可识别窗口结构，或明确证明不可用 | **通过**：登录账户返回300分钟与10080分钟窗口，二者均有已用百分比和重置时间；可直接作为额度UI数据源 |
| P07 | compaction 事件 | 自动换框无法可靠知道压缩是否真正完成 | 以明确完成事件触发实验策略 | 保留压缩提示 / 手动换框，关闭自动策略 | 真实事件序列可判定，或证明当前版本没有可靠完成事件 | **不可靠 / 采用备用路线**：已加载合成task接受手动压缩请求，但120秒内没有完成通知或明确失败；首期只做手动换框，自动策略默认关闭 |
| P08 | AGENTS、V0.4 插件与钩子 | CLI task 没有加载正式运行所依赖的边界与工具 | 在后续隔离副本中接入 | 分别设计窄适配器；不直接改真实资料 | 合成标记与测试根目录各取得一次明确证据 | **部分通过 / 必须适配**：隔离AGENTS被发现且实际控制模型输出；当前CLI多次报告hooks配置被忽略，V0.4工具又受P04阻断，不能宣称正式插件链已可用 |
| P09 | 官方记忆 | 小网页 task 与桌面端记忆行为不同 | 保留官方记忆作为一层 | 只依赖 AGENTS + 按需资料；不阻塞核心聊天 | 一次受控观察足以判断是否可用，不测试内容质量 | **实验能力可开，不作底盘**：合成task的记忆模式设置被运行时接受，但方法要求experimentalApi，未测试真实内容召回 |
| P10 | 桌面端可见性与心跳 | CLI task 不能沿用桌面端管理入口 | 继续由桌面端管理心跳 | 以后增加网页侧窄入口；不阻塞阶段 2 | 可见 / 不可见和可唤醒 / 不可唤醒各得到明确结论 | **桌面可见；心跳未验证**：app-server合成task出现在桌面端Tasks列表并共享同一thread ID；不为非核心能力额外创建定时任务 |
| P11 | 断线、协议变化与明确报错 | 接口失效时页面假装正常 | 适配层采用版本检查与失败显式化 | 阶段 2 前补最小兼容门；不静默降级 | 一次断线和一次未知字段 / 方法情形均被明确识别 | **通过**：未知方法返回结构化RPC错误；进程退出后新请求明确拒绝，没有观察到静默回落 |

## 证据记录

### P01 静态协议盘点

- 本机 `codex app-server --help` 支持 stdio、WebSocket、daemon/proxy、TypeScript 绑定和 JSON Schema 生成。
- `generate-json-schema --experimental` 成功生成当前版本协议。
- 当前 schema 包含 `thread/start`、`thread/resume`、`thread/fork`、`thread/list`、`thread/read`、`thread/turns/list`、`turn/start`、`model/list`、`account/rateLimits/read`、`account/usage/read` 与 `thread/compact/start`。
- 这只证明协议表面存在，P01 仍需运行时握手。

### P01 运行时结论

- 沙箱内 Codex 主目录被替换为隔离目录，因此不继承真实登录；真实环境中的 `codex login status` 为“Logged in using ChatGPT”。后续需要账户能力的探针必须明确区分沙箱内 / 真实登录环境。
- 真实登录环境下，stdio初始化、`model/list`、`account/rateLimits/read` 与按隔离cwd筛选的 `thread/list` 均返回可判定结果。
- 额度结果包含 `rateLimits`、`rateLimitsByLimitId` 与 `rateLimitResetCredits`，足以进入后续适配验证；本阶段证据不保存账户具体百分比和重置时间。
- `server/diagnostics` 虽出现在带 `--experimental` 生成的schema中，但当前运行时拒绝该方法。结论：不把它纳入产品依赖。
- `codex app-server daemon version` 在 Windows 返回“daemon lifecycle is only supported on Unix platforms”。结论：Windows网页后端自行托管长期stdio app-server进程，不依赖daemon管理命令。
- 真实登录环境的模型缓存报错：`missing field base_instructions`，导致本次目录只返回一个模型。该问题转入P05，不重复执行P01。

### P02 空 task 生命周期结论

- 在同一app-server进程内，隔离cwd中的 `thread/start`、`thread/read` 与 `thread/fork` 均成功。
- `thread/fork.excludeTurns` 属于实验能力；未声明实验能力时运行时会明确拒绝。该优化字段不是产品必需，探针已移除，不启用实验能力只为追求少一次数据返回。
- 从未产生turn的空task没有形成可供新app-server进程恢复的rollout；跨进程 `thread/resume` 返回“no rollout found”。
- 结论：不继续重复创建空task。持久恢复必须在一次真实合成turn完成后验证，并入P03；空task不得被产品当成已经可靠落盘的会话。

### P03 流式与持久恢复结论

- 使用隔离fixture和一条极短的GPT-5.5低思考消息；模型只返回合成标记，没有调用工具或读取NightG资料。
- 收到 `turn/started`、5次 `item/agentMessage/delta`、`item/started/completed`、`turn/completed` 和token用量更新；可以确定一轮的开始、增量与完成边界。
- 重启app-server后，原task成功 `thread/resume` / `thread/read`，读取到1轮持久历史，并能从已持久task派生新task。
- `thread/start` / `thread/resume` 返回的 `instructionSources` 包含fixture中的 `AGENTS.md`。这证明指令文件被发现，P08后续仍需证明内容在模型turn中实际生效。
- P02与P03到此停止，不继续增加聊天轮数。

### P04 第一次审批探针结论

- 合成task按要求尝试执行一条只输出固定文字、不读写文件、不访问网络的PowerShell命令。
- app-server在发出任何审批请求前失败：`windows sandbox: CreateProcessWithLogonW failed: 2`。
- 因审批请求数量为0，不能把该结果描述为审批闭环成功，也不应通过 `danger-full-access` 强行绕过以制造绿灯。
- `windowsSandbox/readiness` 报告 `ready`，`permissionProfile/list` 返回只读、工作区与完全访问三个配置。
- 随后绕开模型，直接用 `command/exec`、显式 `:workspace` 权限配置执行同一条固定输出命令，仍在 `CreateProcessWithLogonW failed: 2` 处失败。
- 这已经把原因收敛到当前CLI的Windows沙箱执行层，而不是模型是否提出工具调用、是否选择了正确权限或网页是否回传审批。
- 不得用 `danger-full-access` 制造表面成功。该结论继续约束通用shell与高风险命令路线。

### P04 补充：后端 dynamic tool 往返结论

- 根据最新产品边界，NightG日常使用的是日记、检索、账本等后端白名单窄工具，不要求先取得通用Windows shell能力。
- 探针声明一个只返回固定标记、无文件读写、无网络、无外部状态变化的合成dynamic tool；使用 `approvalPolicy: never`，不调用Windows shell。
- app-server真实产生1次 `item/tool/call` server request；探针后端返回 `success: true` 与固定文本内容。
- 同一轮依次观察到dynamic tool的 `item/started` 与 `item/completed`，完成项状态与success均为成功；模型读取工具结果后给出精确预期回复，随后同一thread的 `turn/completed` 正常到达。
- 探针客户端同时按双向JSON-RPC规则修正路由：有method+id一律视为server request，不再用本地pending ID是否同号来猜测方向。
- `dynamicTools` 及 `item/tool/call` 在当前官方协议中仍属experimental API；阶段2必须做能力声明、版本检查与显式失败，不得静默假装工具可用。
- 结论：NightG日常白名单工具存在可行底盘。Windows通用shell与逐次审批仍未通过，但按Sol最新决策移入停车场；是否放行阶段2等待Sol复核。

### P05 模型目录与思考等级结论

- 当前运行时目录返回模型ID、默认思考等级和受支持思考档位，字段足以驱动选择器；本次GPT-5.5公开了 `low / medium / high / xhigh`。
- P03已经以显式 `GPT-5.5 + low` 完成一轮合成回复，证明至少该组合不是只存在于目录里。
- 但模型缓存仍报告缺少 `base_instructions`，本次目录只返回GPT-5.5。首期应从运行时目录生成选项，但目录异常时必须显式报错或锁定已验证默认值，不能把不完整目录当成完整产品范围。
- P05到此停止；不删除或重建用户缓存，不为枚举更多模型重复调用。

### P06 额度窗口结论

- `account/rateLimits/read` 返回主窗口300分钟（5小时）和次窗口10080分钟（7天）。
- 两个窗口都有已用百分比与重置时间字段；探针只保留字段存在性和窗口时长，没有保存账户ID、实际百分比或具体重置时刻。
- 网页可以直接读取该接口显示额度；缺字段或未登录时应显示“当前不可取得”，不得自行推算。
- P06到此停止，不为核对实时数值重复读取。

### P07 压缩事件结论

- 当前schema定义 `thread/compact/start` 与 `thread/compacted`；磁盘上的task必须先 `thread/resume`，否则压缩请求会明确返回“thread not found”。
- 对已恢复、含一轮合成对话的隔离task发起压缩后，请求被接受，但120秒内没有收到 `thread/compacted`，也没有得到可供状态机使用的明确失败通知。
- 短task可能没有值得压缩的内容，但产品不能依靠这个猜测把“没有完成事件”当作“已经完成”。
- P07到此停止。阶段3先完成手动换框；阶段4的自动策略保持默认关闭，只有在新版CLI或真实长测试task上观察到明确完成事件后再启用。

### P08 AGENTS、插件与钩子结论

- `thread/start` 报告发现隔离fixture中的 `AGENTS.md`；随后模型按其中要求只返回合成标记 `STAGE1_FIXTURE_AGENTS_OK`。因此AGENTS不只是被列出，内容确实进入了本轮指令环境。
- 当前CLI在每次加载task时多次报告 `ignoring hooks: ... found object`；这与桌面端现行hooks配置不能直接视为同一套稳定运行合同。
- V0.4插件本体声明本地MCP与工作流skill，但其实际工具闭环不能越过P04的Windows执行层阻断，也不能在阶段1改指真实资料来测试。
- 全局 `PostCompact` hook仍硬编码NightG正式session与正式归档目录。后续网页测试task不得继承或复用这条命令；即使当前CLI恰好忽略它，也不能把“解析失败”当成安全隔离。
- 结论：AGENTS路线可用；V0.4工具和hooks必须在后续使用隔离副本 / 窄适配器重新接入，不能宣称直接兼容。

### P09 官方记忆结论

- `thread/memoryMode/set` 在声明 `experimentalApi` 后接受了对合成task的 `enabled` 设置。
- 该方法仍属实验能力，本次没有拿真实账户记忆做内容问答，也没有验证召回质量。
- 产品可把官方记忆保留为机会性补充，但连续性底盘仍是AGENTS、逻辑时间线与按需资料；官方记忆不可成为换框正确性的唯一条件。

### P10 桌面可见性结论

- app-server创建的持久合成task真实出现在Codex桌面端Tasks列表，cwd与thread ID一致；不是只能由网页后端看见的隐藏会话。
- 这足以保留“桌面端作为管理 / 排查入口”的路线。心跳唤醒没有为测试额外创建定时任务，记为未验证但不阻塞核心聊天。
- 可见性确认后，合成task按计划归档，不留在普通任务列表制造干扰。

### P11 断线与协议错误结论

- 调用确定不存在的方法会返回带错误码的 `RpcError`，不会被当成空成功。
- app-server进程退出后，探针客户端保存断线状态；后续请求立即以 `app-server exited` 拒绝，不进入超时或静默回落。
- 正式适配层必须延续这一合同：协议不兼容、进程退出和字段缺失都要形成可见错误状态，不得假装功能正常。
