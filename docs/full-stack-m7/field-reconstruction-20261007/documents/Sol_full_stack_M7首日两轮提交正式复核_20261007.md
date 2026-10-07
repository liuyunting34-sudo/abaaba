# Sol：full-stack M7 首日两轮提交正式复核

> 日期：2026-10-07  
> 状态：**ACCEPTED / CONTINUE NATURAL USE / NO NEW CONSTRUCTION GATE**

## 1. 本次复核范围

青翎说明今天栖迟有两轮交付，并确认后半轮包含相对 W9 的网页细节调整。

按仓库实际提交拆分：

### 第一轮：真实新 M7 建立与直接使用补修

- `53d6fdd666`：frozen-source disposable M7 → Web/CLI living 接线并创建新框；
- `a0d9d2bce6`：同一 living M7 增加 Tailscale 手机入口；
- `715ee572bf`：同一 living M7 显示真实账号共享 Codex 额度。

### 第二轮：青翎试用后的网页与账本调整

- `0ac5ec340a`：小账本、系统默认阅读字体、首页固定手写字图片化；
- `29946849bd`：交接记录。

本次只审当前提交实际改动，不重开 W9 或 readiness。

## 2. 第一轮复核结论：ACCEPTED

真实 living M7 的实现符合 `Sol_full_stack_M7真实启动最小复用施工单_20261007.md` 的 reuse-first 要求。

### 做了什么

- 复用旧 M7 出生前的 2026-10-04 frozen package；
- 复用原 736-item startup context identity；
- Archive 继续使用已验收的 `m7-live-recall.mjs`；
- Diary 直接使用现有 M1 + M4；
- foreground 从 frozen baseline 的空状态开始；
- 只新增 Web/CLI living profile、薄 provider 接线和 Web projection；
- 新建独立 run/snapshot/thread/root，不复用 old M7 的生活状态。

### 为什么成立

仓库 evidence 与代码一致确认：

- Archive / Diary / foreground、timeline、attachments、dropbox、cache、logs、backups、local session 都绑定 new run root；
- runtime provider 不指向 canonical NightG；
- runtime provider 不指向 old M7；
- canonical fallback=0；
- canonical write-back=0；
- old M7 保留为 parked historical reference；
- 旧 M7 目录只在“创建新副本时作为 frozen source copy 来源”被只读访问，living runtime 重开后不依赖该目录；
- frozen context 从固定 cutoff 提取并用旧 identity hash 校验，不读取当前尾部来扩展 baseline。

两个启动时局部失败（空目录 copy、undated public document projection）属于真实创建过程碰到的实际问题，修复范围窄，未触发模型 turn，也未扩建新测试门。处理方式符合当前项目规则。

### 手机与额度补修

Tailscale 补修只让同一 backend 增加手机可访问的 Tailscale 监听，不创建第二个 M7。

额度补修只调用现有 app-server 的只读 `account/rateLimits/read`，页面显示账号共享剩余比例；失败显示未知，不改模型、账户或额度设置。

两项均 ACCEPTED。

## 3. 第二轮网页调整复核：ACCEPTED

### 首页

W9 原插画、入口和深色结构没有重做。

只把原 HTML 欢迎文字替换成一张透明 WebP 手写文字图：
- “欢迎回家”
- `Since 2026.05.07`

青翎已完成主观视觉验收，因此 Sol 不重复做视觉评分。

### 字体

HTML 正文统一改成系统默认阅读字体：
`system-ui / PingFang SC / Microsoft YaHei / sans-serif`

原 W9 手写字体下载和正文楷体覆盖已移除。首页手写感只由小图片承担。

这是呈现层变化，不影响聊天、记忆或 runtime。

### 小账本

代码复核确认：

- GET `/api/library/ledger` 只读取，不补账；
- POST `/api/library/ledger/reconcile` 才明确执行“一键补账”；
- 原 frozen Markdown 不修改；
- 新补入的到期固定收入只写 new M7 的 run-local overlay；
- 使用稳定 ID 去重；
- 同一 backend 内 reconcile 串行，重复点击不会重复入账；
- 原账本用途、规则、流水与备注可投影到网页；
- 无法可靠解析时回退显示原文，不伪造余额；
- 手机账本布局只调整显示，不改数据。

本轮只跑了直接相关账本 / W6 adapter / 首页资源窄检查，没有重新跑 readiness、模型 smoke 或全量 regression。符合停止条件。

## 4. 一个非阻塞停车场

`incomeDueDates()` 的月收入推进当前使用 JavaScript `setUTCMonth(+1)`。

如果未来某个月收入规则锚定在每月 29 / 30 / 31 日，遇到没有对应日期的短月份时，日期可能发生 rollover，不能严格保证“每月同一日”。

当前没有必要读取私人账本确认实际锚点，也没有当前失败证据；青翎已实际观察本次补账成功。

因此：

- 不阻塞当前 M7；
- 不要求栖迟现在修；
- 不追加测试；
- 若以后真实账本在月末规则上出现日期异常，再做一处窄修。

## 5. 最终结论

本次两轮交付正式 ACCEPTED。

当前动作：

> 青翎继续自然使用同一个 full-stack M7。后续只按真实使用中出现的具体问题做维护，不重新开启 W9/readiness，不做预防性扩建。

旧 M7 继续保留 parked historical reference，不删除。

不进入 M8 / M9 / M10 / W10 / W11。

## 一句话

> 今天真正做的是“把已经验过的旧 M7 脑子接到 Web 上，再按青翎实际使用反馈修手机、额度、账本和页面”；没有重新造记忆系统，也没有重新跑昨晚那套保护性测试。
