// Notes live in this browser's IndexedDB. The model runs in a worker, so typing never stutters.
import { chunks, createBrain, toMarkdown } from "./brain";
let worker, next = 0, opening; const waiting = new Map(), watchers = new Set();
export const onModel = f => { watchers.add(f); return () => watchers.delete(f); };
function embed(texts) {
  if (!worker) {
    worker = new Worker(new URL("./embed.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: d }) => { if (d.total) return watchers.forEach(f => f(d)); const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w.reject(new Error(/fetch|network/i.test(d.error) ? "The reading model could not be downloaded. Check your connection and try again." : "The reading model could not start in this browser.")); else { watchers.forEach(f => f(null)); w.resolve(d.vectors); } };
    worker.onerror = e => { e.preventDefault(); waiting.forEach(w => w.reject(new Error("The reading model could not start in this browser."))); waiting.clear(); worker = null; };
  }
  return new Promise((resolve, reject) => { const id = ++next; waiting.set(id, { resolve, reject }); worker.postMessage({ id, texts }); });
}
const db = () => opening ||= new Promise((ok, no) => { const r = indexedDB.open("meenmora", 1); r.onupgradeneeded = () => r.result.createObjectStore("notes", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => { opening = null; no(new Error("This browser is blocking storage, so notes can't be saved. Private windows often do this.")); }; });
const run = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction("notes", mode), r = f(t.objectStore("notes")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(new Error("The note could not be saved. This browser may be out of space.")); }); };
const store = { all: () => run("readonly", s => s.getAll()), get: id => run("readonly", s => s.get(id)), put: m => run("readwrite", s => s.put(m)), remove: id => run("readwrite", s => s.delete(id)) };
const brain = createBrain({ embed, store });

export const getMemories = () => brain.list(), captureMemory = d => brain.capture(d), editMemory = (id, d) => brain.edit(id, d), deleteMemory = id => brain.remove(id), pinMemory = id => brain.pin(id), searchMemories = (q, _history, _key, at) => brain.search(q, at), gather = t => brain.gather(t), restore = l => brain.restore(l), apply = p => brain.apply(p), getStats = () => brain.stats(), confirmUpdate = (d, e) => brain.confirmUpdate(d, e), confirmNew = d => brain.confirmNew(d), discardDraft = d => brain.discardDraft(d);
export async function uploadPdf(file) {
  const pdf = await import("pdfjs-dist"); pdf.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  let doc; try { doc = await pdf.getDocument({ data: await file.arrayBuffer() }).promise; } catch { throw new Error("That PDF could not be opened."); }
  let text = ""; for (let i = 1; i <= Math.min(doc.numPages, 60); i++) { let y = null; for (const it of (await (await doc.getPage(i)).getTextContent()).items) { const ny = it.transform?.[5]; if (y !== null && Math.abs(ny - y) > 18) text += "\n\n"; else if (y !== null && ny !== y) text += " "; text += it.str; y = ny; } text += "\n\n"; }
  const parts = chunks(text).slice(0, 80), name = file.name.replace(/\.pdf$/i, ""); if (!parts.length) throw new Error("No text was found in that PDF. It may be a scan.");
  await brain.addAll(parts.map((content, i) => ({ title: parts.length > 1 ? `${name}, part ${i + 1}` : name, content, source: "PDF", tags: ["pdf"] }))); return { chunks_saved: parts.length };
}
export async function exportBrain(format, life) {
  const list = await brain.list(), text = format === "md" ? toMarkdown(list) : JSON.stringify({ app: "meenmora", life, notes: list.map(({ related_memories: _, ...m }) => m) }, null, 2), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = `meenmora-${new Date().toISOString().slice(0, 10)}.${format}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
}
