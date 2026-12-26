import { useState } from "react";
import { Pin, Trash2, Pencil, ExternalLink } from "lucide-react";
import Sheet from "./Sheet";
const safe = u => /^https?:\/\//i.test(u || "");
export default function Note({ note: m, onClose, onEdit, onPin, onDelete, onGo, onTag }) {
  const [edit, setEdit] = useState(false), [t, setT] = useState(m.title), [c, setC] = useState(m.content), [sure, setSure] = useState(false);
  return (
    <Sheet title={m.title} onClose={onClose}>
      <div className="open" data-src={m.source}>
        {edit ? <form onSubmit={async e => { e.preventDefault(); if (t.trim() && c.trim() && await onEdit(m.id, { title: t.trim(), content: c.trim() })) setEdit(false); }}><label>Title<input value={t} onChange={e => setT(e.target.value)} autoFocus /></label><label>Note<textarea rows={9} value={c} onChange={e => setC(e.target.value)} /></label><div className="row"><button className="primary">Save</button><button type="button" className="plain" onClick={() => { setEdit(false); setT(m.title); setC(m.content); }}>Cancel</button></div></form>
          : <><h2>{m.title}</h2><p className="meta">{m.source}, {new Date(m.updated_at || m.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</p><p className="body">{m.content}</p>{m.history?.length > 0 && <ol className="past" aria-label="What this used to say">{[...m.history].reverse().map(h => <li key={h.to}><small>Until {new Date(h.to).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</small>{h.content}</li>)}</ol>}{safe(m.url) && <p><a href={m.url} target="_blank" rel="noopener noreferrer">Open the page <ExternalLink size={15} aria-hidden="true" /></a></p>}
            <div className="chips">{m.tags.map(x => <button key={x} onClick={() => onTag(x)}>#{x}</button>)}</div>
            <div className="row"><button className="plain" onClick={() => setEdit(true)}><Pencil size={18} aria-hidden="true" />Edit</button><button className="plain" aria-pressed={!!m.pinned} onClick={() => onPin(m.id)}><Pin size={18} aria-hidden="true" />{m.pinned ? "Unpin" : "Pin"}</button><button className="plain" onClick={() => sure ? onDelete(m.id) : setSure(true)} onBlur={() => setSure(false)}><Trash2 size={18} aria-hidden="true" />{sure ? "Really delete?" : "Delete"}</button></div></>}
      </div>
      {!edit && m.related_memories?.length > 0 && <div className="tied"><h3>Tied to</h3>{m.related_memories.map(r => <button key={r.id} data-src={r.source} onClick={() => onGo(r.id)}>{r.title}</button>)}</div>}
    </Sheet>
  );
}
