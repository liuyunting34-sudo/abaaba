# 栖迟：卡片施工开工前对齐

日期：2026-10-08

状态：**START ALIGNMENT DONE / NEW BRANCH READY / IMPLEMENTATION NOT STARTED**。

青翎已授权按固定入口对齐并从当前 main 创建新施工分支。本记录只交接开工状态，不新增设计或宣称能力已经实现。

## 入口与基线

已按顺序读取：

1. 仓库根 `README.md`；
2. 当前 main `docs/CURRENT_HANDOFF.md`；
3. 当前 main `docs/Sol_context_reference清醒卡人物卡与资料页社交接入施工单_20261008.md`。

新分支：`qichi/context-reference-cards-20261008`。

起点：当前 GitHub main `f9ed511425e75cb624448ac1589097fe633abd78`。没有从退休的 Archive403 分支或 2026-10-07 旧基线起步，没有带入主运行目录的未提交网页修改。

Archive403 已在 main 验收、清理、关账和合并；不再读取旧阶段做重新验收。

## 对齐后的最短路线

1. 先核对当前 provider / app-server 是否存在合规的低权限参考入口：模型可见，但不是 user / assistant / system / developer 消息。此项目前**尚未核实**；缺少入口立即 STOP 给 Sol，不能伪装角色。
2. 入口可行后，实现当前轮一次性 context_reference、顶部三格与清醒卡二次选择、人物卡精确名字命中与 24h 冷却、资料页“社交”。不自动搜索 Archive，不猜人物身份，不将 reference 写入 Archive / Diary / foreground / snapshot。
3. 首批人物卡按施工单只使用允许的双方可见主线生成 DRAFT，交青翎初审后才激活；无法确认的事实留空。清醒卡用公开日记原文和真实 locator，不另存 Archive 正文。
4. 新增能力最后一次相关修改后成功一次即可；只做施工单列出的受影响验证。测试可用合成 fixture 或当前 accepted memory 的 disposable clone，不扶正测试框、不把测试状态反向覆盖正式 memory。
5. 清理测试/临时私人副本后，正式 M7 原地增量接入、必要时 reopen/rebind；接入前后各一次确认当前 locator 不回滚。完成交接后 STOP，恢复自然生活。

需要青翎参与：首批人物 DRAFT 清洗/补全/激活，及页面实际使用反馈。技术入口与接线由栖迟核实，不交给青翎盲选。

## 必须保留的现状

- 外置 project root：`C:\Users\86130\Documents\灯下`。
- formal thread：`01a11712-1f71-7b11-a649-75e83577252a`，保留已发生的自然对话；不主动新建框或重新 assemble Archive。
- 当前 accepted chat locator：`m3.index.c316f051d289408c25c89233224ec8ee`。
- 当前 accepted codex locator：`m3.index.ce96140b851a29408fd5861af697386e`。
- 正式 memory 不从旧 frozen / pre-403 locator 重建。测试只能复制当前基线，不能扶正。
- canonical / old-M7 写边界不放宽；模型 `gpt-5.6-sol / openai / medium`、official Memory off 不变。
- Windows sandbox 临时 unelevated 与恢复备份保持，手机 Tailscale 问题另案。

本轮只读固定入口、创建干净分支和记录对齐；没有实现代码、扫描私人正文、创建 thread、启动模型/测试或修改正式数据。下一步是第 1 步入口核实，不先制作卡片或扫描全量历史。
