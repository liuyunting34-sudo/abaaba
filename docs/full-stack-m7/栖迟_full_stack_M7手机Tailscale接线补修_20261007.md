# full-stack M7 手机 Tailscale 接线补修

日期：2026-10-07。青翎报告手机无法访问，并明确授权补上现有新框的 Tailscale 接线。

## 原因与最小修改

新 living 启动脚本仅绑定 `127.0.0.1:4318`，没有沿用小网页已验收的 Tailscale 双入口。只给该脚本增加 `--tailscale`：从本机 `tailscale ip -4` 取得地址，沿用现有 `assertSafeBindHost` 校验和 `createAdditionalServer()`。两个监听共享同一应用、认证、状态与 thread；不绑定 wildcard、局域网或公网，不改访问控制合同。

## 本机结果与试用

- 原后端 PID 5492 在 active turn 为空时停止；同一 root 重开为 PID 27328。
- 监听：`127.0.0.1:4318` 与 `100.88.210.85:4318` 均由 PID 27328 提供。
- thread identity hash 前后相同：`769caf5b8fce1e76589cbd3379c2242689894f2a26faeb2ffcc723fea38dd85a`；访问码文件 hash 前后相同。
- 未创建 thread/run/snapshot，未发送消息或调用模型；旧 M7 historical reference 未改。
- 启动脚本语法检查通过；电脑对两个入口各请求登录页均得到 HTTP 200。手机端是否正常由青翎真实试用确认，不把电脑检查写成手机已通过。
- 没有重跑全量测试、path/tool scan、模型 smoke 或记忆 probe。

以后重开现有新框：

```powershell
node scripts/start-full-stack-m7-living.mjs --root=runtime/full-stack-m7-living/20261007-03 --tailscale
```

不要带 `--create`，不要运行普通 `start:tailscale` 去另开非 living 后端。电脑继续使用 `http://127.0.0.1:4318`；手机在 Tailscale 已连接时使用 `http://100.88.210.85:4318`，登录使用原新框访问码。若 Tailscale IP 改变，以重开输出的地址为准。

## 同步与换框续接

青翎已明确要求将此次手机补修也同步进仓库：仓库用于同步和交接，避免换框后不清楚情况。青翎指出，栖迟这次换框后花了大量时间重复处理旧 M7 启动前已经确认过的事项；栖迟接受这项反馈。

后续从 README → CURRENT_HANDOFF → 当前详细记录恢复，直接继承已有的验收结论、冻结资料身份和已验证修复，不因换框重新盘点、审核或运行旧启动前检查。只有具体新故障或直接证据冲突才处理对应部分。本次同步没有重跑测试、重新启动后端或检查私人资料。

此次实现与本记录随本次提交同步至 `main`，固定入口同时更新手机地址、重开命令和补修提交。访问码、私人正文与 runtime 不上传。不新增第三方审核门。停止施工，交给青翎试用，出现具体故障再修。
