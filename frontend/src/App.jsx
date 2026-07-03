import React, { useState, useEffect, useCallback, useRef } from "react";
import "./index.css";
import Onboarding from "./components/Onboarding";
import ChatInterface from "./components/ChatInterface";
import CaptureModal from "./components/CaptureModal";
import MemoryCard from "./components/MemoryCard";
import KnowledgeGraph from "./components/KnowledgeGraph";
import ConflictModal from "./components/ConflictModal";
import DigestModal from "./components/DigestModal";
import InsightCard from "./components/InsightCard";
import Analytics from "./components/Analytics";
import {
  getMemories, captureMemory, deleteMemory, editMemory,
  searchMemories, getStats, getDigest, getGraph,
  saveApiKey, exportMemories, getMorningBriefing, uploadPdf,
  transcribeAudio, ocrImage, pinMemory, getInsights, exportBrain
} from "./utils/api";
import {
  Brain, Plus, Download, BarChart2, Settings,
  Flame, Hash, Database, Zap, Globe, Mail,
  MessageSquare, Calendar, FileText, StickyNote, X, Key,
  Sparkles, ShieldCheck, ArrowRight, Copy, Terminal, Check
} from "lucide-react";

const SOURCE_ICONS = {
  Browser: Globe, Email: Mail, Slack: MessageSquare,
  Calendar: Calendar, Docs: FileText, Note: StickyNote,
};

const SAMPLE_CAPTURES = [
  { title: "How Stripe built its payments infrastructure", content: "The key insight was treating every bank as an API endpoint. Stripe's revenue grew 600% after abstracting payment rails into a single API. Founded by the Collison brothers in 2010.", source: "Browser", url: "https://stripe.com", tags: ["payments", "infrastructure", "stripe"] },
  { title: "Q3 hiring plan — backend team", content: "We agreed to hire 2 backend engineers by August. Budget signed off by Sarah. The engineers should have experience in Rust or Go. Target: $90-110k salary range.", source: "Email", tags: ["hiring", "Q3", "team"] },
  { title: "Weekly team standup — June 2025", content: "Rahul to send UI designs to client by Friday. Internship deadline is Friday as well. 12 ML papers were reviewed this week. Resume update pending.", source: "Slack", tags: ["standup", "tasks", "Rahul"] },
  { title: "Vendor decision — Paddle vs Stripe", content: "Stripe's fee increase probably not worth switching for under $500K ARR. Paddle worth revisiting at Series A. Demo with Paddle booked for July 12th.", source: "Note", tags: ["vendor", "payments", "decision"] },
];

export default function App() {
  const [view, setView] = useState("hub"); // 'hub' (landing) or 'memory' (workspace)
  const [isZooming, setIsZooming] = useState(false);
  const [onboarded, setOnboarded] = useState(() => localStorage.getItem("mnemora_onboarded") === "true");
  const [memories, setMemories] = useState([]);
  const [stats, setStats] = useState(null);
  const [graphData, setGraphData] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showCapture, setShowCapture] = useState(false);
  const [showDigest, setShowDigest] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGraph, setShowGraph] = useState(true);
  const [captureInitTitle, setCaptureInitTitle] = useState("");
  const [captureInitContent, setCaptureInitContent] = useState("");
  const [captureInitUrl, setCaptureInitUrl] = useState("");
  const [digestData, setDigestData] = useState(null);
  const [activeSource, setActiveSource] = useState(null);
  const [activeTag, setActiveTag] = useState(null);
  const [apiKey, setApiKey] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [backendOnline, setBackendOnline] = useState(false);
  // Conflict Resolution state
  const [pendingConflict, setPendingConflict] = useState(null);
  const [pendingDraftId, setPendingDraftId] = useState(null);
  const [backendError, setBackendError] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [morningBriefing, setMorningBriefing] = useState(null);
  const [showBriefing, setShowBriefing] = useState(true);
  const [finetuneToast, setFinetuneToast] = useState(null);
  const [saveToast, setSaveToast] = useState(null);
  const [activeView, setActiveView] = useState("memory"); // 'memory' | 'analytics'
  const [insights, setInsights] = useState(null);
  const previousCaptureCount = useRef(0);
  const searchInputRef = useRef(null);

  // ── Backend Health & Load
  const loadAll = useCallback(() => {
    console.log("loadAll CALLED!");
    
    // Fetch memories independently
    getMemories(activeSource, activeTag)
      .then(mems => {
        console.log("mems done:", mems.length);
        setMemories(mems);
        setBackendOnline(true);
        setBackendError(false);
      })
      .catch(err => {
        console.error("loadAll mems rejected:", err);
        setBackendError(true);
        setBackendOnline(false);
      });

    // Fetch stats independently
    getStats()
      .then(st => {
        if (previousCaptureCount.current > 0 && st.total_captures > previousCaptureCount.current) {
          if (st.total_captures % 20 === 0) {
            setFinetuneToast(`Model retrained on ${st.total_captures} memories — search accuracy improved.`);
            setTimeout(() => setFinetuneToast(null), 5000);
          }
        }
        previousCaptureCount.current = st.total_captures;
        setStats(st);
      })
      .catch(() => {});

    // Fetch graph independently
    getGraph()
      .then(gr => setGraphData(gr))
      .catch(() => {});

    // Fetch morning briefing independently
    getMorningBriefing(apiKey)
      .then(br => setMorningBriefing(br))
      .catch(() => {});

    // Fetch insights
    getInsights(apiKey)
      .then(ins => setInsights(ins))
      .catch(() => {});
      
  }, [activeSource, activeTag, apiKey]);

  useEffect(() => {
    loadAll();
    const interval = setInterval(() => {
      loadAll();
    }, 15000);
    return () => clearInterval(interval);
  }, [loadAll]);

  // ── PWA Mobile Share Target
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "share" || params.get("share_text") || params.get("text") || params.get("url")) {
      const sharedTitle = params.get("title") || "Shared from Mobile";
      const sharedText = params.get("text") || params.get("share_text") || "";
      const sharedUrl = params.get("url") || "";
      
      setView("memory");
      setCaptureInitTitle(sharedTitle);
      setCaptureInitContent(sharedText);
      setCaptureInitUrl(sharedUrl);
      setShowCapture(true);
      
      // Clean up URL so it doesn't re-trigger on refresh
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // ── Keyboard Shortcuts
  useEffect(() => {
    const handler = (e) => {
      const meta = e.ctrlKey || e.metaKey;
      if (meta && e.key === "k") {
        e.preventDefault();
        setView("memory");
        setTimeout(() => {
          document.getElementById("spotlight-search")?.focus();
        }, 50);
      }
      if (meta && e.key === "n") {
        e.preventDefault();
        setView("memory");
        setShowCapture(true);
      }
      if (e.key === "Escape") {
        setShowCapture(false);
        setShowDigest(false);
        setShowSettings(false);
        setChatHistory([]);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // ── Onboarding Complete — seed sample captures
  const handleOnboardingComplete = async () => {
    if (backendOnline) {
      for (const sample of SAMPLE_CAPTURES) {
        try { await captureMemory(sample, apiKey || null); } catch {}
      }
    }
    localStorage.setItem("mnemora_onboarded", "true");
    setOnboarded(true);
    await loadAll();
  };

  // ⚡ Capture Save
  const handleSave = async (data) => {
    try {
      const result = await captureMemory(data, apiKey || null);
      
      if (result && result.status === "conflict") {
        setPendingConflict(result.conflict);
        setPendingDraftId(result.draft_id);
        return; // wait for user to resolve
      }
      
      if (result && (result.id || result.status === "saved")) {
        await loadAll();
        setShowCapture(false);
        setSaveToast("Memory captured successfully!");
        setTimeout(() => setSaveToast(null), 3000);
        return result;
      }
      
      // Legacy code for unexpected success without id/status?
      await loadAll();
      setShowCapture(false);
      return result;
    } catch (err) {
      alert("Backend offline. Start your FastAPI server: uvicorn main:app --reload");
      return null;
    }
  };

  // 📁 Upload PDF
  const handleUploadPdf = async (file) => {
    try {
      setSaveToast("Parsing PDF... this may take a moment");
      const result = await uploadPdf(file, apiKey || null);
      await loadAll();
      setSaveToast(`PDF ingested! ${result.chunks_saved} chunks saved.`);
      setTimeout(() => setSaveToast(null), 3000);
      return result;
    } catch (err) {
      alert("Failed to upload PDF. Is backend running?");
      return null;
    }
  };

  // 🎤 Transcribe Audio
  const handleTranscribe = async (blob) => {
    try {
      setSaveToast("Transcribing audio...");
      const result = await transcribeAudio(blob, apiKey || null);
      setSaveToast(null);
      return result.text;
    } catch (err) {
      alert("Failed to transcribe audio. Ensure backend & API key are valid.");
      setSaveToast(null);
      return null;
    }
  };

  // 📷 OCR Image
  const handleOcr = async (base64) => {
    try {
      setSaveToast("Extracting text from image...");
      const result = await ocrImage(base64, apiKey || null);
      setSaveToast(null);
      return result.text;
    } catch (err) {
      alert("Failed to extract text. Ensure backend & API key are valid.");
      setSaveToast(null);
      return null;
    }
  };

  // ── Send Chat Message
  const handleSendMessage = async (query) => {
    setLoading(true);
    // Add user message immediately
    const userMsg = { role: "user", content: query };
    const currentHistory = [...chatHistory, userMsg];
    setChatHistory(currentHistory);

    try {
      const result = await searchMemories(query, currentHistory, apiKey || null);
      setChatHistory((prev) => [
        ...prev,
        {
          role: "assistant",
          content: result.answer,
          sources: result.sources || [],
          also_found: result.also_found || [],
          results: result.results || [], // for keyword fallback
          confidence: result.confidence
        }
      ]);
    } catch (err) {
      const msg = err?.message || "";
      let errorAnswer = `Search encountered an error: ${msg}. Try clearing your API key in Settings.`;
      if (msg.includes("Failed to fetch") || msg.includes("NetworkError")) {
        errorAnswer = "Cannot reach the backend server. Make sure uvicorn is running on port 8000.";
      }
      setChatHistory((prev) => [
        ...prev,
        {
          role: "assistant",
          content: errorAnswer,
          confidence: "low"
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  // ── Delete
  const handleDelete = async (id) => {
    try {
      await deleteMemory(id);
      setMemories(memories.filter((m) => m.id !== id));
      await loadAll();
    } catch {}
  };

  // ── Pin Toggle
  const handlePin = async (id) => {
    try {
      await pinMemory(id);
      await loadAll();
    } catch (e) { console.error(e); }
  };

  // ── Edit
  const handleEdit = async (id, data) => {
    try {
      await editMemory(id, data);
      await loadAll();
    } catch (e) {
      console.error(e);
    }
  };

  const handleLaunch = () => {
    setView("memory");
  };

  // ── Digest
  const openDigest = async () => {
    try {
      const d = await getDigest();
      setDigestData(d);
      setShowDigest(true);
    } catch {}
  };

  // ── Jump to card
  const jumpToMemory = (id) => {
    const el = document.getElementById(`memory-card-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.style.border = "1px solid var(--accent-violet)";
      setTimeout(() => { el.style.border = ""; }, 2000);
    }
  };

  // ── Save API Key
  const handleSaveKey = async () => {
    const key = apiKeyInput.trim();
    if (!key) return;
    setApiKey(key);
    if (backendOnline) { try { await saveApiKey(key); } catch {} }
    setApiKeyInput("");
    setShowSettings(false);
  };

  const copyCodeToClipboard = () => {
    const code = `import synapse_os as core\n\n# Initialize high-density neural manifold\nconst node = core.Initialize({\n    identity: "JD_CORE_ROOT",\n    security_layer: "quantum_enc",\n    coherence_threshold: 0.98\n})\n\nawait node.synchronize()\n# System operational: 24ms latency detected`;
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  };

  const allTags = stats?.all_tags || [];
  const sources = Object.keys(SOURCE_ICONS);

  return (
    <div style={{ position: "relative", minHeight: "100vh", overflowX: "hidden" }}>
      {finetuneToast && (
        <div style={{ position: "fixed", bottom: "2rem", left: "50%", transform: "translateX(-50%)", background: "var(--synapse-emerald)", color: "white", padding: "0.75rem 1.5rem", borderRadius: "9999px", zIndex: 100, boxShadow: "0 4px 12px rgba(16, 185, 129, 0.3)", fontWeight: 500, fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.5rem", animation: "fadeIn 0.3s ease" }}>
          <Sparkles size={16} /> {finetuneToast}
        </div>
      )}
      {saveToast && (
        <div style={{ position: "fixed", bottom: "5rem", left: "50%", transform: "translateX(-50%)", background: "var(--accent-indigo)", color: "white", padding: "0.75rem 1.5rem", borderRadius: "9999px", zIndex: 100, boxShadow: "0 4px 12px rgba(99, 102, 241, 0.3)", fontWeight: 500, fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "0.5rem", animation: "fadeIn 0.3s ease" }}>
          <Sparkles size={16} /> {saveToast}
        </div>
      )}

      {/* Fixed Navigation Pill - Only visible in Memory view */}
      {view === "memory" && (
        <nav className="fixed-nav">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }} onClick={() => setView("hub")} className="cursor-pointer">
            <div style={{ width: "14px", height: "14px", borderRadius: "50%", background: "var(--text-primary)" }}></div>
            <span style={{ fontFamily: "var(--font-sans)", fontWeight: 700, fontSize: "1.2rem", letterSpacing: "-0.02em", color: "var(--text-primary)" }}>Meenmora</span>
          </div>
          <div className="nav-links">
            <button onClick={() => setView("hub")} className={`nav-link ${view === "hub" ? "active" : ""}`}>Hub</button>
            <button onClick={() => { setView("memory"); setActiveView("memory"); }} className={`nav-link ${view === "memory" && activeView === "memory" ? "active" : ""}`}>Memory</button>
            <button onClick={() => { setView("memory"); setActiveView("analytics"); }} className={`nav-link ${activeView === "analytics" ? "active" : ""}`}>Analytics</button>
            <button onClick={() => { setView("memory"); setShowSettings(true); }} className="nav-link">Status</button>
          </div>
          <button
            onClick={() => {
              setView("memory");
              if (!onboarded) setOnboarded(false);
            }}
            className="btn-primary"
            style={{ fontSize: "11px", padding: "0.4rem 1.1rem" }}
          >
            Initialize
          </button>
        </nav>
      )}

      {/* RENDER VIEW: HUB (LANDING) */}
      {view === "hub" && (
        <div style={{ position: "relative", zIndex: 10 }}>
          {/* Hero Section */}
          <section className="stagger-entry" style={{ paddingTop: "11rem", paddingBottom: "6rem", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", paddingLeft: "1.5rem", paddingRight: "1.5rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "2rem" }}>
              <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--synapse-emerald)" }}></div>
              <span style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--synapse-emerald)" }}>
                {backendOnline ? "Neural Core Active" : "Neural Offline"}
              </span>
            </div>
            <h1 style={{ fontFamily: "var(--font-sans)", fontSize: "clamp(4rem, 8vw, 7rem)", lineHeight: "1.1", letterSpacing: "-0.03em", marginBottom: "2rem", fontWeight: 700, color: "var(--synapse-violet)" }}>
              Meenmora
            </h1>
            <p style={{ maxWidth: "42rem", fontSize: "1.15rem", color: "var(--text-secondary)", fontWeight: 400, lineHeight: 1.6, marginBottom: "3rem" }}>
              Meenmora is a modular local-first memory layer designed for high-density knowledge storage, vector-semantic search, and real-time conceptual graph synthesis.
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: "2rem", flexWrap: "wrap", justifyContent: "center" }}>
              <button
                onClick={handleLaunch}
                className="btn-primary"
                style={{ padding: "1rem 2.5rem", fontSize: "0.95rem", borderRadius: "8px" }}
              >
                Launch Workspace
              </button>
              <button
                onClick={() => setView("docs")}
                className="nav-link"
                style={{ background: "none", border: "none", textDecoration: "none", fontSize: "0.9rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}
              >
                Read Documentation <ArrowRight size={16} />
              </button>
            </div>
          </section>

          {/* Feature Grid */}
          <section style={{ maxWidth: "1200px", margin: "0 auto", padding: "4rem 2rem 8rem 2rem" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "2rem", marginBottom: "6rem" }}>
              <div className="feature-card" style={{ padding: "2.5rem", borderRadius: "8px", border: "1px solid var(--border-muted)", background: "#ffffff" }}>
                <div style={{ width: "3rem", height: "3rem", borderRadius: "8px", background: "#f3f4f6", border: "1px solid var(--border-muted)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "2rem" }}>
                  <Sparkles size={24} style={{ color: "var(--synapse-violet)" }} />
                </div>
                <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "1.2rem", fontWeight: 600, marginBottom: "1rem" }}>Neural Synthesis</h3>
                <p style={{ color: "var(--text-secondary)", lineHeight: 1.6, fontWeight: 400 }}>
                  Consolidates facts, tags and associations in your SQLite & LanceDB database. Employs SBERT fine-tuning to align with your personal context automatically.
                </p>
              </div>

              <div className="feature-card" style={{ padding: "2.5rem", borderRadius: "8px", border: "1px solid var(--border-muted)", background: "#ffffff" }}>
                <div style={{ width: "3rem", height: "3rem", borderRadius: "8px", background: "#f3f4f6", border: "1px solid var(--border-muted)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "2rem" }}>
                  <Database size={24} style={{ color: "var(--text-primary)" }} />
                </div>
                <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "1.2rem", fontWeight: 600, marginBottom: "1rem" }}>Local Semantic Memory</h3>
                <p style={{ color: "var(--text-secondary)", lineHeight: 1.6, fontWeight: 400 }}>
                  Retrieval-augmented generation leveraging your local sentence-transformers, rendering sub-millisecond query search and contextual summaries.
                </p>
              </div>

              <div className="feature-card" style={{ padding: "2.5rem", borderRadius: "8px", border: "1px solid var(--border-muted)", background: "#ffffff" }}>
                <div style={{ width: "3rem", height: "3rem", borderRadius: "8px", background: "#f3f4f6", border: "1px solid var(--border-muted)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "2rem" }}>
                  <ShieldCheck size={24} style={{ color: "var(--text-primary)" }} />
                </div>
                <h3 style={{ fontFamily: "var(--font-sans)", fontSize: "1.2rem", fontWeight: 600, marginBottom: "1rem" }}>Encrypted Sovereign Core</h3>
                <p style={{ color: "var(--text-secondary)", lineHeight: 1.6, fontWeight: 400 }}>
                  Privacy-first execution. Your captures never leave your machine except when calling OpenAI API (optional). All ML pipelines run entirely locally.
                </p>
              </div>
            </div>

            {/* Code Integration Block */}
            <div className="glass-panel" style={{ width: "100%", borderRadius: "12px", overflow: "hidden" }}>
              <div style={{ height: "3rem", background: "#f9fafb", borderBottom: "1px solid var(--border-muted)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 1.5rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <div style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#ef4444" }}></div>
                  <div style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#f59e0b" }}></div>
                  <div style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#10b981" }}></div>
                  <span style={{ marginLeft: "1rem", fontFamily: "var(--font-mono)", fontSize: "10px", color: "var(--text-muted)", letterSpacing: "0.1em" }}>
                    neural_core_init.py
                  </span>
                </div>
                <button
                  onClick={copyCodeToClipboard}
                  style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", transition: "color 0.2s" }}
                  onMouseEnter={(e) => e.currentTarget.style.color = "var(--text-primary)"}
                  onMouseLeave={(e) => e.currentTarget.style.color = "var(--text-muted)"}
                  title="Copy code"
                >
                  {copiedCode ? <Check size={16} style={{ color: "var(--synapse-emerald)" }} /> : <Copy size={16} />}
                </button>
              </div>
              <div style={{ padding: "2.5rem", fontFamily: "var(--font-mono)", fontSize: "0.85rem", lineHeight: 1.7, background: "#ffffff" }}>
                <pre style={{ margin: 0, overflowX: "auto" }}>
                  <code style={{ color: "var(--text-secondary)" }}>
                    <span style={{ color: "var(--synapse-violet)" }}>import</span> meenmora_core <span style={{ color: "var(--synapse-violet)" }}>as</span> core<br /><br />
                    <span style={{ color: "var(--text-muted)" }}># Initialize high-density neural manifold</span><br />
                    <span style={{ color: "var(--synapse-violet)" }}>const</span> node = core.<span style={{ color: "var(--synapse-cyan)" }}>Initialize</span>&#40;&#123;<br />
                    &nbsp;&nbsp;&nbsp;&nbsp;identity: <span style={{ color: "var(--synapse-emerald)" }}>"MEENMORA_LOCAL_ROOT"</span>,<br />
                    &nbsp;&nbsp;&nbsp;&nbsp;security_layer: <span style={{ color: "var(--synapse-emerald)" }}>"sovereign_privacy"</span>,<br />
                    &nbsp;&nbsp;&nbsp;&nbsp;coherence_threshold: <span style={{ color: "var(--synapse-cyan)" }}>0.95</span><br />
                    &#125;&#41;<br /><br />
                    <span style={{ color: "var(--synapse-violet)" }}>await</span> node.<span style={{ color: "var(--synapse-cyan)" }}>synchronize</span>&#40;&#41;<br />
                    <span style={{ color: "var(--text-muted)" }}># System operational: SBERT vector engine running locally</span>
                  </code>
                </pre>
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer style={{ background: "#ffffff", borderTop: "1px solid var(--border-muted)", padding: "4rem 2rem 3rem 2rem" }}>
            <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "3rem", marginBottom: "4rem" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.5rem" }}>
                    <div style={{ width: "16px", height: "16px", borderRadius: "50%", background: "var(--synapse-violet)" }}></div>
                    <span style={{ fontFamily: "var(--font-sans)", fontWeight: 700, fontSize: "1.5rem", color: "var(--text-primary)" }}>Meenmora</span>
                  </div>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", lineHeight: 1.6 }}>
                    Architectural memory engine built to scale human context locally. Evolve your mind with privacy.
                  </p>
                </div>
                <div>
                  <h4 style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-primary)", marginBottom: "1.25rem" }}>System</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.85rem" }}>
                    <button onClick={() => setView("memory")} className="nav-link" style={{ textAlign: "left", padding: 0 }}>Command Hub</button>
                    <button onClick={() => setView("memory")} className="nav-link" style={{ textAlign: "left", padding: 0 }}>Neural Memory</button>
                    <button onClick={() => { setView("memory"); setShowSettings(true); }} className="nav-link" style={{ textAlign: "left", padding: 0 }}>Network Status</button>
                  </div>
                </div>
                <div>
                  <h4 style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-primary)", marginBottom: "1.25rem" }}>Resources</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.85rem" }}>
                    <a href="#" className="nav-link" style={{ textDecoration: "none" }}>Architecture Specs</a>
                    <a href="#" className="nav-link" style={{ textDecoration: "none" }}>FastAPI Spec</a>
                    <a href="#" className="nav-link" style={{ textDecoration: "none" }}>LanceDB Config</a>
                  </div>
                </div>
                <div>
                  <h4 style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-primary)", marginBottom: "1.25rem" }}>Security</h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.85rem" }}>
                    <a href="#" className="nav-link" style={{ textDecoration: "none" }}>Local Data Policy</a>
                    <a href="#" className="nav-link" style={{ textDecoration: "none" }}>Model Verification</a>
                    <a href="#" className="nav-link" style={{ textDecoration: "none" }}>Zero-Knowledge</a>
                  </div>
                </div>
              </div>
              <div style={{ borderTop: "1px solid var(--border-muted)", paddingTop: "2rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>© 2026 Meenmora Neural Systems. Sovereign AI Memory.</span>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--synapse-emerald)", boxShadow: "0 0 10px rgba(16, 185, 129, 0.2)" }}></div>
                  <span style={{ fontSize: "9px", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)" }}>All Modules Online</span>
                </div>
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* RENDER VIEW: DOCS */}
      {view === "docs" && (
        <div style={{ position: "relative", zIndex: 10, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }} className="animate-fade">
          <div className="glass-panel" style={{ padding: "4rem", borderRadius: "2rem", textAlign: "center", maxWidth: "600px" }}>
            <h1 style={{ fontFamily: "var(--font-display)", fontSize: "3rem", marginBottom: "1rem" }}>What does this app do?</h1>
            <p style={{ color: "var(--text-secondary)", fontSize: "1.2rem", marginBottom: "3rem", lineHeight: 1.6 }}>
              It is under progress...
            </p>
            <button
              onClick={() => setView("hub")}
              className="btn-primary"
              style={{ padding: "1rem 2rem", fontSize: "1rem" }}
            >
              Go back to Home
            </button>
          </div>
        </div>
      )}

      {/* RENDER VIEW: MEMORY (WORKSPACE DASHBOARD) */}
      {view === "memory" && (
        <div className="app-container animate-fade">
          {/* If not onboarded, intercept and render onboarding inside workspace */}
          {!onboarded ? (
            <Onboarding onComplete={handleOnboardingComplete} />
          ) : (
            <>
              {/* Workspace Header Panel */}
              {morningBriefing && showBriefing && (
                <div style={{ background: "#ffffff", border: "1px solid var(--border-muted)", padding: "1.5rem", borderRadius: "8px", marginBottom: "2rem", display: "flex", gap: "1rem", alignItems: "flex-start", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                  <Sparkles size={24} style={{ color: "var(--synapse-violet)", flexShrink: 0, marginTop: "0.2rem" }} />
                  <div style={{ flex: 1 }}>
                    <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "1rem", color: "var(--text-primary)" }}>Morning Briefing</h3>
                    <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                      {typeof morningBriefing.briefing === "string" ? morningBriefing.briefing : JSON.stringify(morningBriefing.briefing)}
                    </p>
                  </div>
                  <button onClick={() => setShowBriefing(false)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "0.5rem" }}>
                    <X size={16} />
                  </button>
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "3rem", flexWrap: "wrap", gap: "1rem" }}>
                <div>
                  <h1 style={{ margin: 0, fontFamily: "var(--font-sans)", fontSize: "2.5rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
                    Command Manifold
                  </h1>
                  <p style={{ margin: "0.5rem 0 0 0", color: "var(--text-secondary)", fontSize: "0.95rem" }}>
                    Retrieve, search and visualize your local vector space.
                  </p>
                </div>
                <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
                  {backendError && (
                    <span style={{ fontSize: "0.75rem", color: "var(--accent-amber)", border: "1px solid var(--accent-amber)", padding: "0.3rem 0.75rem", borderRadius: "9999px" }}>
                      ⚠ Backend Offline
                    </span>
                  )}
                  {backendOnline && (
                    <span style={{ fontSize: "0.75rem", color: "var(--accent-emerald)", border: "1px solid var(--accent-emerald)", padding: "0.3rem 0.75rem", borderRadius: "9999px" }}>
                      ✓ AI Engine Live
                    </span>
                  )}
                  <button onClick={openDigest} className="filter-chip">
                    <BarChart2 size={14} /> Digest
                  </button>
                  <button onClick={() => exportBrain("json")} className="filter-chip">
                    <Download size={14} /> JSON
                  </button>
                  <button onClick={() => exportBrain("md")} className="filter-chip">
                    <Download size={14} /> Markdown
                  </button>
                  <button onClick={() => setShowSettings(true)} className="filter-chip">
                    <Settings size={14} /> Settings
                  </button>
                  <button onClick={() => { setShowCapture(true); setCaptureInitTitle(""); }} className="btn-primary">
                    <Plus size={16} /> Capture
                  </button>
                </div>
              </div>

              {/* Stats Bar */}
              {stats && (
                <div className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-val">{stats.total_captures}</div>
                    <div className="stat-lbl"><Database size={12} style={{ color: "var(--synapse-cyan)" }} />Total Memories</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val">{stats.captures_this_week}</div>
                    <div className="stat-lbl"><Zap size={12} style={{ color: "var(--synapse-violet)" }} />This Week</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: stats.streak > 0 ? "var(--accent-amber)" : undefined }}>
                      {stats.streak > 0 ? `🔥 ${stats.streak}` : "0"}
                    </div>
                    <div className="stat-lbl"><Flame size={12} />Day Streak</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val">{stats.unique_tags_count}</div>
                    <div className="stat-lbl"><Hash size={12} style={{ color: "var(--synapse-cyan)" }} />Unique Tags</div>
                  </div>
                </div>
              )}

              {/* Insight Card — Proactive AI */}
              {insights?.insight && activeView === "memory" && (
                <InsightCard
                  insight={insights.insight}
                  topTag={insights.top_tag}
                  tagCounts={insights.tag_counts}
                  onSearch={(q) => { handleSendMessage(q); }}
                />
              )}

              {/* Knowledge Graph Rendering - Moved to Top */}
              {graphData && graphData.nodes?.length > 0 && showGraph && (
                <div style={{ marginBottom: "3rem" }}>
                  <KnowledgeGraph
                    graphData={graphData}
                    onNodeClick={(nodeName) => setActiveTag(nodeName)}
                  />
                </div>
              )}

              {/* Chat Interface Component */}
              <ChatInterface
                onSendMessage={handleSendMessage}
                chatHistory={chatHistory}
                loading={loading}
                onJumpToMemory={jumpToMemory}
              />

              {/* Source Filters */}
              <div className="filters-row" style={{ marginTop: "2rem" }}>
                <button className={`filter-chip ${!activeSource ? "active" : ""}`} onClick={() => setActiveSource(null)}>
                  All Sources
                </button>
                {sources.map((s) => {
                  const Icon = SOURCE_ICONS[s];
                  return (
                    <button
                      key={s}
                      className={`filter-chip ${activeSource === s ? "active" : ""}`}
                      onClick={() => setActiveSource(activeSource === s ? null : s)}
                    >
                      <Icon size={13} /> {s}
                    </button>
                  );
                })}
              </div>


              {/* Tag Cloud */}
              {allTags.length > 0 && (
                <div className="tags-row">
                  {allTags.map((tag) => (
                    <button
                      key={tag}
                      className={`tag-pill ${activeTag === tag ? "active" : ""}`}
                      onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}

              {/* Memories Feed */}
              {activeView === "analytics" ? (
                <Analytics stats={stats} memories={memories} />
              ) : memories.length === 0 ? (
                <div style={{ textAlign: "center", padding: "5rem 0", color: "var(--text-muted)" }} className="glass-panel">
                  <Brain size={48} style={{ marginBottom: "1.5rem", opacity: 0.3, color: "var(--synapse-violet)", margin: "0 auto" }} />
                  <h3 style={{ fontSize: "1.25rem", color: "var(--text-primary)", marginBottom: "0.5rem" }}>No memories indexed</h3>
                  <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginBottom: "2rem", maxWidth: "24rem", margin: "0 auto 2rem auto" }}>
                    Start capturing browser research, emails, slack communications or daily notes to seed your memory graph.
                  </p>
                  <button
                    className="btn-primary"
                    onClick={() => { setShowCapture(true); setCaptureInitTitle(""); }}
                  >
                    <Plus size={16} /> Add Your First Capture
                  </button>
                </div>
              ) : (
                <div className="memories-grid">
                  {memories.map((m) => (
                    <MemoryCard
                      key={m.id}
                      memory={m}
                      onDelete={handleDelete}
                      onEdit={handleEdit}
                      onPin={handlePin}
                      onTagClick={(tag) => setActiveTag(activeTag === tag ? null : tag)}
                      onJumpToMemory={jumpToMemory}
                    />
                  ))}
                </div>
              )}


              {/* Floating Action + Button */}
              <button
                onClick={() => { setShowCapture(true); setCaptureInitTitle(""); }}
                style={{
                  position: "fixed",
                  bottom: "2.5rem",
                  right: "2.5rem",
                  width: "56px",
                  height: "56px",
                  borderRadius: "50%",
                  background: "#ffffff",
                  border: "none",
                  color: "#030303",
                  fontSize: "1.5rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 10px 30px rgba(255,255,255,0.15)",
                  transition: "transform 0.2s, box-shadow 0.2s",
                  zIndex: 50,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.1)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = "scale(1)"; }}
              >
                <Plus size={24} />
              </button>

              {/* Keyboard Shortcut Indicator */}
              <div style={{ position: "fixed", bottom: "1.5rem", left: "50%", transform: "translateX(-50%)", display: "flex", gap: "0.75rem", opacity: 0.3, fontSize: "0.75rem", color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                <span>Ctrl+K search</span>
                <span>·</span>
                <span>Ctrl+N capture</span>
                <span>·</span>
                <span>Esc close</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Modals */}
      {showCapture && (
        <CaptureModal
          onClose={() => setShowCapture(false)}
          onSave={handleSave}
          onUploadPdf={handleUploadPdf}
          onTranscribe={handleTranscribe}
          onOcr={handleOcr}
          initialTitle={captureInitTitle}
          initialContent={captureInitContent}
          initialUrl={captureInitUrl}
        />
      )}
      {showDigest && <DigestModal digest={digestData} onClose={() => setShowDigest(false)} />}

      {/* Settings Modal */}
      {showSettings && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowSettings(false)}>
          <div className="modal-content animate-fade" style={{ maxWidth: "480px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: "2rem", margin: 0, fontWeight: "normal" }}>⌘ Settings</h2>
              <button onClick={() => setShowSettings(false)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}><X size={18} /></button>
            </div>
            <div style={{ marginBottom: "1.5rem" }}>
              <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.5rem" }}>
                OpenAI API Key
              </label>
              <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "0.75rem", lineHeight: 1.5 }}>
                Required for advanced AI synthesis, morning briefings, auto-tagging, and cited semantic answers. Your key is stored locally on this machine.
              </p>
              <input
                type="password"
                placeholder={apiKey ? "sk-•••••••••••• (key saved)" : "sk-..."}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                style={{
                  width: "100%", boxSizing: "border-box",
                  background: "#f9fafb", border: "1px solid var(--border-muted)",
                  borderRadius: "6px", padding: "0.65rem 0.9rem",
                  color: "var(--text-primary)", fontSize: "0.9rem",
                  outline: "none", fontFamily: "var(--font-sans)"
                }}
              />
            </div>
            <div style={{ display: "flex", gap: "0.75rem" }}>
              <button className="btn-primary" onClick={handleSaveKey} style={{ flex: 1, justifyContent: "center" }}>
                Save Key
              </button>
              {apiKey && (
                <button
                  className="filter-chip"
                  onClick={() => { setApiKey(""); if(backendOnline) { saveApiKey(""); } setShowSettings(false); }}
                >
                  Clear Key
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConflictModal
        conflict={pendingConflict}
        draftId={pendingDraftId}
        onResolve={(action, id) => {
          setPendingConflict(null);
          setPendingDraftId(null);
          if (action === "updated") {
            setSaveToast("Memory updated ✓");
            setTimeout(() => setSaveToast(null), 3000);
            loadAll();
          } else if (action === "saved") {
            setSaveToast("Memory saved ✓");
            setTimeout(() => setSaveToast(null), 3000);
            loadAll();
          }
          setShowCapture(false);
        }}
      />
    </div>
  );
}
