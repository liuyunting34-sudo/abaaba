function quotaWindow(value) {
  if (!value || typeof value.usedPercent !== "number" || !Number.isFinite(value.usedPercent) ||
      typeof value.windowDurationMins !== "number" || value.windowDurationMins <= 0) return null;
  return {
    remainingPercent: Math.max(0, Math.min(100, 100 - value.usedPercent)),
    windowDurationMins: value.windowDurationMins,
    resetsAt: typeof value.resetsAt === "number" && Number.isFinite(value.resetsAt) ? value.resetsAt : null,
  };
}

export function normalizeAccountQuota(response) {
  const bucket = response?.rateLimitsByLimitId?.codex ?? response?.rateLimits;
  return {
    source: "account/rateLimits/read",
    scope: "account_shared",
    limitId: bucket?.limitId ?? null,
    primary: quotaWindow(bucket?.primary),
    secondary: quotaWindow(bucket?.secondary),
  };
}
