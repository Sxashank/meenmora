import React, { useMemo } from "react";
import { TrendingUp, Hash, Zap, Database } from "lucide-react";

function BarChart({ data, maxVal }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: "4px", height: "80px" }}>
      {data.map((d, i) => (
        <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1, gap: "3px" }}>
          <div title={`${d.label}: ${d.value}`} style={{ width: "100%", background: d.value > 0 ? "var(--accent-indigo)" : "var(--border-muted)", borderRadius: "3px 3px 0 0", height: maxVal > 0 ? `${Math.max(4, (d.value / maxVal) * 72)}px` : "4px", transition: "height 0.3s", cursor: "pointer" }} />
          <span style={{ fontSize: "0.55rem", color: "var(--text-muted)", transform: "rotate(-30deg)", transformOrigin: "top right", whiteSpace: "nowrap" }}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function Analytics({ stats, memories }) {
  const tagData = useMemo(() => {
    if (!stats?.all_tags) return [];
    const tagCounts = {};
    (memories || []).forEach(m => (m.tags || []).forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
    return Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([tag, count]) => ({ label: `#${tag}`, value: count }));
  }, [memories, stats]);

  const dailyData = useMemo(() => {
    const days = [];
    const now = Date.now();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      days.push({ label: d.toLocaleDateString("en", { month: "short", day: "numeric" }).replace(",", ""), value: 0, dateStr: d.toISOString().slice(0, 10) });
    }
    (memories || []).forEach(m => {
      const d = m.created_at?.slice(0, 10);
      const slot = days.find(x => x.dateStr === d);
      if (slot) slot.value++;
    });
    return days;
  }, [memories]);

  const maxDaily = Math.max(...dailyData.map(d => d.value), 1);
  const maxTag = Math.max(...tagData.map(d => d.value), 1);

  const sourceData = useMemo(() => {
    const counts = {};
    (memories || []).forEach(m => { counts[m.source] = (counts[m.source] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [memories]);

  const total = memories?.length || 0;

  return (
    <div className="animate-fade" style={{ padding: "2rem 0" }}>
      <h2 style={{ fontFamily: "var(--font-sans)", fontWeight: 700, fontSize: "1.6rem", marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "0.6rem" }}>
        <TrendingUp size={22} style={{ color: "var(--accent-indigo)" }} /> Your Brain in Numbers
      </h2>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.5rem" }}>
        {/* Daily captures chart */}
        <div className="glass-panel" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--text-muted)", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <Database size={12} style={{ color: "var(--synapse-cyan)" }} /> Captures (Last 14 Days)
          </div>
          <BarChart data={dailyData} maxVal={maxDaily} />
        </div>

        {/* Top tags chart */}
        <div className="glass-panel" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--text-muted)", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <Hash size={12} style={{ color: "var(--synapse-violet)" }} /> Top Tags
          </div>
          <BarChart data={tagData} maxVal={maxTag} />
        </div>

        {/* Source breakdown */}
        <div className="glass-panel" style={{ padding: "1.5rem" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--text-muted)", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <Zap size={12} style={{ color: "var(--accent-amber)" }} /> Sources
          </div>
          {sourceData.map(([source, count]) => (
            <div key={source} style={{ marginBottom: "0.6rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginBottom: "0.25rem" }}>
                <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{source}</span>
                <span style={{ color: "var(--text-muted)" }}>{count} ({total > 0 ? Math.round((count / total) * 100) : 0}%)</span>
              </div>
              <div style={{ background: "var(--border-muted)", borderRadius: "4px", height: "6px", overflow: "hidden" }}>
                <div style={{ background: "linear-gradient(90deg, var(--accent-indigo), var(--synapse-violet))", width: `${total > 0 ? (count / total) * 100 : 0}%`, height: "100%", borderRadius: "4px", transition: "width 0.4s" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
