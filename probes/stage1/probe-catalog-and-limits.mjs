import { fileURLToPath } from "node:url";
import path from "node:path";
import { AppServerClient } from "./app-server-client.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const fixtureCwd = path.resolve(scriptDir, "fixtures");
const client = new AppServerClient({ cwd: fixtureCwd });

function windowShape(window) {
  if (!window) return null;
  return {
    windowDurationMins: window.windowDurationMins ?? null,
    hasUsedPercent: Number.isInteger(window.usedPercent),
    hasResetTime: Number.isInteger(window.resetsAt),
  };
}

function rateShape(snapshot) {
  if (!snapshot) return null;
  return {
    limitIdPresent: typeof snapshot.limitId === "string",
    primary: windowShape(snapshot.primary),
    secondary: windowShape(snapshot.secondary),
  };
}

try {
  await client.initialize("nightg-stage1-catalog-limits");
  const [catalog, limits] = await Promise.all([
    client.request("model/list", { limit: 100 }),
    client.request("account/rateLimits/read"),
  ]);

  const buckets = limits?.rateLimitsByLimitId ?? {};
  process.stdout.write(
    `${JSON.stringify(
      {
        probe: "stage1-catalog-and-limits",
        models: (catalog?.data ?? []).map((model) => ({
          id: model.id,
          hidden: model.hidden,
          isDefault: model.isDefault,
          defaultReasoningEffort: model.defaultReasoningEffort,
          supportedReasoningEfforts: (model.supportedReasoningEfforts ?? []).map(
            (entry) => entry.reasoningEffort,
          ),
        })),
        legacyRateLimit: rateShape(limits?.rateLimits),
        rateLimitBuckets: Object.fromEntries(
          Object.entries(buckets).map(([key, value]) => [key, rateShape(value)]),
        ),
        ordinaryUsageAllowedKnown:
          typeof limits?.ordinaryUsageAllowed === "boolean",
      },
      null,
      2,
    )}\n`,
  );
} finally {
  client.close();
}
