import { useState } from "react";
 
export default function ConflictModal({ conflict, draftId, onResolve }) {
  const [loading, setLoading] = useState(null);
 
  if (!conflict) return null;
 
  // How many days ago was the existing memory captured?
  const daysSince = (() => {
    const ms = Date.now() - new Date(conflict.existing_date).getTime();
    return Math.floor(ms / 86_400_000);
  })();
 
  const whenLabel =
    daysSince === 0 ? "today"
    : daysSince === 1 ? "yesterday"
    : `${daysSince} days ago`;
 
  // Similarity badge colour
  const simPct   = Math.round((conflict.similarity ?? 0) * 100);
  const simColor = simPct >= 90 ? "#791F1F" : simPct >= 80 ? "#633806" : "#3C3489";
  const simBg    = simPct >= 90 ? "#FCEBEB" : simPct >= 80 ? "#FAEEDA" : "#EEEDFE";
 
  /* ── actions ─────────────────────────────────────────────── */
 
  async function handleUpdate() {
    setLoading("update");
    try {
      const r = await fetch("http://127.0.0.1:8000/capture/confirm-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draft_id:    draftId,
          existing_id: conflict.existing_id,
        }),
      });
      const data = await r.json();
      onResolve("updated", data.id);
    } catch {
      setLoading(null);
    }
  }
 
  async function handleSaveNew() {
    setLoading("new");
    try {
      const r = await fetch("http://127.0.0.1:8000/capture/confirm-new", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft_id: draftId }),
      });
      const data = await r.json();
      onResolve("saved", data.id);
    } catch {
      setLoading(null);
    }
  }
 
  async function handleCancel() {
    setLoading("cancel");
    try {
      await fetch(`http://127.0.0.1:8000/capture/draft/${draftId}`, { method: "DELETE" });
    } finally {
      onResolve("discarded");
    }
  }
 
  /* ── render ──────────────────────────────────────────────── */
 
  return (
    <div style={S.overlay}>
      <div style={S.modal} role="dialog" aria-modal="true"
           aria-labelledby="conflict-title">
 
        {/* ── Header ─────────────────────────────────────── */}
        <div style={S.header}>
          <span style={S.icon} aria-hidden="true">⚠️</span>
          <div>
            <div id="conflict-title" style={S.title}>
              Similar memory found
            </div>
            <div style={S.subtitle}>
              You captured something very similar <strong>{whenLabel}</strong>.
              Is this an update or a brand-new memory?
            </div>
          </div>
        </div>
 
        {/* ── Similarity badge ────────────────────────────── */}
        <div style={{ marginBottom: 16 }}>
          <span style={{ ...S.badge, color: simColor, background: simBg }}>
            {simPct}% similar
          </span>
        </div>
 
        {/* ── Side-by-side comparison ─────────────────────── */}
        <div style={S.compareRow}>
          {/* Old memory */}
          <div style={S.card("old")}>
            <div style={S.cardLabel("old")}>
              Existing · {whenLabel}
            </div>
            <div style={S.cardTitle}>
              {conflict.existing_title}
            </div>
            <div style={S.cardContent}>
              {conflict.existing_content}
            </div>
          </div>
 
          <div style={S.arrow} aria-hidden="true">→</div>
 
          {/* New capture */}
          <div style={S.card("new")}>
            <div style={S.cardLabel("new")}>
              Your new capture
            </div>
            <div style={S.cardContent}>
              {conflict.new_content}
            </div>
            {/* Show auto-correction hint if typo was fixed */}
            {conflict.new_normalized &&
             conflict.new_normalized !== conflict.new_content && (
              <div style={S.typoHint}>
                <span style={{ opacity: 0.6 }}>Auto-corrected: </span>
                "{conflict.new_normalized}"
              </div>
            )}
          </div>
        </div>
 
        {/* ── Action buttons ──────────────────────────────── */}
        <div style={S.actions}>
          <button
            style={S.btn("primary")}
            onClick={handleUpdate}
            disabled={!!loading}
            title="Replace the old memory with this new content"
          >
            {loading === "update"
              ? "Updating…"
              : "✓  Update old memory"}
          </button>
 
          <button
            style={S.btn("secondary")}
            onClick={handleSaveNew}
            disabled={!!loading}
            title="Keep both memories — save this as a new one"
          >
            {loading === "new"
              ? "Saving…"
              : "+ Save as new memory"}
          </button>
 
          <button
            style={S.btn("ghost")}
            onClick={handleCancel}
            disabled={!!loading}
            title="Discard this capture"
          >
            Cancel
          </button>
        </div>
 
        {/* ── Helper text ─────────────────────────────────── */}
        <div style={S.helper}>
          <strong>Update</strong> if this corrects or replaces the old fact.
          &nbsp;
          <strong>Save as new</strong> if both are true at different times.
        </div>
 
      </div>
    </div>
  );
}
 
/* ── Styles ─────────────────────────────────────────────────── */
const S = {
  overlay: {
    position: "fixed", inset: 0,
    background: "rgba(0,0,0,0.45)",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 9999, padding: "16px",
    animation: "fadeIn .15s ease",
  },
  modal: {
    background: "var(--color-background-primary, #fff)",
    border: "0.5px solid var(--color-border-tertiary, #E5E5E5)",
    borderRadius: "16px",
    padding: "24px",
    width: "100%", maxWidth: "600px",
    boxShadow: "0 12px 40px rgba(0,0,0,0.15)",
  },
  header: {
    display: "flex", gap: "12px",
    alignItems: "flex-start", marginBottom: "14px",
  },
  icon:     { fontSize: "22px", flexShrink: 0, marginTop: "2px" },
  title:    { fontSize: "16px", fontWeight: 600, marginBottom: "4px" },
  subtitle: {
    fontSize: "13px",
    color: "var(--color-text-secondary, #555)",
    lineHeight: 1.5,
  },
  badge: {
    display: "inline-block", fontSize: "11px", fontWeight: 600,
    padding: "3px 10px", borderRadius: "100px",
  },
  compareRow: {
    display: "flex", gap: "10px",
    alignItems: "stretch", marginBottom: "20px",
  },
  arrow: {
    fontSize: "20px", color: "#999",
    display: "flex", alignItems: "center", flexShrink: 0,
  },
  card: (type) => ({
    flex: 1, padding: "12px 14px", borderRadius: "10px",
    border: `1.5px solid ${type === "old" ? "#F09595" : "#5DCAA5"}`,
    background: type === "old" ? "#FCEBEB" : "#E1F5EE",
  }),
  cardLabel: (type) => ({
    fontSize: "10px", fontWeight: 600, textTransform: "uppercase",
    letterSpacing: ".06em", marginBottom: "6px",
    color: type === "old" ? "#791F1F" : "#085041",
  }),
  cardTitle: {
    fontSize: "13px", fontWeight: 600, marginBottom: "4px",
  },
  cardContent: {
    fontSize: "13px",
    color: "var(--color-text-primary, #111)",
    lineHeight: 1.6,
  },
  typoHint: {
    fontSize: "11px", color: "#534AB7",
    marginTop: "8px", fontStyle: "italic",
    padding: "4px 8px", background: "#EEEDFE",
    borderRadius: "6px", display: "inline-block",
  },
  actions: {
    display: "flex", gap: "8px",
    flexWrap: "wrap", marginBottom: "12px",
  },
  btn: (type) => ({
    fontSize: "13px", fontWeight: type === "primary" ? 600 : 400,
    padding: "9px 18px", borderRadius: "8px",
    cursor: "pointer", border: "none", transition: "opacity .15s",
    background:
      type === "primary"   ? "#534AB7"
      : type === "secondary" ? "#E1F5EE"
      : "transparent",
    color:
      type === "primary"   ? "#fff"
      : type === "secondary" ? "#085041"
      : "var(--color-text-secondary, #666)",
    outline: type === "ghost" ? "0.5px solid #E5E5E5" : "none",
  }),
  helper: {
    fontSize: "12px",
    color: "var(--color-text-tertiary, #999)",
    lineHeight: 1.5,
  },
};
