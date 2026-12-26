import { useState } from "react";
import { models } from "../utils/assistant";
export function Assistant({ model, onPick }) {
  const [list, setList] = useState(null), [err, setErr] = useState(false);
  const look = async () => { setErr(false); try { const l = await models(); setList(l); if (l.length === 1) onPick(l[0]); } catch { setErr(true); } };
  return <section><h3>Personal assistant</h3>
    {model ? <><p>Answers are written by {model.split(":")[0]} on your own computer, from your notes only.</p><div className="row"><button className="plain" onClick={() => onPick(null)}>Turn off</button></div></>
      : <><p>Let a model on this computer write the answers. It reads your notes and nothing leaves.</p><div className="row"><button className="plain" onClick={look}>Find my models</button></div></>}
    {list && !model && (list.length ? <div className="chips">{list.map(m => <button key={m} onClick={() => onPick(m)}>{m}</button>)}</div> : <p>Ollama is running but has no model yet. Run: ollama pull llama3.2</p>)}
    {err && <p className="err" role="alert">I can't reach Ollama. Start it on this computer{location.hostname === "localhost" ? "" : `, with OLLAMA_ORIGINS set to ${location.origin}`}, then try again.</p>}</section>;
}
export function Move({ busy, onLock, onOpen }) {
  const [pass, setPass] = useState("");
  return <section><h3>Move to another device</h3><p>Makes one locked file. Open it on your phone or laptop with the same passphrase, and the two are merged.</p>
    <label>Passphrase<input type="password" value={pass} onChange={e => setPass(e.target.value)} autoComplete="new-password" placeholder="At least 10 characters" /></label>
    <div className="row"><button className="plain" disabled={pass.length < 10 || !!busy} onClick={() => onLock(pass)}>{busy || "Save locked file"}</button><label className={"plain file" + (pass ? "" : " off")}>Open a locked file<input type="file" disabled={!pass || !!busy} onChange={e => { if (e.target.files[0]) onOpen(e.target.files[0], pass); e.target.value = ""; }} /></label></div>
    <p className="fine">There is no way to recover a forgotten passphrase.</p></section>;
}
