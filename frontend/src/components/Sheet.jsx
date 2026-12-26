import { useEffect, useRef } from "react";
import { X } from "lucide-react";
/** A dialog: slides in from the side on wide screens and up from the bottom on phones. */
export default function Sheet({ title, onClose, children, wide }) {
  const d = useRef(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => { d.current.showModal(); const e = d.current; return () => e.close(); }, []);
  return <dialog ref={d} className={wide ? "wide" : ""} aria-label={title} onCancel={e => { e.preventDefault(); close.current(); }} onClick={e => e.target === d.current && close.current()}><div className="sheet"><button className="icon x" onClick={() => close.current()} aria-label="Close"><X size={22} /></button>{children}</div></dialog>;
}
