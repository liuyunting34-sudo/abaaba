# Sol：M5 二轮复核与 R3 Receipt 发行权限补丁（2026-09-27）

> 状态：**CHANGES REQUIRED / 首轮 A、C 已关闭；B 仍有 1 个发行权限 blocker**
>
> 复核分支：`qichi/m5-incidental-resurfacing-20260927`
>
> 补丁提交：`44162d85849dc709b509e08709d5f622a31f3e09`
>
> 上轮依据：`docs/memory/Sol_M5首轮复核与权限恢复完整性补丁_20260927.md`
>
> 本轮只处理 R3 source-open receipt 的发行权限，不重开其它 M5 设计。

---

## 1. 已关闭项

### A. active review binding 真 CAS

通过。

补丁增加 M5 专用 per-canonical exclusive head lock：

- compare + write 在同一临界区；
- 同一 previous 的并发 writer 最多一个成功；
- 另一方明确 CAS conflict / retry required；
- synthetic 并发 regression 已覆盖；
- 没扩成通用 transaction / lock framework。

stale lock 当前 fail closed，留给后续真实 runtime 运维策略，作为已知 limitation，不阻塞 synthetic M5。

### C. DELIVERY_PENDING 恢复

通过。

现在 recovery 先询问 private sink：

- `accepted`：按 pending snapshot 补交 DELIVERED 事实，不重复注入，不让后续 EXCLUDE/SUPPRESS 改写已经发生过的送达；
- `not_seen`：重新验证当前 lifecycle / review set / candidate，再决定是否允许首次送达；
- `unknown/error`：fail closed。

pending snapshot 保存无正文事实与 bundle fingerprint；accepted 后的历史事实与未来权限变化已正确分离。

对应 crash + human EXCLUDE、crash + SUPPRESS、not_seen + SUPPRESS、unknown status synthetic regression 都符合上轮要求。

### 同批收紧

通过：

- bucket policy 已改为显式 `{version, granularity}`；
- synthetic v1 仅支持 month，但不再把 month 伪装成永久 schema；
- pool resolver 会从 current canonical 重新机械核对：
  - source_time
  - time_bucket_key
  - fragment_key
- outer-integrity 自洽但派生字段伪造时 fail closed。

---

## 2. Blocker B 尚未真正关闭

### 当前补丁做了什么

现在 M3 成功 R3 read 会调用：

`store.issueR3SourceOpenReceipt(body)`

该方法把 receipt 写入：

`control/r3-source-open-receipts`

M5 只接受：

`{ receipt_id }`

并从 store 重新读取 issuer record。

这比上一版“调用方自己传 body + hash”明显更好。

### 仍然存在的问题

`issueR3SourceOpenReceipt(body)` 当前本身仍是 **M1MemoryStore 的普通公开方法**，并且：

- 接受调用方提供的任意 receipt body；
- 不要求证明调用来自 M3 成功 read；
- 不在该方法内部重新验证 M3 read；
- 不要求 M3-only capability / issuer authority。

因此任意已经拿到 `store` 的内部调用方仍可以：

1. 找到一个真实 DELIVERED candidate；
2. 构造匹配的：
   - delivery_id
   - candidate_id
   - canonical_object_id / revision
   - sealed_handoff_id
   - actual_range
   - read_success=true
3. 直接调用：
   `store.issueR3SourceOpenReceipt(forgedBody)`
4. 得到一个真实存在于 issuer store 的 `receipt_id`；
5. 再交给 M5 `recordSourceOpened()`。

M5 后续验证会认为：

> “store 里确实存在 issuer record”

但这条 record 并不一定来自真正的 M3 R3 read。

所以当前只证明：

> 普通调用方不能自己伪造一个不存在于 store 的 receipt handle。

还没有证明：

> **只有 M3 的成功 R3 read 路径才能铸造 store 中可接受的 receipt。**

这正是上轮 blocker B 的核心。

---

## 3. 现有 regression 没覆盖这个绕过路径

当前测试覆盖：

- 正常 M3 read 产生 receipt；
- 手工造不存在的 receipt_id → 拒绝；
- receipt ID tamper → 拒绝；
- candidate/delivery mismatch → 拒绝；
- wrong range → 拒绝；
- replay → 幂等。

但没有测试：

> ordinary caller 直接调用 `store.issueR3SourceOpenReceipt(handcraftedMatchingBody)`。

这是现在最关键的反例。

---

## 4. 必须修改的行为合同

最终必须成立：

> **持有普通 M1 store 引用，不等于拥有“宣告 R3 已成功打开来源”的发行权限。**

也就是说，ordinary store consumer：

- 可以读取允许的 receipt record（如果当前模块合同需要）；
- 不能仅凭知道 receipt schema，就直接 mint 一个 M5 会接受的 source-open receipt。

真正的 issuance authority 只能绑定：

> 合法 structured trigger → M3 R3 read 成功 → actual bounded range 已完成验证

然后才允许持久化 receipt。

---

## 5. 最小实现方向

具体工程实现由栖迟选，以下都可接受，只要证明权限边界：

### 方案 A：M3-only narrow issuer capability

- generic M1 store 不暴露可直接传 arbitrary body 的公开 issuance API；
- M3 成功 read 路径持有一个普通 consumer 拿不到的窄 issuer capability；
- 只有该 capability 能提交 receipt；
- M5 只拿 reader / receipt handle。

### 方案 B：receipt store 的写端与普通 M1 store 分离

- M1 普通 runtime 只暴露 read side；
- M3 构造时单独注入 write-side issuer；
- M5 / 其他 consumer 不拿 writer；
- synthetic fixture 明确区分 writer 与 reader。

### 方案 C：等价的窄 authority 机制

允许其他最小实现，但不能靠：

- 命名约定；
- “正常代码不会调用”；
- 普通 hash；
- caller-supplied `issuer="m3"` 字段；
- 注释约定。

不要求：

- 加密签名平台；
- 通用 capability framework；
- 通用 auth 系统。

---

## 6. 必补 regression

至少增加：

### 6.1 ordinary store caller 不能 mint receipt

测试必须直接尝试当前危险路径的等价反例：

1. 建立真实 DELIVERED candidate；
2. **不执行 M3 R3 read**；
3. 用所有匹配字段手工构造一个看起来合法的 source-open body；
4. 尝试通过普通 store consumer 写 issuer record；
5. 必须：
   - API 根本不可用，或
   - 明确 authority/capability 拒绝；
6. M5 最终不得产生 SOURCE_OPENED。

### 6.2 真正 M3 success 仍能发行

- 合法 structured trigger；
- 成功 R3 read；
- M3 issuer 持久化 receipt；
- M5 用 handle 记录 SOURCE_OPENED；
- replay 幂等。

### 6.3 M3 普通 read 不自动发行

没有 `source_open` correlation 时：

- R3 正常读取行为不变；
- 不产生 source-open receipt。

---

## 7. 不要顺手改

本轮不要再碰：

- CAS；
- pending delivery recovery；
- bucket policy；
- random selection；
- timing；
- human revision；
- production model；
- real Archive；
- engagement / adaptive frequency；
- M6/M7/M8/M9/UI。

只封住 receipt writer authority。

---

## 8. 当前结论

```text
M5 second review:
  blocker A: CLOSED
  blocker C: CLOSED
  bucket/recompute tightening: CLOSED
  blocker B: STILL OPEN

remaining engineering blocker: 1
issue:
  public store.issueR3SourceOpenReceipt(arbitraryBody)
  still lets ordinary internal store consumers mint issuer records

required property:
  ordinary store access != R3 receipt issuance authority

subject blocker: 0
real Archive: LOCKED
production models: LOCKED
M6/M7/M8/M9/UI: LOCKED
```

完成这一处窄补丁后再交 Sol 复核。
