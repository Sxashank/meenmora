import React, { useState } from "react";
import { Sparkles, X, ArrowRight } from "lucide-react";

export default function InsightCard({ insight, topTag, tagCounts, onSearch }) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed || !insight) return null;
  const topTags = Object.entries(tagCounts || {}).slice(0, 5);
  return (
    <div className="animate-fade" style={{ background: "linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)", border: "1px solid #c4b5fd", borderRadius: "12px", padding: "1.25rem 1.5rem", marginBottom: "1.5rem", display: "flex", gap: "1rem", alignItems: "flex-start", position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 0, right: 0, width: "120px", height: "120px", borderRadius: "50%", background: "radial-gradient(circle, rgba(139,92,246,0.12) 0%, transparent 70%)", pointerEvents: "none" }} />
      <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "linear-gradient(135deg, #7c3aed, #a78bfa)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 4px 12px rgba(124,58,237,0.25)" }}>
        <Sparkles size={18} color="white" />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#7c3aed", marginBottom: "0.35rem" }}>Meenmora Noticed</div>
        <p style={{ margin: "0 0 0.75rem 0", color: "#374151", fontSize: "0.9rem", lineHeight: 1.55, fontWeight: 500 }}>{insight}</p>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          {topTags.map(([tag, count]) => (
            <button key={tag} onClick={() => onSearch && onSearch(`Tell me about my #${tag} memories`)} style={{ background: "rgba(124,58,237,0.1)", border: "1px solid rgba(124,58,237,0.2)", borderRadius: "9999px", padding: "0.2rem 0.65rem", fontSize: "0.75rem", color: "#7c3aed", cursor: "pointer", display: "flex", alignItems: "center", gap: "0.3rem", fontWeight: 600 }}>
              #{tag} <span style={{ opacity: 0.65, fontSize: "0.7rem" }}>({count})</span><ArrowRight size={11} />
            </button>
          ))}
        </div>
      </div>
      <button onClick={() => setDismissed(true)} style={{ background: "none", border: "none", cursor: "pointer", color: "#9ca3af", flexShrink: 0 }}><X size={15} /></button>
    </div>
  );
}
