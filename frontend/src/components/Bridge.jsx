import { useEffect, useState } from "react";
import api from "../utils/api";
import { isPrivate, packet } from "../utils/life";
import Sheet from "./Sheet";
export default function Bridge({ start = "", onClose, say }) {
  const [topic, setTopic] = useState(start), [used, setUsed] = useState(start), [list, setList] = useState(null), [off, setOff] = useState(new Set()), [err, setErr] = useState("");
  useEffect(() => { let on = true; setList(null); setErr(""); api.gather(used).then(l => { if (on) { setList(l); setOff(new Set(l.filter(isPrivate).map(m => m.id))); } }).catch(e => on && setErr(e.message)); return () => { on = false; }; }, [used]);
  const chosen = (list || []).filter(m => !off.has(m.id)), text = packet(chosen, used.trim());
  const copy = async () => { try { await navigator.clipboard.writeText(text); say(`Copied ${chosen.length} ${chosen.length === 1 ? "note" : "notes"}. Paste it into any AI.`); onClose(); } catch { setErr("Copying is blocked here. Select the text below instead."); } };
  return <Sheet title="Hand it to an AI" onClose={onClose}><h2>Hand it to an AI</h2><p className="lead">Pick what ChatGPT, Claude or any other assistant gets to know. Nothing leaves until you paste it.</p>
    <form className="topic" onSubmit={e => { e.preventDefault(); setUsed(topic); }}><label>About<input value={topic} onChange={e => setTopic(e.target.value)} onBlur={() => setUsed(topic)} placeholder="A trip, a project, a person" enterKeyHint="search" /></label></form>
    {err && <p className="err" role="alert">{err}</p>}{!list && !err && <p className="lead" role="status">Looking through your notes</p>}
    {list && !list.length && <p className="lead">No notes about that yet.</p>}
    <ul className="picks">{(list || []).map(m => <li key={m.id}><label><input type="checkbox" checked={!off.has(m.id)} onChange={() => setOff(o => { const n = new Set(o); n.has(m.id) ? n.delete(m.id) : n.add(m.id); return n; })} /><span><b>{m.title}</b>{isPrivate(m) ? "Looks private, so it's left out" : m.content}</span></label></li>)}</ul>
    {list?.length > 0 && <><button className="primary full" disabled={!chosen.length} onClick={copy}>Copy {chosen.length} {chosen.length === 1 ? "note" : "notes"}</button><details><summary>See exactly what gets copied</summary><pre>{text}</pre></details></>}</Sheet>;
}
