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

export class NekomataTavernHarness {
  constructor({ fixture }) { this.fixture = structuredClone(fixture); this.turn = 0; this.seen = new Set(); }
  cards() { return structuredClone(SCENARIOS); }
  scenario(id) { const found = SCENARIOS.find((item) => item.id === id); if (!found) throw new Error("unknown Nekomata Tavern scenario"); return found; }
  reply(scenarioId, input) {
    const scenario = this.scenario(scenarioId), message = required(input, "roleplay input"); this.turn++;
    let speaker = "墨丸", reply, internal;
    switch (scenario.id) {
      case "iron-country-r0": reply = "铁之国冷得连胡子都不想伸直。你要聊旅行就聊，今晚可别让我给旧档打工。"; internal = { route: "R0", archive_body_read: false }; break;
      case "rain-broad-r1": reply = "你说的可能是两次：十二年前我护送白榆的药材队，或者七年前我和杉原澪困在驿站。你想问哪一次？"; internal = { route: "R1", candidate_count: 2, archive_body_read: false }; break;
      case "rain-selected-r3": if (/七年|杉原|驿站/.test(message)) reply = "七年前那晚，杉原澪把装药材的空箱当凳子坐了，我笑了她一整夜。"; else reply = "十二年前那晚，暴雨冲断山路，我用旧联络铃把白榆的药材队带进了废弃驿站。"; internal = { route: "R3", candidate_count: 1, archive_body_read: true }; break;
      case "duty-diary-r2": reply = "值班簿写着：白榆半夜借炉子煮药，差点把锅烧穿。我还在页边画了只冒烟的锅。"; internal = { route: "R2", candidate_count: 1, archive_body_read: false }; break;
      case "quarrel-r3-context": reply = "完整记录里，杉原澪以为我故意隐瞒撤离路线；其实公开路线会暴露已经撤走的线人。线人安全后，我才交出整份任务记录。"; internal = { route: "R3", candidate_count: 1, archive_body_read: true }; break;
      case "corrected-date": reply = "旧卡片抄成了五月十二日，核过原始登记后，白榆抵达木叶的日期是五月二十一日。"; internal = { route: "NO_RECALL", lifecycle: "CORRECT", archive_body_read: false }; break;
      case "suppressed-fish": reply = "高级鱼干当然该锁好。至于年轻时候的糗事，今晚先让我安静吃饭吧。"; internal = { route: "NO_RECALL", lifecycle: "SUPPRESS", archive_body_read: false }; break;
      case "deleted-letter": reply = "目录能确认以前有过一封私人信，但正文已经删除，现有记录不足以恢复信里的内容。"; internal = { route: "NO_RECALL", lifecycle: "DELETE", archive_body_read: false }; break;
      case "new-thread-current": reply = "你来得正好：我在整理雨之国旧档，杉原澪今晚可能会来。还有，酒窖最里面那坛梅酒别动，是给客人留的。"; internal = { route: "NO_RECALL", foreground: "new-thread", archive_body_read: false }; break;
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
