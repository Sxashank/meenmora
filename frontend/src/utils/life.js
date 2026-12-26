// Reads everyday life out of plain notes: promises, dates, people, and what may have gone stale.
// Rules only, no model, so everything shown here was written by you.
import { sentences } from "./brain.js";
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], DAY = 864e5;
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
export const midnight = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const touched = m => m.updated_at || m.created_at;
export const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY);

/** The day a sentence points at, read from the day it was written. */
export function when(text, base) {
  const t = text.toLowerCase(), b = midnight(base), clock = t.match(/\b(?:at|by|from) (\d{1,2}(?:[:.]\d{2})? ?(?:am|pm)|\d{1,2}:\d{2})\b/)?.[1] || null, at = day => ({ day, time: clock }); let m;
  if ((m = t.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/))) return at(new Date(+m[1], m[2] - 1, +m[3]));
  if (/\bday after tomorrow\b/.test(t)) return at(plus(b, 2));
  if (/\btomorrow\b/.test(t)) return at(plus(b, 1));
  if (/\b(today|tonight|this evening)\b/.test(t)) return at(b);
  if ((m = t.match(/\b(?:in|within) (\d+|a|an|one|two|three|four|five|six) (day|week|month)s?\b/))) { const n = NUM[m[1]] || +m[1]; if (m[2] === "month") { const x = new Date(b); x.setMonth(x.getMonth() + n); return at(x); } return at(plus(b, n * (m[2] === "week" ? 7 : 1))); }
  const mon = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*", dm = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${mon}\\b(?:,? (20\\d\\d))?`)), md = !dm && t.match(new RegExp(`\\b${mon} (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (20\\d\\d))?`));
  if ((dm || md) && !(/^(?:may|march|mar)$/.test((dm || md)[0].match(/[a-z]{3,}/)[0]) && !/\bMa(?:y|r)/.test(text))) { const d = +(dm ? dm[1] : md[2]), k = MONTHS.indexOf(dm ? dm[2] : md[1]), y = +(dm || md)[3] || 0; if (d >= 1 && d <= 31) { const x = new Date(y || b.getFullYear(), k, d); if (!y && x < b) x.setFullYear(x.getFullYear() + 1); return at(x); } }
  if ((m = t.match(/\b(last |next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/)) && m[1] !== "last ") { let n = (DAYS.indexOf(m[2]) - b.getDay() + 7) % 7 || 7; if (m[1] === "next " && (b.getDay() + 6) % 7 + n < 7) n += 7; return at(plus(b, n)); }
  if (/\bnext week\b/.test(t)) return at(plus(b, 7));
  return null;
}
const NOT = new Set("I It Its This That These Those The A An We You They He She There Here Everyone Someone Nobody Anyone Who What When Where Why How If And But So Or Not No Yes My Our Your His Her Their Today Tomorrow Yesterday Most Some All Many Mum's Sunday Monday Tuesday Wednesday Thursday Friday Saturday January February March April May June July August September October November December Google Gmail Slack Github Vercel Claude Python React Java Docker Postgres English Hindi Telugu India".split(" "));
const N = "(\\p{Lu}\\p{Ll}+(?: \\p{Lu}\\p{Ll}+)?)", clean = n => { const p = n.split(" "); while (p.length && NOT.has(p[0])) p.shift(); while (p.length && NOT.has(p[p.length - 1])) p.pop(); return p.join(" "); };
const THEIRS = new RegExp(`(?:^|[^\\p{L}])${N} (?:will|promised(?: me)? to|agreed to|is going to|needs to|has to|owes me|is sending|is bringing)(?!\\p{L})`, "u");
const MINE = /\b(?:I(?:['’]ll| will| need to| have to| must| promised| owe|['’]ve got to|['’]m going to)|remind me to|remember to|don['’]t forget to|to ?do:)(?![\p{L}])/iu;
const PAST = /\b(?:was|were|met|had|went|said|did|ago|yesterday|happened|finished)\b/i;

/** Promises you made, promises made to you, and dates to be somewhere. */
export function promises(notes) {
  const out = [];
  for (const m of notes) { if (m.source === "PDF") continue;
    for (const s of sentences(m.content)) {
      const mine = MINE.test(s), who = !mine && clean(s.match(THEIRS)?.[1] || ""), due = when(s, touched(m)); if (!mine && !who && (!due || PAST.test(s))) continue;
      out.push({ key: m.id + ":" + s.toLowerCase().slice(0, 60), id: m.id, kind: mine ? "me" : who ? "them" : "date", who: who || null, text: s, due: due?.day || null, time: due?.time || null }); } }
  return out.sort((a, b) => (a.due || Infinity) - (b.due || Infinity));
}
const either = l => l.split("|").map(w => `[${w[0].toUpperCase()}${w[0]}]${w.slice(1)}`).join("|"), MEET = new RegExp(`(?:^|[^\\p{L}])(?:${either("with|met|meet|call|called|ask|asked|told|tell|emailed|message|messaged|thank|owe|remind|paid|pay|lent|lend|send|sent|visit|give|gave")}|@)\\s?${N}`, "gu"), DOES = new RegExp(`(?:^|[^\\p{L}])${N}(?:['’]s (?:birthday|number|address|mother|father|wife|husband|sister|brother|favourite|favorite)| (?:will|said|says|wants|likes|loves|hates|owns|promised|owes|asked|told|called|lives|prefers|sent|thinks|agreed|studies|moved)(?!\\p{L}))`, "gu");
/** Everyone your notes mention, with what you know and what is open between you. */
export function people(notes, hidden = []) {
  const names = new Set(); for (const m of notes) { if (m.source === "PDF") continue; for (const re of [MEET, DOES]) for (const x of m.content.matchAll(re)) { const n = clean(x[1]); if (n && !hidden.includes(n)) names.add(n); } }
  for (const n of [...names]) if (n.includes(" ") && names.has(n.split(" ")[0])) names.delete(n.split(" ")[0]);
  const open = promises(notes);
  return [...names].map(name => { const first = name.split(" ")[0], re = new RegExp(`(?:^|[^\\p{L}])${first}(?!\\p{L})`, "u"), about = notes.filter(m => m.source !== "PDF" && re.test(m.title + " " + m.content)); const facts = about.flatMap(m => sentences(m.content).filter(s => re.test(s)).map(s => ({ id: m.id, s, at: touched(m) }))); return { name, notes: about, facts, open: open.filter(p => p.who === name || p.who === first || (p.kind !== "them" && re.test(p.text))), last: about.map(touched).sort().pop() }; }).filter(p => p.notes.length).sort((a, b) => b.open.length - a.open.length || b.last.localeCompare(a.last));
}
/** What your notes said on a past day: later notes disappear and replaced facts come back. */
export function asOf(notes, t) {
  const at = new Date(t).toISOString(); return notes.flatMap(m => { if (m.created_at > at) return []; if (touched(m) <= at) return [m]; const v = (m.history || []).find(h => h.from <= at && at < h.to); return v ? [{ ...m, ...v, updated_at: v.from, history: [], was: true }] : [m]; });
}
const SHIFTS = /\b(password|costs?|price|rent|fee|lives? in|works? (?:at|for)|address|number|plan(?:ned|s)?|launch(?:es)?|timings?|opens?|closes?|membership|address|studies|salary|due)\b/i;
/** Old notes about the kind of thing that changes. */
export const stale = (notes, now, checked = {}) => notes.filter(m => m.source !== "PDF" && SHIFTS.test(m.title + " " + m.content) && now - new Date(checked[m.id] || touched(m)) > 30 * DAY).sort((a, b) => touched(a).localeCompare(touched(b)));
export const PRIVATE = /\b(pass(?:word|code|port)|pin|otp|cvv|card number|account number|aadhaar|pan card|locker|secret|salary|diagnos\w+|medicine)\b/i;
export const isPrivate = m => PRIVATE.test(m.title + " " + m.content);
const STEPS = [1, 3, 7, 16, 35, 90];
/** Cards to remember for yourself. Each right answer waits longer before the next. */
export const toRecall = (notes, now, seen = {}) => notes.filter(m => m.source !== "PDF" && !isPrivate(m) && m.content.length <= 320 && !promises([m]).length && now >= (seen[m.id]?.next ?? +plus(midnight(m.created_at), 1))).sort((a, b) => (seen[a.id]?.next || 0) - (seen[b.id]?.next || 0) || a.created_at.localeCompare(b.created_at));
export const recalled = (card, right, now) => { const step = right ? Math.min((card?.step ?? -1) + 1, STEPS.length - 1) : 0; return { step, next: +plus(midnight(now), right ? STEPS[step] : 1) }; };
const nice = d => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
/** Plain text to paste into any AI. Only the notes you ticked. */
export const packet = (notes, topic) => [`Background from my own notes${topic ? " about " + topic : ""}. Dates show when I wrote each one. If two disagree, trust the newer one, and ask me if something is missing.`, "", ...notes.map(m => `- ${nice(touched(m))}, ${m.title}: ${m.content.replace(/\s+/g, " ")}${m.history?.length ? ` (until ${nice(m.history.at(-1).to)} this said: ${m.history.at(-1).content.replace(/\s+/g, " ")})` : ""}`)].join("\n");
export const nearDay = (d, now) => { const n = daysBetween(now, d); return n < -1 ? `${-n} days late` : n === -1 ? "Yesterday" : n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 7 ? d.toLocaleDateString(undefined, { weekday: "long" }) : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };
