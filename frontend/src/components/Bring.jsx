import { useState } from "react";
import Sheet from "./Sheet";
/** Notes arriving from another app. Nothing is saved until you agree, because any link could carry them. */
export default function Bring({ notes, busy, onSave, onClose }) {
  const [off, setOff] = useState(new Set()), n = notes.length - off.size;
  return <Sheet title="Bring these in?" onClose={onClose}><h2>Bring these in?</h2><p className="lead">Another app sent {notes.length === 1 ? "this note" : `these ${notes.length} notes`}. Untick anything you don't want to remember.</p>
    <ul className="picks">{notes.map((m, i) => <li key={i}><label><input type="checkbox" checked={!off.has(i)} onChange={() => setOff(o => { const s = new Set(o); s.has(i) ? s.delete(i) : s.add(i); return s; })} /><span><b>{m.title}</b>{m.content}</span></label></li>)}</ul>
    <button className="primary full" disabled={!n || !!busy} onClick={() => onSave(notes.filter((_, i) => !off.has(i)))}>{busy || `Remember ${n}`}</button></Sheet>;
}
