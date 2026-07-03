import React, { useState, useEffect, useRef } from "react";
import { Search, Sparkles, AlertCircle, Bookmark, Send, Loader2 } from "lucide-react";

export default function ChatInterface({ chatHistory, onSendMessage, loading, onJumpToMemory }) {
  const [query, setQuery] = useState("");
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, loading]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (query.trim() && !loading) {
      onSendMessage(query.trim());
      setQuery("");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="search-container animate-fade" style={{ display: "flex", flexDirection: "column", maxHeight: "85vh" }}>
      
      {/* Chat History Area */}
      <div 
        style={{ 
          flex: 1, 
          overflowY: "auto", 
          padding: "1rem",
          display: "flex",
          flexDirection: "column",
          gap: "1.5rem"
        }}
      >
        {chatHistory.length === 0 ? (
          <div style={{ textAlign: "center", color: "var(--text-muted)", marginTop: "3rem", fontSize: "0.95rem" }}>
            <Sparkles size={24} style={{ margin: "0 auto 1rem", opacity: 0.5 }} />
            Start chatting with your AI Brain...
          </div>
        ) : (
          chatHistory.map((msg, idx) => (
            <div 
              key={idx} 
              style={{ 
                display: "flex", 
                flexDirection: "column",
                alignItems: msg.role === "user" ? "flex-end" : "flex-start" 
              }}
            >
              {msg.role === "user" ? (
                <div style={{
                  background: "var(--accent-indigo)",
                  color: "#fff",
                  padding: "0.75rem 1rem",
                  borderRadius: "12px",
                  borderBottomRightRadius: "2px",
                  maxWidth: "80%",
                  fontSize: "0.95rem",
                  lineHeight: "1.4"
                }}>
                  {msg.content}
                </div>
              ) : (
                <div className="ai-answer-box" style={{ width: "100%", margin: 0, marginTop: "0.5rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--accent-violet)", fontWeight: "600", fontSize: "0.9rem" }}>
                      <Sparkles size={16} />
                      AI Memory Synthesis
                    </div>
                    {msg.confidence && (
                      <span
                        style={{
                          fontSize: "0.7rem",
                          padding: "0.2rem 0.5rem",
                          borderRadius: "6px",
                          fontWeight: "700",
                          textTransform: "uppercase",
                          background:
                            msg.confidence === "high"
                              ? "rgba(16, 185, 129, 0.15)"
                              : msg.confidence === "medium"
                              ? "rgba(245, 158, 11, 0.15)"
                              : "rgba(244, 63, 94, 0.15)",
                          color:
                            msg.confidence === "high"
                              ? "var(--accent-emerald)"
                              : msg.confidence === "medium"
                              ? "var(--accent-amber)"
                              : "var(--accent-rose)",
                          border: "1px solid currentColor"
                        }}
                      >
                        {msg.confidence}
                      </span>
                    )}
                  </div>
        
                  <div style={{ fontSize: "0.95rem", lineHeight: "1.6", color: "var(--text-primary)", marginBottom: "1rem", whiteSpace: "pre-wrap" }}>
                    {msg.content}
                  </div>
        
                  {msg.sources && msg.sources.length > 0 && (
                    <div style={{ borderTop: "1px solid var(--border-muted)", paddingTop: "0.75rem" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: "500" }}>Cited Memories:</div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem", marginTop: "0.4rem" }}>
                        {msg.sources.map((src, i) => (
                          <div key={i} className="citation-chip" onClick={() => onJumpToMemory(src.id)} title={src.quote}>
                            <Bookmark size={10} style={{ marginRight: "0.25rem" }} />
                            Ref #{src.id.substring(0, 4)}: "{src.quote}"
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
        
                  {msg.results && msg.results.length > 0 && (
                    <div style={{ borderTop: "1px solid var(--border-muted)", paddingTop: "0.75rem", marginTop: "1rem" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: "500", marginBottom: "0.5rem" }}>Semantic Matches (Direct):</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {msg.results.map((r, i) => (
                          <div key={i} onClick={() => onJumpToMemory(r.id)} style={{ background: "var(--bg-deep)", border: "1px solid var(--border-muted)", padding: "0.5rem 0.75rem", borderRadius: "8px", cursor: "pointer", fontSize: "0.85rem" }}>
                            <span style={{ color: "var(--accent-indigo)", fontWeight: "600" }}>[{r.source}]</span> {r.title}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
        
                  {msg.also_found && msg.also_found.length > 0 && (
                    <div style={{ borderTop: "1px dashed var(--border-muted)", marginTop: "1rem", paddingTop: "0.75rem" }}>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", fontWeight: "500", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
                        <AlertCircle size={12} /> Also Found (Discarded by AI)
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                        {msg.also_found.map((r, i) => (
                          <div key={i} onClick={() => onJumpToMemory(r.id)} style={{ background: "transparent", border: "1px solid var(--border-muted)", padding: "0.2rem 0.5rem", borderRadius: "6px", cursor: "pointer", fontSize: "0.7rem", color: "var(--text-muted)", opacity: 0.8 }}>
                            {r.title}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        
        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "var(--accent-violet)", fontSize: "0.9rem", alignSelf: "flex-start", padding: "0.5rem 1rem", background: "rgba(139, 92, 246, 0.1)", borderRadius: "12px", border: "1px solid rgba(139, 92, 246, 0.2)" }}>
            <Loader2 size={16} className="animate-spin" />
            Synthesizing...
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <form onSubmit={handleSubmit} className="search-bar" style={{ margin: "1rem", borderRadius: "12px", border: "1px solid var(--border-muted)", background: "var(--bg-elevated)", display: "flex", alignItems: "center", padding: "0.5rem 1rem" }}>
        <input
          id="spotlight-search"
          type="text"
          placeholder="Ask a follow-up question... (Cmd/Ctrl + K)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          style={{ flex: 1, background: "transparent", border: "none", color: "var(--text-primary)", fontSize: "1rem", outline: "none", padding: "0.5rem" }}
          autoFocus
        />
        <button type="submit" style={{ background: "var(--accent-indigo)", border: "none", borderRadius: "8px", color: "#fff", padding: "0.5rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }} disabled={loading || !query.trim()}>
          <Send size={18} />
        </button>
      </form>

    </div>
  );
}
