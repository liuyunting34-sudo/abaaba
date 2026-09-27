import path from "node:path";
import { cleanChatExport } from "../src/memory/chat-export-cleaner.mjs";

function argument(name) {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length) ?? null;
}

const input = argument("input"), output = argument("output");
if (!input || !output) throw new Error("usage: node scripts/clean-chat-export-v2.mjs --input=<absolute Chat export directory> --output=<new absolute output directory>");
const manifest = await cleanChatExport({ inputRoot: path.resolve(input), outputRoot: path.resolve(output) });
process.stdout.write(`${JSON.stringify({ output: path.resolve(output), totals: manifest.totals, conversations: manifest.conversations.map(({ title, exported_visible_record_count, exported_text_char_count, attachment_reference_count, attachment_kind_counts, output_file, output_sha256 }) => ({ title, exported_visible_record_count, exported_text_char_count, attachment_reference_count, attachment_kind_counts, output_file, output_sha256 })) }, null, 2)}\n`);
