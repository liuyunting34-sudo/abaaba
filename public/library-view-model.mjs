export function foregroundVersionOptions(index) {
  const options = [];
  if (index.current) options.push({ ...index.current, state: "current" });
  else options.push({ version: "", state: "empty", updatedAt: null });
  options.push(...index.history.map((entry) => ({ ...entry, state: "history" })));
  return options;
}

// Keep free text and unfamiliar fields visible when the author edits the booklet.
export function peopleBookSections(content) {
  const sections = [{ heading: "", entries: [] }];
  const lines = String(content).replace(/^\uFEFF/, "").split(/\r?\n/);
  if (/^#\s+人物小册子\s*$/.test(lines[0])) lines.shift();
  for (const line of lines) {
    const heading = line.match(/^##\s+(.+)$/);
    if (heading) {
      sections.push({ heading: heading[1].trim(), entries: [] });
      continue;
    }
    const entries = sections.at(-1).entries;
    const field = line.match(/^([^：:\s][^：:]{0,19})[：:]\s*(.*)$/);
    if (field) entries.push({ label: field[1].trim(), text: field[2] });
    else if (entries.length) entries.at(-1).text += `\n${line}`;
    else entries.push({ label: "", text: line });
  }
  return sections.map(section => ({
    ...section,
    entries: section.entries.map(entry => ({ ...entry, text: entry.text.trim() })),
  })).filter(section => section.heading || section.entries.some(entry => entry.text));
}
