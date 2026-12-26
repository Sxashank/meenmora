import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, ArrowUp, LayoutGrid, Waypoints, Menu, X, Maximize } from "lucide-react";
import api, { LOCAL } from "./utils/api";
import Board from "./components/Board";
import Capture, { SOURCES } from "./components/Capture";
import Conflict from "./components/Conflict";
import Note from "./components/Note";
import Sheet from "./components/Sheet";
import { stacks } from "./utils/brain";
import "./index.css";

const SAMPLES = [
  { title: "App launch date", content: "The mobile app launches in August.", source: "Slack", tags: ["launch"] },
  { title: "Launch checklist", content: "Before the mobile app launch we still need store screenshots and a privacy page. Meera owns the screenshots.", source: "Note", tags: ["launch"] },
  { title: "Beta feedback", content: "Beta testers of the mobile app want dark mode and faster search. Most said sign-up was easy.", source: "Email", tags: ["launch", "feedback"] },
  { title: "Office wifi", content: "The office wifi password is sunflower-42.", source: "Note", tags: ["office"] },
  { title: "Vector search notes", content: "Cosine similarity compares the direction of two embeddings and ignores their length. Good for matching notes by meaning.", source: "Docs", tags: ["learning"] },
  { title: "How embeddings work", content: "An embedding turns a sentence into a list of numbers, so sentences that mean similar things end up close together.", source: "Browser", tags: ["learning"] },
  { title: "Dentist", content: "Dentist appointment on Tuesday at 4 pm.", source: "Calendar", tags: ["health"] },
];
const TWIST = { title: "App launch date", content: "The mobile app launches in October.", source: "Slack" };
const ASK = ["When does the mobile app launch?", "What did the testers want?", "How does matching by meaning work?"];

export default function App() {
  const [notes, setNotes] = useState(null), [stats, setStats] = useState(null), [view, setView] = useState("board"), [sheet, setSheet] = useState(null), [busy, setBusy] = useState(""), [toast, setToast] = useState(""), [offline, setOffline] = useState("");
  const [q, setQ] = useState(""), [answer, setAnswer] = useState(null), [thinking, setThinking] = useState(false), [hits, setHits] = useState(null), [tag, setTag] = useState(null), [src, setSrc] = useState(null), [model, setModel] = useState(null), [key, setKey] = useState(""), [brief, setBrief] = useState(null), [demo, setDemo] = useState(false), [doc, setDoc] = useState(null);
  const board = useRef(null), ask = useRef(null), token = useRef(null), lastJson = useRef(""), asked = useRef(0);
  const say = t => { setToast(t); clearTimeout(say.t); say.t = setTimeout(() => setToast(""), 3200); };
  const load = useCallback(async () => {
    try { const [m, s] = await Promise.all([api.getMemories(), api.getStats()]), j = JSON.stringify(m); if (j !== lastJson.current) { lastJson.current = j; setNotes(m); } setStats(s); setOffline(""); }
    catch (e) { setNotes(n => n || []); setOffline(LOCAL ? e.message : "The Meenmora server isn't running. Start it with: uvicorn main:app --port 8000"); }
  }, []);
  useEffect(() => { load(); if (LOCAL) return api.onModel(setModel); api.getMorningBriefing().then(b => setBrief(b.memory_count ? b.summary : null)).catch(() => {}); const t = setInterval(() => document.hidden || load(), 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => { const p = new URLSearchParams(location.search), content = p.get("text") || p.get("share_text") || p.get("url"); if (content) { setSheet({ type: "add", start: { title: p.get("title") || "", content, url: p.get("url") || "", source: p.get("url") ? "Browser" : "Note" } }); history.replaceState({}, "", location.pathname); } }, []);
  useEffect(() => { const f = e => { if ((e.ctrlKey || e.metaKey) && e.key === "k") { e.preventDefault(); ask.current?.focus(); } else if (e.key === "Escape" && !sheet) clear(); else if (e.key === "n" && !sheet && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); setSheet({ type: "add" }); } }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [sheet]);
  const clear = () => { asked.current++; setThinking(false); setAnswer(null); setHits(h => h ? [] : null); };
  const work = async (label, f) => { setBusy(label); try { return await f(); } catch (e) { say(e.message || "That didn't work. Please try again."); } finally { setBusy(""); } };

  const save = d => work("Saving", async () => { const r = await api.captureMemory(d, token.current); if (r.status === "conflict") { setSheet({ type: "conflict", data: r }); return; } setSheet(null); await load(); say(r.duplicate ? "You already saved that page this week." : r.skipped ? "Pages from that site aren't saved." : `Saved${r.ai_suggested && r.tags?.length ? " and tagged " + r.tags.map(t => "#" + t).join(" ") : ""}`); return r; });
  const pick = c => work("Saving", async () => { const { draft_id, conflict } = sheet.data; if (c === "new") await api.confirmUpdate(draft_id, conflict.existing_id); else if (c === "both") await api.confirmNew(draft_id); else await api.discardDraft(draft_id); setSheet(null); await load(); say(c === "new" ? "Updated" : c === "both" ? "Kept both" : "Kept the old one"); if (demo) { setDemo(false); send(ASK[0]); } });
  const pdf = f => work("Reading the PDF", async () => { const r = await api.uploadPdf(f, token.current); setSheet(null); await load(); say(`Saved ${r.chunks_saved} ${r.chunks_saved === 1 ? "note" : "notes"} from the PDF`); });
  const read = (kind, x) => work("Reading", async () => (await (kind === "audio" ? api.transcribeAudio(x, token.current) : api.ocrImage(x, token.current))).text);
  const samples = () => work("Pinning the samples", async () => { for (const s of SAMPLES) { const r = await api.captureMemory(s, token.current); if (r.draft_id) await api.discardDraft(r.draft_id); } await load(); setDemo(true); });
  async function send(text) { text = text.trim(); if (!text) return; const n = ++asked.current; setQ(""); setThinking(true); setAnswer({ q: text }); setView("board"); setTag(null); setSrc(null); setDoc(null); try { const r = await api.searchMemories(text, [], token.current); if (n !== asked.current) return; setAnswer({ q: text, ...r }); const ids = [...new Set([...(r.sources || []), ...(r.results || [])].map(s => s.id))]; setHits(ids.length ? ids : []); } catch (e) { if (n === asked.current) setAnswer({ q: text, answer: e.message, sources: [] }); } finally { if (n === asked.current) setThinking(false); } }
  const { board: pinned, home } = useMemo(() => stacks(notes || []), [notes]), lit = useMemo(() => hits && [...new Set(hits.map(i => home[i]).filter(Boolean))], [hits, home]);
  const go = id => { setSheet({ type: "note", id }); board.current?.focus(home[id]); };
  const open = id => { const d = pinned.find(m => m.id === id)?.doc; if (d) { setDoc(d); setTag(null); setSrc(null); setView("list"); } else setSheet({ type: "note", id }); };
  const only = t => { setTag(t); setDoc(null); setView("list"); setSheet(null); };

  const shown = (notes || []).filter(m => (!tag || m.tags.includes(tag)) && (!src || m.source === src) && (!doc || (m.source === "PDF" && m.title.startsWith(doc + ", part")))), note = sheet?.type === "note" && notes?.find(m => m.id === sheet.id), title = id => notes?.find(m => m.id === id)?.title, empty = notes && !notes.length;
  return (
    <>
      <header><button className="logo" onClick={() => { clear(); setView("board"); board.current?.fit(); }}>Meenmora</button>
        {!empty && <div className="switch" role="group" aria-label="View"><button aria-pressed={view === "board"} onClick={() => setView("board")}><Waypoints size={18} aria-hidden="true" />Board</button><button aria-pressed={view === "list"} onClick={() => setView("list")}><LayoutGrid size={18} aria-hidden="true" />List</button></div>}
        <button className="icon" onClick={() => setSheet({ type: "menu" })} aria-label="Your notes and settings"><Menu size={24} /></button></header>
      <main>
        {offline && <p className="offline" role="alert">{offline}</p>}
        {empty ? <section className="empty"><div className="pile" aria-hidden="true"><i /><i /><i /></div><h1>Write it down once. Ask for it any time.</h1><p>{LOCAL ? "Notes and PDFs stay in this browser. Nothing is uploaded." : "Notes, PDFs and web pages, kept on your own computer."}</p><div className="row"><button className="primary" onClick={() => setSheet({ type: "add" })} disabled={!!busy}>Add my first note</button><button className="plain" onClick={samples} disabled={!!busy}>{busy || "Try it with samples"}</button></div></section>
          : view === "board" ? <><Board ref={board} notes={pinned} hits={lit} onOpen={open} /><button className="icon fit" onClick={() => board.current.fit()} aria-label="Show every note"><Maximize size={20} /></button></>
            : <section className="list"><div className="chips" role="group" aria-label="Filter">{doc && <button aria-pressed="true" onClick={() => setDoc(null)}>{doc} <X size={15} aria-label="Remove filter" /></button>}{tag && <button aria-pressed="true" onClick={() => setTag(null)}>#{tag} <X size={15} aria-label="Remove filter" /></button>}{[...SOURCES, "PDF"].filter(s => stats?.sources?.[s] || notes.some(m => m.source === s)).map(s => <button key={s} data-src={s} aria-pressed={src === s} onClick={() => setSrc(src === s ? null : s)}>{s}</button>)}</div>
              <div className="grid">{shown.map(m => <button key={m.id} className={"note" + (m.pinned ? " pinned" : "")} data-src={m.source} onClick={() => setSheet({ type: "note", id: m.id })}><b>{m.title}</b><span>{m.content}</span><small>{m.tags.map(t => "#" + t).join(" ")}</small></button>)}</div>{!shown.length && <p>No notes match that.</p>}</section>}
      </main>
      {!empty && notes && <div className="dock">
        {demo && !answer && !thinking && <div className="chips try"><button onClick={() => send(ASK[0])}>{ASK[0]}</button><button onClick={() => send(ASK[1])}>{ASK[1]}</button><button className="twist" onClick={() => setSheet({ type: "add", start: TWIST })}>Add a note that disagrees</button></div>}
        {answer && <section className="answer" aria-live="polite"><button className="icon x" onClick={clear} aria-label="Close the answer"><X size={20} /></button><p className="q">{answer.q}</p>{thinking ? <p className="dots" role="status">Looking through your notes<i /><i /><i /></p> : <><p className="a">{answer.answer}</p>{(answer.sources?.length ? answer.sources : answer.results || []).length > 0 && <div className="chips">{(answer.sources?.length ? answer.sources : answer.results).map(s => title(s.id) && <button key={s.id} data-src={notes.find(m => m.id === s.id).source} onClick={() => go(s.id)}>{title(s.id)}</button>)}</div>}</>}</section>}
        <form onSubmit={e => { e.preventDefault(); send(q); }}><button type="button" className="plus" onClick={() => setSheet({ type: "add" })} aria-label="Add a note"><Plus size={26} /></button><input ref={ask} value={q} onChange={e => setQ(e.target.value)} placeholder="Ask your notes" aria-label="Ask your notes" enterKeyHint="search" /><button className="send" aria-label="Ask" disabled={!q.trim()}><ArrowUp size={24} /></button></form>
      </div>}
      {(toast || model) && <p className="toast" role="status">{model ? `Getting the reading model, first time only: ${Math.round(model.loaded / 1e6)} of ${Math.round(model.total / 1e6)} MB` : toast}</p>}

      {sheet?.type === "add" && <Capture start={sheet.start} busy={busy} onSave={save} onPdf={pdf} onRead={read} onClose={() => setSheet(null)} />}
      {sheet?.type === "conflict" && <Conflict data={sheet.data} busy={!!busy} onPick={pick} onClose={() => { api.discardDraft(sheet.data.draft_id).catch(() => {}); setSheet(null); }} />}
      {note && <Note key={note.id} note={note} onClose={() => setSheet(null)} onGo={go} onTag={only} onEdit={(id, d) => work("Saving", async () => { await api.editMemory(id, d); await load(); say("Saved"); return true; })} onPin={id => work("", async () => { await api.pinMemory(id); await load(); })} onDelete={id => work("", async () => { await api.deleteMemory(id); setSheet(null); await load(); say("Deleted"); })} />}
      {sheet?.type === "menu" && <Sheet title="Your notes" onClose={() => setSheet(null)}><h2>Your notes</h2>{stats && <dl><div><dt>{stats.total_captures}</dt><dd>saved</dd></div><div><dt>{stats.captures_this_week}</dt><dd>this week</dd></div><div><dt>{stats.streak}</dt><dd>day streak</dd></div></dl>}{brief && <p className="brief">{brief}</p>}
        {stats?.all_tags?.length > 0 && <><h3>Tags</h3><div className="chips">{stats.all_tags.slice(0, 24).map(t => <button key={t} onClick={() => only(t)}>#{t}</button>)}</div></>}
        <h3>Take them with you</h3><div className="row"><button className="plain" onClick={() => api.exportBrain("md").catch(e => say(e.message))}>Markdown</button><button className="plain" onClick={() => api.exportBrain("json").catch(e => say(e.message))}>JSON</button></div>
        {LOCAL ? <p className="fine">Notes live only in this browser. Clearing its data deletes them, so export now and then.</p> : <form className="keys" onSubmit={e => { e.preventDefault(); token.current = key; work("", async () => { await api.saveApiKey(key); setKey(""); say("Key saved on your computer"); }); }}><label>AI key, for written answers, voice and photos<input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="Groq, OpenAI, Gemini or xAI" autoComplete="off" /></label><button className="plain" disabled={!key}>Save key</button></form>}
        <p className="fine"><a href="https://github.com/Sxashank/meenmora">Code</a>, made by <a href="https://shashanks-portfolio-theta.vercel.app">Sai Shashank</a></p></Sheet>}
    </>
  );
}
