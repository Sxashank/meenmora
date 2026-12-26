import { asOf } from "./life.js";
// The in-browser version of the backend: same steps, same answers' shapes, no server.
// `embed(texts)` returns unit vectors and `store` keeps notes, so both can be swapped in tests.
export const SAME_FACT = 0.78; // see find_conflict in backend/main.py for how this was measured
const RELATED = 0.33, FOUND = 0.24;
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const STOP = new Set("a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its just me my no not of on or our she should so than that the their them then there these they this to us was we were what when where which who why will with would you your".split(" "));
export const words = s => (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || []).filter(w => w.length > 1 && !STOP.has(w));
export const sentences = s => s.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"'(])/u).map(x => x.trim()).filter(Boolean);
const DULL = new Set("today tomorrow tonight monday tuesday wednesday thursday friday saturday sunday call send meet need want going went said told have will about next last week month near with".split(" "));
const stem = w => w.replace(/(ing|ed|es|s)$/, "");
const overlap = (q, text) => { const t = new Set(words(text).map(stem)); return q.length ? q.filter(w => t.has(stem(w))).length / q.length : 0; };

/** Marks which words changed between two notes, for the "which is right?" view. */
export function changes(before, after) {
  const a = before.split(/\s+/), b = after.split(/\s+/), key = w => w.toLowerCase().replace(/[.,;:!?]+$/, ""), L = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = key(a[i]) === key(b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const A = [], B = []; let i = 0, j = 0;
  while (i < a.length || j < b.length) { if (i < a.length && j < b.length && key(a[i]) === key(b[j])) { A.push([a[i++], false]); B.push([b[j++], false]); } else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) A.push([a[i++], true]); else B.push([b[j++], true]); }
  return [A, B];
}
/** Cuts long text at paragraph or sentence ends, about 900 characters a piece. */
export function chunks(text, size = 900) {
  const out = []; let cur = "";
  for (const p of text.split(/\n{2,}/).flatMap(p => p.length > size ? sentences(p) : [p.replace(/\s+/g, " ").trim()]).filter(Boolean)) { if (cur && cur.length + p.length > size) { out.push(cur); cur = p; } else cur = cur ? cur + " " + p : p; }
  if (cur) out.push(cur); return out;
}
const day = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };

/** How well a note fits a question: mostly meaning, partly shared words. */
export const score = (v, question, m, [meaning, word] = [0.8, 0.3]) => dot(v, m.vector) * meaning + overlap(words(question), m.title + " " + m.content + " " + m.tags.join(" ")) * word;
export function createBrain({ embed, store, now = () => new Date(), id = () => crypto.randomUUID() }) {
  const drafts = new Map();
  const vector = async (title, content) => (await embed([`${title}: ${content}`]))[0];
  const ranked = (v, all, skip) => all.filter(m => m.id !== skip).map(m => ({ m, s: dot(v, m.vector) })).sort((a, b) => b.s - a.s);
  const view = ({ vector: _, ...m }) => m.history ? { ...m, history: m.history.map(({ vector: __, ...h }) => h) } : m;
  const last = m => m.updated_at || m.created_at;
  function suggest(data, v, all) {
    const near = ranked(v, all).filter(x => x.s > 0.5).slice(0, 3).flatMap(x => x.m.tags); if (near.length) return [...new Set(near)].slice(0, 2);
    const c = {}; words(data.title).filter(w => w.length > 3 && !/[\d'’]/.test(w) && !DULL.has(w)).forEach(w => { c[w] = 1; }); return Object.keys(c).slice(0, 2);
  }
  async function add(data, v) {
    const all = await store.all(), given = data.tags || [], tags = given.length ? given : suggest(data, v, all);
    const m = { id: id(), title: data.title, content: data.content, source: data.source || "Note", url: data.url || null, tags: tags.length ? tags : ["general"], created_at: now().toISOString(), pinned: 0, vector: v };
    await store.put(m); return { status: "success", id: m.id, tags: m.tags, ai_suggested: !given.length };
  }
  return {
    async capture(raw) {
      const data = { ...raw, title: raw.title.trim(), content: raw.content.trim() }; if (!data.title || !data.content) throw new Error("Write something first");
      const v = await vector(data.title, data.content), best = ranked(v, await store.all())[0];
      if (best?.s >= SAME_FACT) { const draft_id = id(), { m } = best; drafts.set(draft_id, { data, v }); return { status: "conflict", draft_id, conflict: { existing_id: m.id, existing_title: m.title, existing_content: m.content, existing_date: last(m), similarity: Math.round(best.s * 1000) / 1000, new_content: data.content } }; }
      return add(data, v);
    },
    async addAll(list) { const v = []; for (let i = 0; i < list.length; i += 8) v.push(...await embed(list.slice(i, i + 8).map(d => `${d.title}: ${d.content}`))); const ids = []; for (let i = 0; i < list.length; i++) ids.push((await add(list[i], v[i])).id); return ids; },
    async confirmUpdate(draft_id, existing_id) {
      const d = drafts.get(draft_id), old = await store.get(existing_id); if (!d || !old) throw new Error("That note is no longer there"); drafts.delete(draft_id);
      const at = now().toISOString();
      // The old fact is kept with its dates, so the past can still be asked about
      await store.put({ ...old, title: d.data.title, content: d.data.content, vector: d.v, updated_at: at, history: [...(old.history || []), { title: old.title, content: old.content, vector: old.vector, from: last(old), to: at }] }); return { id: existing_id, status: "updated" };
    },
    async confirmNew(draft_id) { const d = drafts.get(draft_id); if (!d) throw new Error("That note is no longer there"); drafts.delete(draft_id); return { ...await add(d.data, d.v), status: "saved" }; },
    async discardDraft(draft_id) { drafts.delete(draft_id); },
    async edit(mid, { title, content }) { const m = await store.get(mid); if (!m) throw new Error("That note is no longer there"); await store.put({ ...m, title, content, vector: await vector(title, content) }); return { status: "success" }; },
    async pin(mid) { const m = await store.get(mid); if (!m) throw new Error("That note is no longer there"); m.pinned = m.pinned ? 0 : 1; await store.put(m); return { status: "success", pinned: !!m.pinned }; },
    async remove(mid) { await store.remove(mid); return { status: "success" }; },
    async list() {
      const all = await store.all();
      return all.map(m => ({ ...view(m), related_memories: ranked(m.vector, all, m.id).filter(x => x.s >= RELATED).slice(0, 3).map(x => ({ id: x.m.id, title: x.m.title, source: x.m.source })) })).sort((a, b) => b.pinned - a.pinned || last(b).localeCompare(last(a)));
    },
    async search(query, at) {
      const every = await store.all(), all = at ? asOf(every, at) : every, none = { mode: "local", answer: all.length ? "None of your notes seem to answer that." : "You have no notes yet.", results: [], sources: [], also_found: [], confidence: "low" }; if (!all.length || !query.trim()) return none;
      const v = (await embed([query]))[0], q = words(query), hits = all.map(m => ({ m, s: score(v, query, m) })).sort((a, b) => b.s - a.s), top = hits.filter(h => h.s >= Math.max(FOUND, hits[0].s * 0.72)).slice(0, 4); if (!top.length) return none;
      const lines = top.slice(0, 3).flatMap((h, r) => sentences(h.m.content).slice(0, 12).map(s => ({ h, s, r }))), lv = await embed(lines.map(l => `${l.h.m.title}: ${l.s}`));
      lines.forEach((l, i) => { l.score = dot(v, lv[i]) * 0.7 + overlap(q, l.s) * 0.25 - l.r * 0.03; }); lines.sort((a, b) => b.score - a.score);
      const pick = lines.filter((l, i) => i < 2 && l.score > lines[0].score * 0.86), old = !at && pick[0].h.m.history?.at(-1), res = top.map(h => ({ id: h.m.id, title: h.m.title, content: h.m.content, source: h.m.source, score: Math.round(h.s * 1000) / 1000 }));
      return { was: old ? { content: old.content, until: old.to } : null, mode: "local", answer: pick.map(l => l.s).join(" "), results: res, sources: [...new Map(pick.map(l => [l.h.m.id, { id: l.h.m.id, quote: l.s }])).values()], also_found: [], confidence: top[0].s > 0.55 ? "high" : top[0].s > 0.38 ? "medium" : "low" };
    },
    /** Notes that belong to a topic, for handing to another assistant. */
    async gather(topic) { const all = await store.all(); if (!topic.trim()) return all.sort((a, b) => last(b).localeCompare(last(a))).slice(0, 10).map(view); const v = (await embed([topic]))[0], q = words(topic); return all.map(m => ({ m, s: dot(v, m.vector) + overlap(q, m.title + " " + m.content + " " + m.tags.join(" ")) * 0.3 })).filter(x => x.s > 0.22).sort((a, b) => b.s - a.s).slice(0, 12).map(x => view(x.m)); },
    /** Puts back an export, or adds dated notes. Notes already here are left alone. */
    async restore(list) {
      const have = new Set((await store.all()).map(m => m.id)), text = x => `${x.title}: ${x.content}`, ok = list.filter(m => m && typeof m.title === "string" && typeof m.content === "string" && m.title.trim() && m.content.trim() && !have.has(m.id));
      for (let i = 0; i < ok.length; i += 8) { const part = ok.slice(i, i + 8), v = await embed(part.map(text)); for (let j = 0; j < part.length; j++) { const m = part[j], history = (Array.isArray(m.history) ? m.history : []).filter(h => h?.content && h.from && h.to), hv = history.length ? await embed(history.map(text)) : [], date = !isNaN(Date.parse(m.created_at)) ? new Date(m.created_at).toISOString() : now().toISOString();
        await store.put({ id: typeof m.id === "string" ? m.id : id(), title: m.title, content: m.content, source: m.source || "Note", url: /^https?:\/\//i.test(m.url || "") ? m.url : null, tags: Array.isArray(m.tags) && m.tags.length ? m.tags.map(String) : ["general"], created_at: date, ...(m.updated_at ? { updated_at: m.updated_at } : {}), pinned: m.pinned ? 1 : 0, vector: v[j], history: history.map((h, k) => ({ title: h.title || m.title, content: h.content, from: h.from, to: h.to, vector: hv[k] })) }); } }
      return { restored: ok.length };
    },
    /** Applies a merge from another device: full notes replace what is here. */
    async apply({ put, remove }) {
      for (const m of put) { const [v, ...hv] = await embed([m, ...(m.history || [])].map(x => `${x.title}: ${x.content}`)); await store.put({ ...m, related_memories: undefined, vector: v, ...(m.history ? { history: m.history.map((h, i) => ({ ...h, vector: hv[i] })) } : {}) }); }
      for (const i of remove) await store.remove(i); return { changed: put.length, removed: remove.length };
    },
    async stats() {
      const all = await store.all(), t = now(), days = new Set(all.map(m => day(m.created_at))), tags = {}, sources = {}; let streak = 0; const d = new Date(t); if (!days.has(day(d))) d.setDate(d.getDate() - 1); while (days.has(day(d))) { streak++; d.setDate(d.getDate() - 1); }
      all.forEach(m => { sources[m.source] = (sources[m.source] || 0) + 1; m.tags.forEach(x => { tags[x] = (tags[x] || 0) + 1; }); });
      return { total_captures: all.length, captures_this_week: all.filter(m => t - new Date(m.created_at) < 6048e5).length, sources, unique_tags_count: Object.keys(tags).length, streak, all_tags: Object.keys(tags).sort((a, b) => tags[b] - tags[a]) };
    },
  };
}
export const toMarkdown = list => ["# Meenmora notes", "", ...list.flatMap(m => [`## ${m.title}`, `${m.source}, ${m.created_at.slice(0, 10)}, ${m.tags.map(t => "#" + t).join(" ")}`, "", m.content, ""])].join("\n");
/** A PDF is saved in parts. On the board they show as one stack; `home` maps every note to what stands for it. */
export function stacks(notes) {
  const docs = new Map(), home = {}, out = [];
  for (const m of notes) { const name = m.source === "PDF" && m.title.match(/^(.*), part \d+$/)?.[1]; if (!name) { home[m.id] = m.id; out.push({ ...m }); continue; } let d = docs.get(name); if (!d) { d = { ...m, id: "pdf:" + name, doc: name, title: name, parts: 0, related_memories: [] }; docs.set(name, d); out.push(d); } d.parts++; d.pinned ||= m.pinned; d.content = `${d.parts} parts`; d.related_memories.push(...(m.related_memories || [])); home[m.id] = d.id; }
  for (const d of out) d.related_memories = [...new Set((d.related_memories || []).map(r => home[r.id]).filter(i => i && i !== d.id))].slice(0, 5).map(id => ({ id }));
  return { board: out, home };
}
