import Sheet from "./Sheet";
import { changes } from "../utils/brain";
const when = d => { const n = Math.floor((Date.now() - new Date(d)) / 864e5); return n < 1 ? "Saved today" : n === 1 ? "Saved yesterday" : `Saved ${n} days ago`; };
const Marked = ({ list }) => list.map(([w, c], i) => c ? <mark key={i}>{w} </mark> : w + " ");
export default function Conflict({ data: { conflict: c }, busy, onPick, onClose }) {
  const [a, b] = changes(c.existing_content, c.new_content);
  return (
    <Sheet title="Which one is right?" onClose={onClose} wide>
      <h2>Which one is right?</h2><p>These two seem to be about the same thing.</p>
      <div className="versus"><button disabled={busy} onClick={() => onPick("old")}><small>{when(c.existing_date)}</small><b>{c.existing_title}</b><span><Marked list={a} /></span><i>Keep this one</i></button><button disabled={busy} className="new" onClick={() => onPick("new")}><small>New</small><b>&nbsp;</b><span><Marked list={b} /></span><i>Use this one</i></button></div>
      <button className="plain both" disabled={busy} onClick={() => onPick("both")}>Both are true, keep both</button>
    </Sheet>
  );
}
