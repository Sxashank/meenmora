import { useState } from "react";
import { Check } from "lucide-react";
import { daysBetween, nearDay, promises, recalled, stale, toRecall, touched } from "../utils/life";

export default function Today({ notes, life, setLife, onOpen, onChange, onAdd }) {
  const [show, setShow] = useState(false), now = new Date(), all = promises(notes).filter(p => !life.done[p.key] && !(p.kind === "date" && p.due && daysBetween(now, p.due) < 0));
  const soon = all.filter(p => p.due && daysBetween(now, p.due) <= 14), loose = all.filter(p => !p.due), later = all.filter(p => p.due && daysBetween(now, p.due) > 14);
  const old = stale(notes, now, life.checked)[0], left = 3 - (life.day === now.toDateString() ? life.count : 0), card = left > 0 && toRecall(notes.filter(m => m !== old), now, life.recall)[0], title = id => notes.find(m => m.id === id)?.title;
  const answer = right => { setShow(false); setLife(l => ({ ...l, day: now.toDateString(), count: (l.day === now.toDateString() ? l.count : 0) + 1, recall: { ...l.recall, [card.id]: recalled(l.recall[card.id], right, now) } })); };
  const Line = ({ p }) => <li className={p.due && daysBetween(now, p.due) < 0 ? "late" : ""}><button className="tick" onClick={() => setLife(l => ({ ...l, done: { ...l.done, [p.key]: +now } }))} aria-label={`Done: ${p.text}`}><Check size={20} /></button><button className="what" onClick={() => onOpen(p.id)}><span>{p.text}</span>{p.kind === "date" && title(p.id) && !p.text.includes(title(p.id)) && <small>{title(p.id)}</small>}</button>{p.due && <time>{nearDay(p.due, now)}{p.time && <small>{p.time}</small>}</time>}</li>;
  const List = ({ name, list }) => list.length > 0 && <section><h2>{name}</h2><ul className="lines">{list.map(p => <Line key={p.key} p={p} />)}</ul></section>;
  return (
    <div className="today">
      <h1>{now.toLocaleDateString(undefined, { weekday: "long" })}<small>{now.toLocaleDateString(undefined, { day: "numeric", month: "long" })}</small></h1>
      <div className="day">
        <List name="You owe" list={soon.filter(p => p.kind === "me")} />
        <List name="Coming to you" list={soon.filter(p => p.kind === "them")} />
        <List name="Be there" list={soon.filter(p => p.kind === "date")} />
        <List name="No date yet" list={loose} />
        <List name="Later" list={later} />
        {!all.length && <section className="clear"><h2>Nothing is waiting on you.</h2><p>Write “I'll call Meera on Friday” and it will show up here by itself.</p><button className="primary" onClick={onAdd}>Add a note</button></section>}
      </div>
      <aside>
        {old && <section className="ask" data-src={old.source}><h2>Still true?</h2><button className="fact" onClick={() => onOpen(old.id)}>{old.content}</button><p>You wrote this {daysBetween(touched(old), now)} days ago.</p><div className="row"><button className="primary" onClick={() => setLife(l => ({ ...l, checked: { ...l.checked, [old.id]: +now } }))}>Still true</button><button className="plain" onClick={() => onChange(old)}>It changed</button></div></section>}
        {card && <section className={"flip" + (show ? " shown" : "")}><h2>{show ? card.title : "Do you remember?"}</h2><p>{show ? card.content : `What did you write about “${card.title}”?`}</p><div className="row">{show ? <><button className="primary" onClick={() => answer(true)}>I knew it</button><button className="plain" onClick={() => answer(false)}>I forgot</button></> : <button className="primary" onClick={() => setShow(true)}>Show me</button>}</div></section>}
      </aside>
    </div>
  );
}
