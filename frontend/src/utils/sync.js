// Moving notes between your own devices: one locked file, and a merge that never loses the newer version.
import { touched } from "./life.js";
const b64 = b => { let s = ""; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), ROUNDS = 600000;
async function key(pass, salt, rounds) { const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]); return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }
export async function lock(data, pass) { const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pass, salt, ROUNDS), new TextEncoder().encode(JSON.stringify(data))); return JSON.stringify({ app: "meenmora-locked", v: 1, rounds: ROUNDS, salt: b64(salt), iv: b64(iv), body: b64(body) }); }
export async function unlock(text, pass) {
  const f = typeof text === "string" ? JSON.parse(text) : text; if (f?.app !== "meenmora-locked" || f.v !== 1 || !(f.rounds >= 1e5 && f.rounds <= 5e6)) throw new Error("That isn't a locked Meenmora file.");
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw(f.iv) }, await key(pass, raw(f.salt), f.rounds), raw(f.body)))); } catch { throw new Error("Wrong passphrase, or the file is damaged."); }
}
/** Decides what to change here so both devices end up the same. Newer wins; the older text is kept in the note's past. */
export function plan(mine, theirs, gone = {}, theirGone = {}) {
  const here = new Map(mine.map(m => [m.id, m])), put = [], remove = [];
  for (const t of theirs) {
    if (gone[t.id] && gone[t.id] >= touched(t)) continue; const m = here.get(t.id); if (!m) { put.push(t); continue; }
    if (m.content === t.content && m.title === t.title) { if (!!m.pinned !== !!t.pinned && touched(t) > touched(m)) put.push(t); continue; }
    const [now, old] = touched(t) > touched(m) ? [t, m] : [m, t], past = [...(m.history || []), ...(t.history || []), { title: old.title, content: old.content, from: touched(old), to: touched(now) }], seen = new Set(), history = past.filter(h => h.to > h.from && !seen.has(h.content + h.to) && seen.add(h.content + h.to)).sort((a, b) => a.to.localeCompare(b.to));
    if (now === t || history.length !== (m.history || []).length) put.push({ ...now, history });
  }
  for (const [id, at] of Object.entries(theirGone)) { const m = here.get(id); if (m && at >= touched(m)) remove.push(id); }
  return { put, remove };
}
