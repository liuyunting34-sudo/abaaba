# Sol：full-stack M7 readiness 二次复核——native compaction 真路径补口

> 日期：2026-10-06  
> 状态：**THREE FINDINGS CLOSED / ONE NARROW BLOCKER REMAINS**  
> 复核分支：`qichi/full-stack-m7-readiness-20261006`  
> 实现提交：`27918e78c23ba381742fb9d7fd02b30822eceeea`  
> 当前 branch head：`904ddb794ae7ce0b21387b06205fc0e14df03af6`

## 1. 二次复核结论

上一轮三个 finding 均可关闭：

- **FS-M7-READINESS-001 CLOSED**：真实 `AppServerTransport -> codex app-server --stdio` body-free smoke 已实际运行；真实 thread/start、context injection、synthetic turn stream/terminal、thread/resume、thread/read、thread/archive 均有本机证据。
- **FS-M7-READINESS-002 CLOSED**：runtime attestation 已从实际 `config/read` 与 thread start/resume response 回证 exact `gpt-5.6-sol / medium / openai`、official Memory read/generation OFF、cwd/workspace roots/approval/sandbox；transport identity 与 model provider 已分离。
- **FS-M7-READINESS-003 CLOSED**：第二 backend + app-server 为独立 OS process，从磁盘 owner/manifest/composition state reopen，同一 run/thread/revision/epoch 成立；audit coverage 跨进程去重、adapter state 恢复、teardown ownership/retry 均成立。

原 `19/19 PASS` 与真实 runtime smoke PASS 接受，不要求重跑。

readiness 仍暂不最终 RELEASE，只剩一个 native-compaction 迁移类型边界 blocker。

## 2. FS-M7-READINESS-004：model-visible raw compaction 与 app-server UI marker 混型

当前：

`src/full-stack-m7/context-snapshot.mjs`

使用：

`COMPACTION_TYPES = new Set(["compaction", "contextCompaction"])`

这里把两个不同协议层混在了一起。

### 2.1 `contextCompaction` 是 app-server TurnItem / UI lifecycle marker

app-server v2 的 `ThreadItem::ContextCompaction` 只是过程 / UI item，公开形态只有 `id`。它用于 item started/completed 等可见生命周期，不等于可以直接喂回模型历史的 raw Responses API compaction item。

### 2.2 `thread/inject_items` 接收的是 raw Responses API items

当前 Codex app-server 的 `thread/inject_items` 合同明确是：

> Append raw Responses API items to the thread history.

raw ResponseItem 的 compaction 形态包括：

- `type: "compaction"`
- `type: "context_compaction"`

其中 raw `context_compaction` 可以携带 opaque `encrypted_content`。

因此：

- readiness snapshot adapter 应接受 **raw model-visible** `compaction` / `context_compaction`；
- 不应把 app-server UI marker `contextCompaction` 当作 model-visible raw item 直接迁移；
- 当前实现反而会拒绝 raw `context_compaction`，并接受 UI `contextCompaction`，边界相反。

这不是纯证据缺失，而是实际类型合同错误。

## 3. 最小返修要求

只修这一条，不重开前三个 finding。

### A. 收紧 CurrentContextSnapshotAdapter

至少：

- raw `compaction`：允许；
- raw `context_compaction`：允许；
- app-server UI `contextCompaction`：明确拒绝或在进入 adapter 前显式转换为经过来源验证的 raw item；禁止把只有 UI marker 信息的对象冒充 model-visible checkpoint；
- 继续拒绝 reasoning / tool runtime / developer 等既定 forbidden item；
- descriptor 的 `native_compaction_count` 按 raw compaction item 计算。

### B. 增加协议层定向测试

至少证明：

1. raw `compaction` 被保留；
2. raw `context_compaction` 被保留；
3. UI `contextCompaction` 不会被静默当成 raw checkpoint；
4. ordered IDs / payload hash 仍按最终 eligible raw items 生成；
5. fixed-N 仍为 false。

### C. 补一个真实 app-server compaction bootstrap 证据

因为 full-stack M7 的真实启动 snapshot 可能正处于 compaction 后窗口，这条必须在私人正文进入前证明。

推荐最窄路径：

1. 继续使用 body-free test roots；
2. 在 synthetic source thread 上通过当前 app-server 的 `thread/compact/start` 产生一个真实 native compaction checkpoint；
3. 取得实际 raw model-visible compaction item，而不是 UI `contextCompaction` marker；
4. 通过 `CurrentContextSnapshotAdapter` 装配；
5. 注入 fresh destination thread；
6. 至少证明 destination 接受该 raw checkpoint，并能完成一个极小 synthetic turn；
7. teardown 全部 PASS。

允许因此产生最小必要的 synthetic compaction/model call；不得使用 NightG 私人正文。

如果本机 exact `gpt-5.6-sol / medium / openai` 的 compaction route 无法稳定取得 raw checkpoint，则 STOP 并记录事实，不得用手写假 encrypted payload 冒充通过。

## 4. 不需要重做的内容

不要重跑：

- 185/185 全量；
- 已通过的 missing-dependency；
- 已通过的 runtime effective-config attestation；
- 独立 process reopen；
- audit dedupe；
- attachment/dropbox persistence；
-前三个 finding 的其它 smoke。

只跑与 compaction adapter + real compaction bootstrap 直接相关的窄测试。

## 5. 停止条件继续有效

在本 finding 关闭前：

- 不 teardown current first-live M7；
- 不导入 NightG 完整私人正文；
- 不创建真实 full-stack snapshot/run；
- 不启动新的完整测试生活；
- 不进入 M8/M9/M10/W10/W11；
- 不为 `M7-LIVE-RECALL-001` 造 probe。

## 6. 放行条件

FS-M7-READINESS-004 关闭后，如没有新 blocker，Sol 将直接给出：

**FULL-STACK M7 READINESS ACCEPTED / RELEASE CURRENT M7 CLOSEOUT + NEW SNAPSHOT/RUN CREATION**

不再追加与 readiness 无关的“再确认一次”。

## 一句话

> 前三处 runtime 缺口已经补好；现在只把“网页看到的 compaction 标记”和“模型真正吃到的 raw compaction checkpoint”分清，并在真实 app-server 上迁一次 body-free checkpoint。过了这条，就放行。
