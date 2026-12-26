// Turns part of LongMemEval-S into vectors once, so scoring ideas can be compared in seconds.
// node bench/embed.mjs longmemeval_s_cleaned.json out-folder first count
import { pipeline } from "@huggingface/transformers"; import fs from "node:fs";
const [file, out, first, count] = [process.argv[2], process.argv[3], +process.argv[4], +process.argv[5]], all = JSON.parse(fs.readFileSync(file)); fs.mkdirSync(out, { recursive: true });
// Spread evenly over the six question types; questions with no answer in the history are a different test
const types = {}; for (const q of all) if (!q.question_id.endsWith("_abs")) (types[q.question_type] ??= []).push(q); const order = []; for (let i = 0; order.length < 470; i++) for (const t of Object.values(types)) if (t[i]) order.push(t[i]);
const f = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8", session_options: { intraOpNumThreads: 3 } }), embed = async l => { const o = [], idx = l.map((_, i) => i).sort((a, b) => l[a].length - l[b].length); for (let i = 0; i < idx.length; i += 32) { const k = idx.slice(i, i + 32), t = await f(k.map(j => l[j]), { pooling: "mean", normalize: true }); k.forEach((j, n) => { o[j] = Float32Array.from(t.data.slice(n * 384, n * 384 + 384)); }); } return o; };
for (const q of order.slice(first, first + count)) {
  const to = `${out}/${q.question_id}.json`; if (fs.existsSync(to)) continue;
  const notes = q.haystack_sessions.flatMap((s, i) => s.filter(t => t.role === "user" || q.question_type === "single-session-assistant").map(t => ({ session: q.haystack_session_ids[i], date: q.haystack_dates[i], text: t.content.replace(/\s+/g, " ").slice(0, 900) }))), v = await embed([q.question, ...notes.map(n => n.text)]);
  fs.writeFileSync(to.replace(".json", ".bin"), Buffer.concat(v.map(x => Buffer.from(x.buffer)))); fs.writeFileSync(to, JSON.stringify({ type: q.question_type, question: q.question, date: q.question_date, gold: q.answer_session_ids, notes }));
}
console.log("done", first, count);
