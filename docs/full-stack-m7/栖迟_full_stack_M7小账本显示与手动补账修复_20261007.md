# full-stack M7 小账本显示与手动补账修复

日期：2026-10-07。状态：**IMPLEMENTED / QINGLING TRIAL REPORTED / SOL CODE REVIEW PENDING**。

## 最终约定与实现

- 使用现有新 M7 副本中的 `黑风寨小账本.md` 及其 Web projection，不重新复制本体、不改原 Markdown/projection。
- 原流水转换为网页余额、日期、收入、支出、事由与备注；用途说明和原规则完整显示。原手工记账说明保留为历史，另标明当前网页补账方式。
- 青翎确认：**打开只查看，点击“一键补账”才补齐到期固定收入**。GET 不写账，POST reconcile 才写；补完直接更新余额/流水，不显示正常状态下的期数提示。异常不伪装成功。
- 固定收入沿用原记录：周薪按七天周期，月收入按日历月份同一日推进，按上海日期判断到期；历史与新增收入共用稳定 ID 去重。补账写入现有 run-local overlay，同一后端串行处理，重复点击不重复入账。
- 手机收入/支出并排，日期、事由、备注各占整行，长备注换行；电脑保留五列表格。未扩建全站实时刷新或新模型工具。
- 无法识别的账本仍可查看原文，禁止据此伪造余额或补账。

## 必要证据与复核入口

- `tests/ledger-living.test.mjs` 三项合成测试通过：原流水/用途/规则保留、日历月份、只读 GET、明确 POST、并发/重复去重、重开保留结果。直接受影响的既有 W6 ledger adapter 测试亦通过；没有模型调用或私人原账本 fixture。
- 真实只读接口的原余额/笔数与副本一致，用途/规则与原文一致；加载修复前后原文、projection、thread/token hash 不变。栖迟未代按真实补账。
- 青翎报告账目已记入；后续同一页面只读显示补账后的余额。这是使用反馈/页面观察，不写成已审计每笔真实流水。
- 390px、320px 只读排版检查无流水/单元格横向溢出。手机最终是否好用以青翎试用为准；未重跑已闭合的全量或模型测试。
- 实现：`src/ledger-markdown.mjs`、`src/library-store.mjs`、`src/server.mjs`、`public/library-detail.js`、`public/styles.css`。

当前复核从 `docs/CURRENT_HANDOFF.md` 的批次入口继续。仍使用同一新 M7；本体、旧 M7、run/snapshot/thread identity 均未因这次修复改变。
