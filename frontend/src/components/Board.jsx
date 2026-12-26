import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";

const W = 208, H = 138, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, POS = innerWidth < 640 ? "meenmora_pos_s" : "meenmora_pos";
const seed = s => { let h = 9; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 9 ** 9); return ((h ^ (h >>> 9)) >>> 0) / 2 ** 32; };
const read = () => { try { return JSON.parse(localStorage.getItem(POS)) || {}; } catch { return {}; } };

/** Notes on a board. Related notes are tied together and pull closer; every note can be dragged. */
export default function Board({ notes, hits, onOpen, ref }) {
  const box = useRef(null), world = useRef(null), els = useRef({}), lines = useRef({}), S = useRef({ n: new Map(), cam: { x: 0, y: 0, k: 1 }, to: null, heat: 0, ptr: new Map(), drag: null, raf: 0, fitted: false }).current;
  const links = []; const seen = new Set(), ids = new Set(notes.map(n => n.id));
  notes.forEach(n => (n.related_memories || []).forEach(r => { const k = [n.id, r.id].sort().join("|"); if (ids.has(r.id) && !seen.has(k)) { seen.add(k); links.push([n.id, r.id, k]); } }));
  S.links = links; S.hits = hits;

  const paint = () => {
    const { x, y, k } = S.cam; if (world.current) world.current.style.transform = `translate(${x}px,${y}px) scale(${k})`;
    S.n.forEach((p, id) => { const e = els.current[id]; if (e) e.style.transform = `translate(${p.x - W / 2}px,${p.y - H / 2}px) rotate(${p.r}deg)`; });
    S.links.forEach(([a, b, k]) => { const A = S.n.get(a), B = S.n.get(b), l = lines.current[k]; if (A && B && l) l.setAttribute("d", `M${A.x} ${A.y}Q${(A.x + B.x) / 2} ${(A.y + B.y) / 2 + 26} ${B.x} ${B.y}`); });
  };
  const step = () => {
    const P = [...S.n.values()], tall = box.current && box.current.clientHeight > box.current.clientWidth * 1.2;
    for (const p of P) { p.vx -= p.x * (tall ? 0.012 : 0.0022) * S.heat; p.vy -= p.y * (tall ? 0.0012 : 0.0034) * S.heat; }
    for (const [a, b] of S.links) { const A = S.n.get(a), B = S.n.get(b); if (!A || !B) continue; const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, f = (d - 270) / d * 0.012 * S.heat; A.vx += dx * f; A.vy += dy * f; B.vx -= dx * f; B.vy -= dy * f; }
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const A = P[i], B = P[j], dx = B.x - A.x || 0.1, dy = B.y - A.y || 0.1, ox = W + 26 - Math.abs(dx), oy = H + 26 - Math.abs(dy); if (ox > 0 && oy > 0) { if (ox < oy * 1.4) { const f = Math.sign(dx) * ox * 0.1; A.vx -= f; B.vx += f; } else { const f = Math.sign(dy) * oy * 0.1; A.vy -= f; B.vy += f; } } }
    for (const p of P) { if (S.drag?.p === p) { p.vx = p.vy = 0; continue; } p.vx *= 0.8; p.vy *= 0.8; p.x += p.vx; p.y += p.vy; }
    S.heat *= 0.985;
  };
  const save = () => { const o = {}; S.n.forEach((p, id) => { o[id] = [Math.round(p.x), Math.round(p.y)]; }); try { localStorage.setItem(POS, JSON.stringify(o)); } catch { /* positions are only a nicety */ } };
  const loop = () => {
    let busy = false; if (S.heat > 0.03 || S.drag) { step(); busy = true; if (S.heat <= 0.03) save(); }
    if (S.to) { const c = S.cam, t = S.to; for (const k of ["x", "y", "k"]) c[k] += (t[k] - c[k]) * 0.13; if (Math.abs(t.x - c.x) + Math.abs(t.y - c.y) < 0.6 && Math.abs(t.k - c.k) < 0.002) { S.cam = t; S.to = null; } else busy = true; }
    paint(); S.raf = busy ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => { if (!S.raf) S.raf = requestAnimationFrame(loop); };
  const heat = v => { S.heat = Math.max(S.heat, v); if (calm) { for (let i = 0; i < 260 && S.heat > 0.02; i++) step(); S.heat = 0; save(); paint(); } else wake(); };
  const fly = to => { if (calm) { S.cam = to; paint(); } else { S.to = to; wake(); } };
  const fit = (list = [...S.n.keys()], max = 1) => {
    const P = list.map(i => S.n.get(i)).filter(Boolean), r = box.current?.getBoundingClientRect(); if (!P.length || !r) return;
    const x0 = Math.min(...P.map(p => p.x)) - W / 2, x1 = Math.max(...P.map(p => p.x)) + W / 2, y0 = Math.min(...P.map(p => p.y)) - H / 2, y1 = Math.max(...P.map(p => p.y)) + H / 2, top = r.width < 720 ? 176 : 118, low = list.length < S.n.size ? Math.min(330, r.height * 0.45) : 118, k = Math.min(max, (r.width - 32) / (x1 - x0), (r.height - top - low) / (y1 - y0));
    fly({ k: Math.max(0.22, k), x: r.width / 2 - (x0 + x1) / 2 * Math.max(0.22, k), y: top + (r.height - top - low) / 2 - (y0 + y1) / 2 * Math.max(0.22, k) });
  };
  useImperativeHandle(ref, () => ({ fit, focus: id => fit([id], 1.15) }));

  useLayoutEffect(() => {
    const old = read(), had = S.n.size; let fresh = 0; S.n.forEach((_, id) => { if (!ids.has(id)) S.n.delete(id); });
    notes.forEach(m => { if (S.n.has(m.id)) return; const r = S.n.get(m.related_memories?.[0]?.id), a = seed(m.id) * 6.283, q = old[m.id]; if (!q) fresh++; S.n.set(m.id, { x: q ? q[0] : (r?.x || 0) + Math.cos(a) * 250, y: q ? q[1] : (r?.y || 0) + Math.sin(a) * 170, vx: 0, vy: 0, r: (seed(m.id + "r") - 0.5) * 5 }); });
    paint(); heat(fresh ? 1 : 0.04); if (notes.length && (!S.fitted || fresh)) { S.fitted = true; const t = setTimeout(() => fit(), had ? 700 : calm ? 0 : 450), u = setTimeout(() => fit(), 1700); return () => { clearTimeout(t); clearTimeout(u); }; }
  }, [notes]);
  useEffect(() => { if (hits?.length) fit(hits, 1.05); else if (hits) fit(); }, [hits]);
  useEffect(() => { const o = new ResizeObserver(() => S.fitted && fit(S.hits?.length ? S.hits : undefined, S.hits?.length ? 1.05 : 1)); o.observe(box.current); return () => { o.disconnect(); cancelAnimationFrame(S.raf); S.raf = 0; }; }, []);
  const zoom = (cx, cy, f) => { const c = S.cam, k = Math.min(1.8, Math.max(0.2, c.k * f)); S.to = null; S.cam = { k, x: cx - (cx - c.x) * k / c.k, y: cy - (cy - c.y) * k / c.k }; wake(); };
  useEffect(() => { const e = box.current, w = ev => { ev.preventDefault(); const r = e.getBoundingClientRect(); zoom(ev.clientX - r.left, ev.clientY - r.top, Math.exp(-ev.deltaY * 0.0014)); }; e.addEventListener("wheel", w, { passive: false }); return () => e.removeEventListener("wheel", w); }, []);

  const down = e => { if (e.button) return; const id = e.target.closest("[data-id]")?.dataset.id; try { box.current.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } S.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); S.moved = 0; S.to = null; if (S.ptr.size === 1) { S.down = id; S.drag = id ? { p: S.n.get(id) } : null; } else { S.drag = null; S.down = null; } };
  const move = e => {
    const p = S.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y, others = [...S.ptr.entries()].filter(([i]) => i !== e.pointerId).map(x => x[1]); S.moved += Math.abs(dx) + Math.abs(dy);
    if (others.length) { const o = others[0], a = Math.hypot(p.x - o.x, p.y - o.y) || 1, r = box.current.getBoundingClientRect(); zoom((e.clientX + o.x) / 2 - r.left, (e.clientY + o.y) / 2 - r.top, Math.hypot(e.clientX - o.x, e.clientY - o.y) / a); S.cam.x += dx / 2; S.cam.y += dy / 2; }
    else if (S.drag) { if (S.moved > 6) { S.drag.p.x += dx / S.cam.k; S.drag.p.y += dy / S.cam.k; heat(0.35); } } else { S.cam.x += dx; S.cam.y += dy; }
    p.x = e.clientX; p.y = e.clientY; wake();
  };
  const up = e => { if (!S.ptr.delete(e.pointerId)) return; const id = S.down; if (S.drag && S.moved > 6) save(); S.drag = null; if (!S.ptr.size) { S.down = null; if (id && S.moved <= 6 && e.type === "pointerup") onOpen(id); } };
  return (
    <div className="board" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className={"world" + (hits?.length ? " asking" : "")} ref={world}>
        <svg aria-hidden="true">{links.map(([a, b, k]) => <path key={k} ref={e => { if (e) lines.current[k] = e; else delete lines.current[k]; }} className={hits?.includes(a) && hits.includes(b) ? "lit" : ""} />)}</svg>
        {notes.map(m => <button key={m.id} data-id={m.id} data-src={m.source} className={"note" + (hits?.includes(m.id) ? " hit" : "") + (m.pinned ? " pinned" : "") + (m.parts ? " stack" : "")} ref={e => { if (e) els.current[m.id] = e; else delete els.current[m.id]; }} onFocus={e => { if (e.currentTarget.matches(":focus-visible")) fit([m.id], 1); }} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(m.id); } }}><b>{m.title}</b><span>{m.content}</span></button>)}
      </div>
    </div>
  );
}
