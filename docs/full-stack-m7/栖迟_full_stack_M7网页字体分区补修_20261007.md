# full-stack M7 网页字体最终约定

日期：2026-10-07。状态：**IMPLEMENTED / QINGLING PREFERENCE CONFIRMED / SOL CODE REVIEW PENDING**。

## 最终决定与实现

青翎确认：所有 HTML 文字使用清晰的系统默认字体，包含聊天、输入框、资料入口、固定顶部栏和各资料子页面。首页固定欢迎字保留手写外观，但用图片实现，不安装或下载字体。

- 阅读字体统一为 `system-ui / PingFang SC / Microsoft YaHei / sans-serif`。
- 移除原手写字体覆盖、字体下载规则及正文单独楷体覆盖；不上传字体文件。
- 首页手写文字的最终资源/效果见 `栖迟_full_stack_M7首页手写文字图片化_20261007.md`。
- 此决定来自青翎，不冒署 Sol 裁决，也不重开 W9 的历史验收。

## 必要检查

实际页面计算样式检查确认账本正文及聊天输入框使用默认阅读字体；最终静态检查确认没有手写字体下载规则。青翎试用确认默认字体符合阅读偏好。字体调整没有改变账目、聊天逻辑或后端状态，未为此重跑模型/全量测试。

实现入口：`public/styles.css`。当前批次从 `docs/CURRENT_HANDOFF.md` 继续。
