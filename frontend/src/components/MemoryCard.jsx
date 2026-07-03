import React, { useState } from "react";
import { Trash2, Pencil, Link2, ExternalLink, Mail, MessageSquare, Globe, Calendar, FileText, StickyNote, Check, X, Pin } from "lucide-react";

export default function MemoryCard({ memory, onDelete, onEdit, onPin, onTagClick, onJumpToMemory }) {
  const [hovered, setHovered] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(memory.title);
  const [editContent, setEditContent] = useState(memory.content);
  const [pinned, setPinned] = useState(!!memory.pinned);

  const getSourceIcon = (src) => {
    switch (src) {
      case "Email":
        return <Mail size={12} />;
      case "Slack":
        return <MessageSquare size={12} />;
      case "Browser":
        return <Globe size={12} />;
      case "Calendar":
        return <Calendar size={12} />;
      case "Docs":
        return <FileText size={12} />;
      default:
        return <StickyNote size={12} />;
    }
  };

  const formatDate = (isoString) => {
    try {
      const d = new Date(isoString);
      const now = new Date();
      const diffMs = now - d;
      const diffHrs = Math.floor(diffMs / 3600000);
      
      if (diffHrs < 1) {
        const mins = Math.floor(diffMs / 60000);
        return `${mins}m ago`;
      }
      if (diffHrs < 24) {
        return `${diffHrs}h ago`;
      }
      return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch {
      return "";
    }
  };

  const handleSave = () => {
    if (onEdit) {
      onEdit(memory.id, { title: editTitle, content: editContent });
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditTitle(memory.title);
    setEditContent(memory.content);
    setIsEditing(false);
  };

  return (
    <div
      className="memory-card animate-fade"
      id={`memory-card-${memory.id}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    style={{
        border: pinned
          ? "1px solid var(--accent-amber)" 
          : hovered ? "1px solid var(--accent-indigo)" : "1px solid var(--border-muted)",
        position: "relative"
      }}
    >
      <div>
        <div className="memory-header">
          <div className="memory-source">
            {getSourceIcon(memory.source)}
            {memory.source}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span className="memory-time">{formatDate(memory.created_at)}</span>
            {hovered && !isEditing && (
              <>
                {pinned && (
                  <span style={{ fontSize: "0.65rem", color: "var(--accent-amber)", fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase" }}>📌 Pinned</span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    const newVal = !pinned;
                    setPinned(newVal);
                    if (onPin) onPin(memory.id);
                  }}
                  style={{ background: "transparent", border: "none", color: pinned ? "var(--accent-amber)" : "var(--text-muted)", cursor: "pointer", padding: "0.1rem", display: "flex", alignItems: "center" }}
                  title={pinned ? "Unpin memory" : "Pin memory"}
                >
                  <Pin size={14} fill={pinned ? "currentColor" : "none"} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsEditing(true);
                  }}
                  style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "0.1rem", display: "flex", alignItems: "center" }}
                  title="Edit memory"
                >
                  <Pencil size={14} />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(memory.id);
                  }}
                  style={{ background: "transparent", border: "none", color: "var(--accent-rose)", cursor: "pointer", padding: "0.1rem", display: "flex", alignItems: "center" }}
                  title="Delete memory"
                >
                  <Trash2 size={14} />
                </button>
              </>
            )}
            {isEditing && (
              <>
                <button onClick={handleSave} style={{ background: "transparent", border: "none", color: "var(--accent-emerald)", cursor: "pointer" }} title="Save"><Check size={16} /></button>
                <button onClick={handleCancel} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }} title="Cancel"><X size={16} /></button>
              </>
            )}
          </div>
        </div>

        {isEditing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "0.5rem" }}>
            <input 
              value={editTitle} 
              onChange={(e) => setEditTitle(e.target.value)}
              style={{ background: "var(--bg-card)", border: "1px solid var(--border-muted)", color: "var(--text-main)", padding: "0.5rem", borderRadius: "0.3rem", fontSize: "0.95rem", fontWeight: "600" }}
            />
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              style={{ background: "var(--bg-card)", border: "1px solid var(--border-muted)", color: "var(--text-secondary)", padding: "0.5rem", borderRadius: "0.3rem", fontSize: "0.9rem", minHeight: "80px", resize: "vertical" }}
            />
          </div>
        ) : (
          <>
            <h3 className="memory-title">
              {memory.title}
              {memory.url && (
                <a
                  href={memory.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "var(--text-muted)", marginLeft: "0.5rem", display: "inline-flex" }}
                >
                  <ExternalLink size={12} />
                </a>
              )}
            </h3>
            <p className="memory-content">{memory.content}</p>
          </>
        )}
      </div>

      {!isEditing && (
        <div className="memory-footer">
          {memory.tags && memory.tags.length > 0 && (
            <div className="card-tags">
              {memory.tags.map((tag) => (
                <span
                  key={tag}
                  className="card-tag"
                  onClick={() => onTagClick(tag)}
                  style={{ cursor: "pointer" }}
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {memory.related_memories && memory.related_memories.length > 0 && (
            <div className="related-memories-section">
              <div className="related-memories-title">Related memories:</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                {memory.related_memories.map((rel) => (
                  <a
                    key={rel.id}
                    href="#"
                    className="related-link"
                    onClick={(e) => {
                      e.preventDefault();
                      onJumpToMemory(rel.id);
                    }}
                  >
                    <Link2 size={10} />
                    {rel.title} ({rel.source})
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
