export function importMarkdownLedger(sourceText) {
  const sections = sourceText.split(/^##\s+/m);
  const description = sections[0].replace(/^#\s+.*(?:\r?\n|$)/, "").trim();
  const rulesText = (sections.find(section => /^规则\s*(?:\r?\n|$)/.test(section)) ?? "").replace(/^规则\s*(?:\r?\n|$)/, "").trim();
  const transactions = [];
  let openingBalance, balance;
  const rules = new Map();
  for (const line of sourceText.split(/\r?\n/)) {
    const cells = line.trim().split("|").slice(1, -1).map(value => value.trim());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cells[0] ?? "")) continue;
    const [date, label, signedAmount, reportedBalance, note] = cells;
    const amount = Number(signedAmount), expected = Number(reportedBalance);
    if (!Number.isFinite(amount) || !Number.isFinite(expected) || cells.length !== 5) throw new Error("旧账本流水格式无法识别");
    if (openingBalance === undefined) openingBalance = balance = expected - amount;
    balance += amount;
    if (Math.abs(balance - expected) > 0.001) throw new Error(`旧账本 ${date} 的流水与余额不一致`);
    const ruleId = label === "周薪" ? "weekly-salary" : label === "每月固定零花钱" ? "monthly-allowance" : null;
    if (ruleId && !rules.has(ruleId)) rules.set(ruleId, {
      id: ruleId, label, amount: Math.abs(amount), anchorDate: date,
      ...(ruleId === "weekly-salary" ? { intervalDays: 7 } : { intervalMonths: 1 }),
    });
    transactions.push({
      id: ruleId ? `income:${ruleId}:${date}` : `legacy:${date}:${transactions.length}`,
      type: amount < 0 ? "expense" : "income", amount: Math.abs(amount),
      at: `${date}T00:00:00.000Z`, label, note: note ?? "", imported: true,
    });
  }
  if (!transactions.length) throw new Error("旧账本没有可识别的流水");
  const declared = sourceText.match(/余额[：:]\s*([\d.]+)\s*元/);
  if (declared && Math.abs(Number(declared[1]) - balance) > 0.001) throw new Error("旧账本汇总余额与流水不一致");
  return { currency: "元", openingBalance, transactions, incomeRules: [...rules.values()], description, rulesText, projectionOnly: false, parsed: true, source: "frozen_markdown", sourceText };
}

export function* incomeDueDates(rule, today) {
  let due = new Date(`${rule.anchorDate}T00:00:00.000Z`);
  for (let guard = 0; guard < 1000 && due.toISOString().slice(0, 10) <= today; guard += 1) {
    yield due.toISOString().slice(0, 10);
    if (rule.intervalMonths) due.setUTCMonth(due.getUTCMonth() + Number(rule.intervalMonths));
    else due = new Date(due.valueOf() + Number(rule.intervalDays) * 86400000);
  }
}
