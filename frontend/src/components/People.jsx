import { people, daysBetween } from "../utils/life";
import Sheet from "./Sheet";
const TINT = ["#ffd75e", "#92d1ff", "#ffb199", "#92e5bb", "#ffb6d4", "#cdbbff"], tint = n => TINT[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % 6], ago = d => { const n = daysBetween(d, new Date()); return n < 1 ? "today" : n === 1 ? "yesterday" : `${n} days ago`; };
export function PeopleList({ notes, life, onPick }) {
  const list = people(notes, life.hidden);
  return <div className="people"><h1>People</h1>{list.length ? <ul>{list.map(p => <li key={p.name}><button style={{ "--c": tint(p.name) }} onClick={() => onPick(p.name)}><i aria-hidden="true">{p.name[0]}</i><b>{p.name}</b><span>{p.open.length ? `${p.open.length} open` : `Last note ${ago(p.last)}`}</span></button></li>)}</ul> : <p>Mention someone in a note, like “Met Arjun, he likes filter coffee”, and they appear here.</p>}</div>;
}
export function Person({ name, notes, life, setLife, onOpen, onHand, onClose }) {
  const p = people(notes, life.hidden).find(x => x.name === name); if (!p) return null; const open = p.open.filter(o => !life.done[o.key]), rest = p.facts.filter(f => !open.some(o => o.text === f.s));
  return <Sheet title={name} onClose={onClose}><div className="person" style={{ "--c": tint(name) }}><i aria-hidden="true">{name[0]}</i><h2>{name}</h2></div>
    {open.length > 0 && <><h3>Open between you</h3><ul className="facts">{open.map(o => <li key={o.key}><button onClick={() => onOpen(o.id)}>{o.text}</button></li>)}</ul></>}
    {rest.length > 0 && <><h3>What you know</h3><ul className="facts">{rest.map((f, i) => <li key={i}><button onClick={() => onOpen(f.id)}>{f.s}</button></li>)}</ul></>}
    <div className="row"><button className="plain" onClick={() => onHand(name)}>Hand this to an AI</button><button className="plain" onClick={() => { setLife(l => ({ ...l, hidden: [...l.hidden, name] })); onClose(); }}>Not a person</button></div></Sheet>;
}
