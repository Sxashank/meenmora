import React, { useState } from "react";
import { Search, Sparkles, AlertCircle, Bookmark } from "lucide-react";

export default function SearchBar({ onSearch, aiResponse, loading, onJumpToMemory }) {
  const [query, setQuery] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      handleSubmit(e);
    }
  };

  return (
    <div className="search-container animate-fade">
      <form onSubmit={handleSubmit} className="search-bar">
        <Search size={20} className="text-secondary" style={{ color: "var(--text-secondary)" }} />
        <input
          id="spotlight-search"
          type="text"
          placeholder="Ask anything you've read, said, or decided... (Cmd/Ctrl + K)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
        />
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? "Searching..." : "Ask"}
        </button>
      </form>

      {aiResponse && (
        <div className="ai-answer-box">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--accent-violet)", fontWeight: "600", fontSize: "0.9rem" }}>
              <Sparkles size={16} />
              AI Memory Synthesis
            </div>
            {aiResponse.confidence && (
              <span
                style={{
                  fontSize: "0.7rem",
                  padding: "0.2rem 0.5rem",
                  borderRadius: "6px",
                  fontWeight: "700",
                  textTransform: "uppercase",
                  background:
                    aiResponse.confidence === "high"
                      ? "rgba(16, 185, 129, 0.15)"
                      : aiResponse.confidence === "medium"
                      ? "rgba(245, 158, 11, 0.15)"
                      : "rgba(244, 63, 94, 0.15)",
                  color:
                    aiResponse.confidence === "high"
                      ? "var(--accent-emerald)"
                      : aiResponse.confidence === "medium"
                      ? "var(--accent-amber)"
                      : "var(--accent-rose)",
                  border: "1px solid currentColor"
                }}
              >
                {aiResponse.confidence} confidence
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: "0.95rem",
              lineHeight: "1.6",
              color: "var(--text-primary)",
              marginBottom: "1rem",
              whiteSpace: "pre-wrap"
            }}
          >
            {aiResponse.answer}
          </div>

          {aiResponse.sources && aiResponse.sources.length > 0 && (
            <div style={{ borderTop: "1px solid var(--border-muted)", paddingTop: "0.75rem" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: "500" }}>
                Cited Memories:
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                {aiResponse.sources.map((src, i) => (
                  <div
                    key={i}
                    className="citation-chip"
                    onClick={() => onJumpToMemory(src.id)}
                    title={src.quote}
                  >
                    <Bookmark size={10} style={{ marginRight: "0.25rem" }} />
                    Ref #{src.id.substring(0, 4)}: "{src.quote}"
                  </div>
                ))}
              </div>
            </div>
          )}

          {aiResponse.results && aiResponse.results.length > 0 && (
            <div style={{ borderTop: "1px solid var(--border-muted)", paddingTop: "0.75rem" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: "500", marginBottom: "0.5rem" }}>
                Semantic Matches (Add API key for full answer synthesis):
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {aiResponse.results.map((r, i) => (
                  <div
                    key={i}
                    onClick={() => onJumpToMemory(r.id)}
                    style={{
                      background: "var(--bg-deep)",
                      border: "1px solid var(--border-muted)",
                      padding: "0.5rem 0.75rem",
                      borderRadius: "8px",
                      cursor: "pointer",
                      fontSize: "0.85rem"
                    }}
                  >
                    <span style={{ color: "var(--accent-indigo)", fontWeight: "600" }}>[{r.source}]</span> {r.title}
                  </div>
                ))}
              </div>
            </div>
          )}

          {aiResponse.also_found && aiResponse.also_found.length > 0 && (
            <div style={{ borderTop: "1px dashed var(--border-muted)", marginTop: "1rem", paddingTop: "0.75rem" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: "500", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                <AlertCircle size={12} />
                Also Found (Discarded by AI)
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                {aiResponse.also_found.map((r, i) => (
                  <div
                    key={i}
                    onClick={() => onJumpToMemory(r.id)}
                    style={{
                      background: "transparent",
                      border: "1px solid var(--border-muted)",
                      padding: "0.2rem 0.5rem",
                      borderRadius: "6px",
                      cursor: "pointer",
                      fontSize: "0.7rem",
                      color: "var(--text-muted)",
                      opacity: 0.8
                    }}
                  >
                    {r.title}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
