# full-stack M7 真实额度显示补修

日期：2026-10-07。青翎报告小网页仍未显示额度，要求在真实模型已接入后显示额度。

## 原因与实现

聊天页、资料页、资料详情页的额度栏仍是固定横线，没有向后端请求真实额度。并非模型接入失败。

复用现有已登录 app-server，只增加认证后的只读 `GET /api/quota`，调用 `account/rateLimits/read`。按官方接口优先取 `rateLimitsByLimitId.codex`，否则取兼容的 `rateLimits`。`usedPercent` 是已用百分比，页面显示 `100 - usedPercent` 的剩余百分比；保留官方返回的窗口长度和重置时间。

官方依据：[Codex app-server — Rate limits](https://learn.chatgpt.com/docs/app-server#6-rate-limits-chatgpt)。这是账号共享额度，不是该 M7 独享额度，也不是消息次数或 token 估算。只返回显示所需字段，不返回登录凭据、账号身份、credits 或消费操作；不改变任何登录、模型、额度或权限配置。

三张现有页面加载同一个 `quota.js`，打开时刷新，页面可见时每分钟刷新，回到页面时刷新。无数据、窗口字段缺失或请求失败时显示横线，不将缺失当作 0 或 100。重置时间放在提示文本中。未改变现有布局、工具或记忆接口。

## 最小验证与实际运行

- 新增额度窄测试 `3/3 PASS`：多桶与兼容视图、剩余百分比与 0/缺失值区分、显示文字与重置提示，以及认证后的只读 HTTP 接线和无数据处理。
- 初次测试因沙箱临时目录 realpath 权限失败；允许正常宿主权限后原三个测试通过，未因此扩大测试。
- 本机真实只读查询成功；后端接线生效后 `/api/quota` HTTP 200，返回 300 分钟窗口剩余 96%、10080 分钟窗口剩余 99%。这些只是当时快照，不是固定额度。
- 聊天、资料、资料详情三个页面 HTTP 200，均包含同一额度脚本。是否在电脑/手机上显示顺手，由青翎刷新后试用确认；没有冒充真实浏览器视觉验收。
- 同一 existing root 重开：后端 PID `27328 -> 30104`；停止前 active turn 为空。沿用 `--root=runtime/full-stack-m7-living/20261007-03 --tailscale`，未创建 run/snapshot/thread。
- thread hash 前后相同：`769caf5b8fce1e76589cbd3379c2242689894f2a26faeb2ffcc723fea38dd85a`；token 文件 hash 前后相同。保留电脑 loopback 和手机 Tailscale 双入口。
- 没有发送新 M7 消息或模型 turn，没有动旧 M7、canonical、冻结资料或已有 path/tool 检查；没有重跑全量测试或模型 smoke。

## 交付与停止

实现、说明和 CURRENT_HANDOFF 同步到 main。青翎刷新现有页面试用即可，不需要重新登录或换框。无需追加第三方审核门；发生具体显示问题时再局部修复。
