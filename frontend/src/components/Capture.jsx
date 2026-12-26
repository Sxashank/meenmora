import { useRef, useState } from "react";
import { FileText, Mic, Image as Photo, Square } from "lucide-react";
import Sheet from "./Sheet";
import { LOCAL } from "../utils/api";
import { nearDay, people, promises } from "../utils/life";
export const SOURCES = ["Note", "Browser", "Docs", "Email", "Slack", "Calendar"];
const headline = t => { const s = t.trim().split(/[\n.!?]/)[0]; return s.length <= 52 ? s : s.slice(0, 52).replace(/\s+\S*$/, ""); };

export default function Capture({ start, busy, onSave, onPdf, onRead, onClose }) {
  const [content, setContent] = useState(start?.content || ""), [title, setTitle] = useState(start?.title || ""), [source, setSource] = useState(start?.source || "Note"), [url, setUrl] = useState(start?.url || ""), [tags, setTags] = useState(""), [rec, setRec] = useState(null), [err, setErr] = useState("");
  const pdf = useRef(null), photo = useRef(null);
  const save = e => { e.preventDefault(); if (!content.trim()) return setErr("Write something first."); if (url && !/^https?:\/\//i.test(url)) return setErr("The link should start with http:// or https://"); setErr(""); onSave({ title: title.trim() || headline(content), content, source, url: url || null, tags: tags.split(/[,\s]+/).map(t => t.replace(/^#/, "").toLowerCase()).filter(Boolean) }); };
  const probe = [{ id: "draft", title: "", content, source, created_at: new Date().toISOString() }], seen = [...promises(probe).slice(0, 3).map(p => (p.kind === "me" ? "You promised" : p.kind === "them" ? `${p.who} promised` : "Date") + (p.due ? ": " + nearDay(p.due, new Date()) + (p.time ? ", " + p.time : "") : "")), ...people(probe).slice(0, 3).map(p => p.name)];
  const add = t => t && setContent(c => (c ? c + "\n" : "") + t);
  async function talk() { if (rec) return rec.stop(); try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(s), bits = []; r.ondataavailable = e => bits.push(e.data); r.onstop = async () => { s.getTracks().forEach(t => t.stop()); setRec(null); add(await onRead("audio", new Blob(bits, { type: "audio/webm" }))); }; r.start(); setRec(r); } catch { setErr("The microphone is blocked. Allow it in your browser settings."); } }
  const look = f => { if (!f) return; const r = new FileReader(); r.onload = async () => add(await onRead("image", r.result)); r.readAsDataURL(f); };
  return (
    <Sheet title="Add a note" onClose={onClose}>
      <form onSubmit={save} className="capture" data-src={source}>
        <h2>Add a note</h2>
        <textarea autoFocus rows={6} value={content} onChange={e => setContent(e.target.value)} placeholder="I'll send Arjun the photos on Friday" aria-label="Note" onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") save(e); }} />
        <p className="noticed" aria-live="polite">{seen.length ? <>I noticed {[...new Set(seen)].map(x => <b key={x}>{x}</b>)}</> : "Write it the way you'd say it. Promises, dates and people are picked up for you."}</p>
        <label>Title<input value={title} onChange={e => setTitle(e.target.value)} placeholder={headline(content) || "Made from the first line"} /></label>
        <div className="chips" role="group" aria-label="Where it came from">{SOURCES.map(s => <button type="button" key={s} data-src={s} aria-pressed={source === s} onClick={() => setSource(s)}>{s}</button>)}</div>
        {source === "Browser" && <label>Link<input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://" /></label>}
        <label>Tags<input value={tags} onChange={e => setTags(e.target.value)} placeholder="Leave empty and I'll suggest some" autoCapitalize="none" /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row"><button className="primary" disabled={!!busy}>{busy || "Save note"}</button>
          <button type="button" className="plain" disabled={!!busy} onClick={() => pdf.current.click()}><FileText size={18} aria-hidden="true" />Add a PDF</button>
          {!LOCAL && <><button type="button" className="plain" onClick={talk}>{rec ? <Square size={18} /> : <Mic size={18} />}{rec ? "Stop" : "Speak"}</button><button type="button" className="plain" onClick={() => photo.current.click()}><Photo size={18} />Read a photo</button></>}
        </div>
        <input ref={pdf} type="file" accept="application/pdf,.pdf" hidden onChange={e => { if (e.target.files[0]) onPdf(e.target.files[0]); e.target.value = ""; }} /><input ref={photo} type="file" accept="image/*" hidden onChange={e => { look(e.target.files[0]); e.target.value = ""; }} />
      </form>
    </Sheet>
  );
}
