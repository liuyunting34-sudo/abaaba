# Sol：full-stack M7 首句前相对路径闭包窄查

日期：2026-10-07
状态：ONE NARROW READ-ONLY CHECK / NO MODEL / NO REGRESSION

青翎尚未发送新 M7 第一条自然消息。当前只补一个已有扫描未机械证明的点：实际 living AGENTS / README / config / profile / manifests 中，如存在相对路径引用，解析后不得逃出 new run，也不得落到 canonical 或 old M7。

已有结论不重做：
- 现有 living startup scan 已检查实际 AGENTS、README、config、profile、run manifest、provider bindings、library manifest；
- 已知 canonical / old-M7 绝对路径 unresolved=0；
- writable roots 全属 new run；
- canonical fallback/write-back=0；
- 旧 M7 2026-10-04 path audit 已处理 README、hooks、正式 profile、共读、Gemini 等历史问题。

唯一补查：
- 只读读取上述 7 个 active 文件；
- 抽取 path-like 引用；
- absolute path 只能属于 new run 或已批准的 shared immutable code；
- relative path 按真实工作目录解析后必须仍留在 new run；
- 同时检查是否存在可落到 canonical / old M7 的 active plugin/tool/profile binding。

只输出 body-free 结果：扫描文件数、escaping refs 数、canonical refs 数、old-M7 refs 数。若有 hit，只给文件、行号、类别与 hash，不提交私人正文。

停止条件：
escaping refs=0、canonical refs=0、old-M7 refs=0 即 PASS 并立即停止。
不调用模型，不跑 smoke，不跑 regression，不检查私人内容，不扩大施工。

这不是新的 readiness，只是把现有 absolute-path 检查遗漏的相对路径解析补齐。
