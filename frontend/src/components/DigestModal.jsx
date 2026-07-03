import React from "react";
import { Brain, Download, BarChart2 } from "lucide-react";

export default function DigestModal({ digest, onClose }) {
  if (!digest) return null;

  const totalCaptures = digest.topics.reduce((acc, t) => acc + t.count, 0);

  const maxCount = Math.max(...digest.topics.map((t) => t.count), 1);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-content animate-fade" style={{ maxWidth: "600px" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <BarChart2 size={18} style={{ color: "var(--accent-violet)" }} />
            <h2 style={{ fontFamily: "var(--font-display)", margin: 0 }}>Weekly Brain Digest</h2>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "1.25rem" }}>✕</button>
        </div>

        {/* AI summary sentence */}
        <div
          style={{
            background: "rgba(139, 92, 246, 0.08)",
            border: "1px solid rgba(139, 92, 246, 0.25)",
            borderRadius: "12px",
            padding: "1rem 1.25rem",
            marginBottom: "1.5rem",
            display: "flex",
            alignItems: "flex-start",
            gap: "0.75rem"
          }}
        >
          <Brain size={18} style={{ color: "var(--accent-violet)", flexShrink: 0, marginTop: "0.1rem" }} />
          <p style={{ margin: 0, fontSize: "0.95rem", color: "var(--text-primary)", lineHeight: 1.5 }}>
            {digest.summary}
          </p>
        </div>

        {/* Stats row */}
        <div style={{ display: "flex", gap: "1rem", marginBottom: "1.5rem" }}>
          <div style={{ flex: 1, background: "var(--bg-deep)", border: "1px solid var(--border-muted)", borderRadius: "12px", padding: "1rem", textAlign: "center" }}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 700 }}>{totalCaptures}</div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Captures</div>
          </div>
          <div style={{ flex: 1, background: "var(--bg-deep)", border: "1px solid var(--border-muted)", borderRadius: "12px", padding: "1rem", textAlign: "center" }}>
            <div style={{ fontFamily: "var(--font-display)", fontSize: "2rem", fontWeight: 700 }}>{digest.topics.length}</div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Topic Clusters</div>
          </div>
        </div>

        {/* Topics breakdown with mini bar chart */}
        <h3 style={{ fontSize: "0.875rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-secondary)", marginBottom: "1rem" }}>
          Topic Clusters
        </h3>

        {digest.topics.length === 0 ? (
          <p style={{ color: "var(--text-muted)", fontSize: "0.875rem" }}>No topics generated yet — keep capturing!</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {digest.topics.map((topic, idx) => {
              const colors = ["var(--accent-indigo)", "var(--accent-violet)", "var(--accent-emerald)"];
              const color = colors[idx % colors.length];
              const pct = Math.round((topic.count / maxCount) * 100);

              return (
                <div key={topic.topic_id}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.35rem" }}>
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                      {topic.keywords.map((kw) => (
                        <span
                          key={kw}
                          style={{
                            background: `${color}22`,
                            border: `1px solid ${color}44`,
                            color,
                            padding: "0.1rem 0.5rem",
                            borderRadius: "6px",
                            fontSize: "0.75rem",
                            fontWeight: 600
                          }}
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                    <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{topic.count} memories</span>
                  </div>
                  {/* Bar */}
                  <div style={{ height: "6px", background: "var(--border-muted)", borderRadius: "999px", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: "100%",
                        background: `linear-gradient(90deg, ${color}, transparent)`,
                        borderRadius: "999px",
                        transition: "width 0.6s ease"
                      }}
                    />
                  </div>
                  {/* Memory list */}
                  <div style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                    {topic.memories.slice(0, 3).map((mem) => (
                      <div key={mem.id} style={{ fontSize: "0.75rem", color: "var(--text-muted)", paddingLeft: "0.5rem", borderLeft: `2px solid ${color}44` }}>
                        {mem.title} <span style={{ color: "var(--text-muted)", opacity: 0.6 }}>— {mem.source}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Share CTA */}
        <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem" }}>
          <button
            className="btn-primary"
            style={{ flex: 1, justifyContent: "center" }}
            onClick={() => {
              const text = `🧠 My Meenmora Weekly Digest\n\n${digest.summary}\n\n${digest.topics.map(t => `• ${t.keywords.join(", ")} (${t.count} memories)`).join("\n")}\n\nBuilt with Meenmora - your AI memory layer.`;
              navigator.clipboard.writeText(text);
              alert("Digest copied to clipboard! Share it anywhere 🚀");
            }}
          >
            Share this Week
          </button>
        </div>
      </div>
    </div>
  );
}
