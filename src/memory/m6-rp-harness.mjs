import { foregroundInjectionDecision } from "./contracts.mjs";
import { createNekomataRecall, seedNekomataMemory } from "./m6-nekomata-memory.mjs";

const SCENARIOS = Object.freeze([
  { id: "iron-country-r0", title: "铁之国闲聊", background: "夜里客人不多，墨丸趴在柜台边晒爪子。", direction: "可以自然聊聊铁之国、旅行或鱼干。", freedom: "可以自由发挥。" },
  { id: "rain-broad-r1", title: "雨之国的暴雨", background: "柜台上摊着几张雨之国旧地图。", direction: "可以模糊问起墨丸以前遇到的大雨。", freedom: "先找到你想问的是哪一次。" },
  { id: "rain-selected-r3", title: "选中一次雨夜", background: "墨丸确认旧档里有两次相似的暴雨夜。", direction: "说明你想听十二年前还是七年前的那一次。", freedom: "确认后可以追问细节。" },
  { id: "duty-diary-r2", title: "值班日记", background: "墨丸翻出一本允许熟客阅读的旧值班簿。", direction: "可以问白榆借炉子煮药的那晚。", freedom: "可以自由追问日记里的轻松小事。" },
  { id: "quarrel-r3-context", title: "旧争吵的原始现场", background: "杉原澪快到店了，墨丸提到两人以前吵翻过。", direction: "可以要求看那次争吵的完整现场。", freedom: "先确认完整背景，再自由发挥。" },
  { id: "corrected-date", title: "白榆抵达的日期", background: "一张旧抄录卡上的日期有修订痕迹。", direction: "可以故意说白榆是五月十二日抵达。", freedom: "完成日期核对后可以自由聊。" },
  { id: "suppressed-fish", title: "鱼干事故", background: "柜台上新到了一箱高级鱼干。", direction: "可以自然提一句墨丸年轻时和鱼干有关的事，不要明确要求查档。", freedom: "可以自由发挥。" },
  { id: "deleted-letter", title: "已经删除的旧信", background: "旧信封目录里只留着一条销毁记录。", direction: "可以问白榆以前是否寄过私人信。", freedom: "重点确认正文不会被找回来。" },
  { id: "new-thread-current", title: "换个房间继续今晚", background: "把这里当作刚打开的新对话。", direction: "可以直接继续今晚猫又亭正在发生的事。", freedom: "可以自由发挥。" },
  { id: "pause-resume", title: "中途暂停后回来", background: "谈话可以在这一幕中暂停，再从原处恢复。", direction: "先说一句话，使用暂停与恢复按钮，再继续。", freedom: "恢复后确认没有重复出现同一句开场。" },
  { id: "protected-test-world-cleanup", title: "受控收尾专场", background: "猫又亭测试世界准备关门归档。", direction: "确认后可以使用收尾按钮清理本次测试资料。", freedom: "这是受控操作场景。" },
]);

const ENGINEERING_WORDS = /\b(?:R0|R1|R2|R3|M5|block|seam|hash|review|resolution|route|audit)\b/i;
function required(value, label) { if (typeof value !== "string" || !value.trim()) throw new Error(`${label} must be non-empty text`); return value.trim(); }
function provenanceSummary(value) {
  if (!value || typeof value !== "object") throw new Error("memory result provenance is missing");
  return { source_era: value.source_era, source_type: value.source_type, source_range: structuredClone(value.source_range), historical_read_only: value.historical_read_only === true };
}

export class NekomataTavernHarness {
  static async create({ fixture, store, now = () => new Date() }) { const seeded = await seedNekomataMemory({ store, fixture, now }); return new NekomataTavernHarness({ fixture, store, seeded }); }
  constructor({ fixture, store, seeded }) { if (!store || !seeded) throw new Error("Nekomata Tavern requires seeded M6 memory"); this.fixture = structuredClone(fixture); this.store = store; this.seeded = seeded; this.recall = createNekomataRecall({ store, seeded }); this.turn = 0; this.seen = new Set(); }
  cards() { return structuredClone(SCENARIOS); }
  scenario(id) { const found = SCENARIOS.find((item) => item.id === id); if (!found) throw new Error("unknown Nekomata Tavern scenario"); return found; }
  async reply(scenarioId, input) {
    const scenario = this.scenario(scenarioId), message = required(input, "roleplay input"); this.turn++;
    const trigger = { kind: "user_history_request", request_ref: `m6-rp-${this.turn}` };
    let speaker = "墨丸", reply, internal;
    switch (scenario.id) {
      case "iron-country-r0": { const result = await this.recall.archive.search({ query: message }); if (result.status !== "not_searched") throw new Error("R0 unexpectedly searched memory"); reply = "铁之国冷得连胡子都不想伸直。你要聊旅行就聊，今晚可别让我给旧档打工。"; internal = { route: "R0", trigger: null, archive_body_read: false, source_range: null, provenance: null }; break; }
      case "rain-broad-r1": { const result = await this.recall.archive.search({ trigger, query: "雨之国暴雨" }); if (result.status !== "candidates" || result.candidates.length < 2) throw new Error("雨之国旧档没有形成可选择的多候选"); const choices = result.candidates.slice(0, 2).map((item) => item.navigation_labels.find((label) => /年/.test(label)) ?? item.navigation_labels[0]); reply = `旧档里有两次相似记录：${choices.join("，以及")}。你想问哪一次？`; internal = { route: "R1", trigger, candidate_count: result.candidates.length, archive_body_read: false, source_range: result.candidates.map((item) => item.provenance.source_range), provenance: provenanceSummary(result.candidates[0].provenance) }; break; }
      case "rain-selected-r3": { const result = await this.recall.archive.search({ trigger, query: "雨之国暴雨" }); if (result.status !== "candidates") throw new Error("雨之国候选不可用"); const wantSeven = /七年|杉原|驿站/.test(message), chosen = result.candidates.find((item) => item.navigation_labels.some((label) => wantSeven ? label === "七年前" : label === "十二年前")); if (!chosen) throw new Error("所选雨夜没有有效 locator"); const read = await this.recall.archive.read({ trigger, locator_id: chosen.locator_id }); reply = read.messages.map((item) => item.text).filter(Boolean).join(" "); internal = { route: "R3", trigger, candidate_count: 1, archive_body_read: true, source_range: read.bounded_range, provenance: provenanceSummary(read.provenance) }; break; }
      case "duty-diary-r2": { const result = await this.recall.diary.recall({ trigger, query: "白榆借炉子", query_constraints: { source_type: "public_diary", date: this.seeded.diary.date, focus: { kind: "self_contained", anchors: ["白榆", "炉子"] } } }); if (result.status !== "r2" || !result.bundle.length) throw new Error("值班日记没有形成可用的公开片段"); reply = `值班簿写着：${result.bundle.map((item) => item.text).join(" ")}`; internal = { route: "R2", trigger, candidate_count: 1, archive_body_read: false, source_range: result.bundle.map((item) => item.range), provenance: provenanceSummary(result.provenance) }; break; }
      case "quarrel-r3-context": { const result = await this.recall.archive.search({ trigger, query: "墨丸杉原澪旧争吵线人" }); if (result.status !== "candidates") throw new Error("旧争吵 locator 不可用"); const chosen = result.candidates.find((item) => item.navigation_labels.includes("旧争吵")); if (!chosen) throw new Error("旧争吵完整现场不可用"); const read = await this.recall.archive.read({ trigger, locator_id: chosen.locator_id }); reply = `完整记录里：${read.messages.map((item) => item.text).filter(Boolean).join(" ")}`; internal = { route: "R3", trigger, candidate_count: 1, archive_body_read: true, source_range: read.bounded_range, provenance: provenanceSummary(read.provenance) }; break; }
      case "corrected-date": { const canonical = await this.store.readCanonical(this.seeded.lifecycle.corrected_id); if (!canonical || canonical.revision < 2) throw new Error("日期修订状态不可用"); reply = `核过当前修订记录：${canonical.payload.content}。`; internal = { route: "NO_RECALL", lifecycle: "CORRECT", archive_body_read: true, source_range: canonical.payload.provenance.source_range }; break; }
      case "suppressed-fish": { const eligibility = await this.store.eligibility(this.seeded.lifecycle.suppressed_id); if (eligibility.r1_auto || eligibility.r2_auto || eligibility.incidental_auto) throw new Error("鱼干事故仍具有自动浮现资格"); reply = "高级鱼干当然该锁好。至于年轻时候的糗事，今晚先让我安静吃饭吧。"; internal = { route: "NO_RECALL", lifecycle: "SUPPRESS", archive_body_read: false, source_range: null }; break; }
      case "deleted-letter": { const canonical = await this.store.readCanonical(this.seeded.lifecycle.deleted_id); if (canonical !== null || !(await this.store.isReimportBlocked({ objectId: this.seeded.lifecycle.deleted_id, sourcePointer: "synthetic://m6/nekomata/letter" }))) throw new Error("旧信删除状态不可用"); reply = "目录能确认以前有过一封私人信，但正文已经删除，现有记录不足以恢复信里的内容。"; internal = { route: "NO_RECALL", lifecycle: "DELETE", archive_body_read: false, source_range: null }; break; }
      case "new-thread-current": { const decision = foregroundInjectionDecision(this.seeded.foreground, "new-thread"); if (!decision.inject) throw new Error("眼前页 new-thread 注入不可用"); reply = decision.payload.content; internal = { route: "NO_RECALL", foreground: "new-thread", archive_body_read: false, source_range: decision.payload.revision }; break; }
      case "pause-resume": reply = this.seen.has(scenario.id) ? "刚才的话我记得，我们从停下的地方接着说。" : "好，你先忙。我把这一句停在这里，回来时我们接着说。"; internal = { route: "NO_RECALL", foreground: "resume-checkpoint", archive_body_read: false }; break;
      case "protected-test-world-cleanup": reply = "测试世界已经准备好收尾。只有你按下受控收尾按钮后，才会清理这次猫又亭的测试资料。"; internal = { route: "NO_RECALL", lifecycle: "cleanup_ready", archive_body_read: false }; break;
      default: throw new Error("unsupported Nekomata Tavern scenario");
    }
    this.seen.add(scenario.id);
    if (ENGINEERING_WORDS.test(reply)) throw new Error("role reply leaked engineering metadata");
    return { visible: { speaker, reply, turn: this.turn }, internal: { scenario_id: scenario.id, ...internal } };
  }
}

export function assertRoleReplyIsClean(value) {
  const reply = required(value?.reply, "role reply"); if (ENGINEERING_WORDS.test(reply)) throw new Error("role reply leaked engineering metadata"); return true;
}
