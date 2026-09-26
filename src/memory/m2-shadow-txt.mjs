import { integrityHash } from "./contracts.mjs";

const HEADER = /^\[(M\d{6})\]\[(\d{4}-\d{2}-\d{2}T[^\]]+)\]\[(U|N)\]$/;
const RANGE = /^\[(CORE|LEFT_HALO|RIGHT_HALO)_RANGE (M\d{6})-(M\d{6})\]$/;
const EDGE = /^<<< (CORE|LEFT_HALO|RIGHT_HALO) (START|END) >>>$/;
const SECTIONS = ["LEFT_HALO", "CORE", "RIGHT_HALO"];
function range(ids) { return { start_id: ids[0], end_id: ids.at(-1), message_ids: ids }; }

export function parseShadowSampleTxt(raw) {
  if (typeof raw !== "string" || !raw.trim()) throw new Error("shadow sample TXT is empty");
  const lines = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const claimed = {};
  const sections = Object.fromEntries(SECTIONS.map((name) => [name, []]));
  let active = null;
  let current = null;
  let sourceFrame = null;
  let sampleId = null;
  function flush() {
    if (!current) return;
    current.text = current.lines.join("\n").replace(/\n+$/, "");
    delete current.lines;
    sections[active].push(current);
    current = null;
  }
  for (const line of lines) {
    const id = /^\[SAMPLE (S\d{2})\]$/.exec(line);
    if (id && !active) { sampleId = id[1]; continue; }
    const claim = RANGE.exec(line);
    if (claim && !active) { claimed[claim[1]] = [claim[2], claim[3]]; continue; }
    const edge = EDGE.exec(line);
    if (edge) {
      if (edge[2] === "START") {
        if (active || !SECTIONS.includes(edge[1])) throw new Error("shadow sample section nesting is invalid");
        active = edge[1];
      } else {
        if (active !== edge[1]) throw new Error("shadow sample section end is invalid");
        flush(); active = null;
      }
      continue;
    }
    if (!active) continue;
    const frame = /^\[SOURCE_FRAME (.+)\]$/.exec(line);
    if (frame) { flush(); sourceFrame = frame[1]; continue; }
    const header = HEADER.exec(line);
    if (header) {
      flush();
      current = { id: header[1], timestamp: header[2], role: header[3] === "U" ? "user" : "assistant", visible: true, mainline: true, source_era: "chat", source_frame: sourceFrame, lines: [] };
      continue;
    }
    if (!current) { if (line.trim()) throw new Error(`unexpected text outside a message in ${active}`); continue; }
    current.lines.push(line);
  }
  if (active || current) throw new Error("shadow sample section is incomplete");
  if (!sampleId || !sections.CORE.length || !sections.LEFT_HALO.length || !sections.RIGHT_HALO.length) throw new Error("shadow sample requires sample ID, CORE and both halos");
  const all = SECTIONS.flatMap((name) => sections[name]);
  const ids = new Set(all.map((message) => message.id));
  if (ids.size !== all.length) throw new Error("shadow sample has duplicate message IDs");
  for (const name of SECTIONS) {
    const actual = range(sections[name].map((message) => message.id));
    if (JSON.stringify(claimed[name]) !== JSON.stringify([actual.start_id, actual.end_id])) throw new Error(`${name} range differs from TXT header`);
  }
  const core = range(sections.CORE.map((message) => message.id));
  const messages = all.map(({ timestamp, ...message }) => message);
  return {
    copy_kind: "isolated_history_copy", source_object_id: `shadow-${sampleId}`, source_date: sections.CORE[0].timestamp.slice(0, 10),
    source_era: "chat", closed_copy: true, regression_core: core,
    messages, original_input_fingerprint: integrityHash(raw),
  };
}
