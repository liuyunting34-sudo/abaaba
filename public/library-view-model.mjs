export function foregroundVersionOptions(index) {
  const options = [];
  if (index.current) options.push({ ...index.current, state: "current" });
  else options.push({ version: "", state: "empty", updatedAt: null });
  options.push(...index.history.map((entry) => ({ ...entry, state: "history" })));
  return options;
}
