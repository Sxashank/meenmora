import React, { useState, useRef } from "react";
import { X, Plus, Sparkles, Globe, Mail, MessageSquare, Calendar, FileText, StickyNote, Mic, Image as ImageIcon } from "lucide-react";

const SOURCES = [
  { value: "Browser", icon: Globe, color: "#6366f1" },
  { value: "Email", icon: Mail, color: "#f59e0b" },
  { value: "Slack", icon: MessageSquare, color: "#10b981" },
  { value: "Calendar", icon: Calendar, color: "#f43f5e" },
  { value: "Docs", icon: FileText, color: "#8b5cf6" },
  { value: "Note", icon: StickyNote, color: "#71717a" },
];

export default function CaptureModal({ onClose, onSave, onUploadPdf, onTranscribe, onOcr, initialTitle = "", initialContent = "", initialUrl = "" }) {
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [source, setSource] = useState("Note");
  const [url, setUrl] = useState(initialUrl);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState([]);
  const [saving, setSaving] = useState(false);
  const [aiSuggested, setAiSuggested] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const addTag = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const newTag = tagInput.trim().replace(/^#/, "");
      if (newTag && !tags.includes(newTag)) {
        setTags([...tags, newTag]);
      }
      setTagInput("");
    }
  };

  const removeTag = (tag) => setTags(tags.filter((t) => t !== tag));

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    
    let finalTags = [...tags];
    const pendingTag = tagInput.trim().replace(/^#/, "");
    if (pendingTag && !finalTags.includes(pendingTag)) {
      finalTags.push(pendingTag);
    }

    const result = await onSave({ title, content, source, url: url || null, tags: finalTags });
    if (result?.ai_suggested) setAiSuggested(true);
    setSaving(false);
    onClose();
  };

  const handlePdfUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !onUploadPdf) return;
    setSaving(true);
    await onUploadPdf(file);
    setSaving(false);
    onClose();
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !onOcr) return;
    setSaving(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result;
      const text = await onOcr(base64);
      if (text) {
        setContent((prev) => prev + (prev ? "\n\n" : "") + text);
        if (!title) setTitle(`Image Capture: ${file.name}`);
      }
      setSaving(false);
    };
    reader.onerror = () => setSaving(false);
    reader.readAsDataURL(file);
  };

  const handleRecordToggle = async () => {
    if (isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorderRef.current = new MediaRecorder(stream);
        audioChunksRef.current = [];
        
        mediaRecorderRef.current.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        
        mediaRecorderRef.current.onstop = async () => {
          const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
          setSaving(true);
          const text = await onTranscribe(blob);
          if (text) {
            setContent((prev) => prev + (prev ? "\n\n" : "") + text);
            if (!title) setTitle("Voice Memo");
          }
          setSaving(false);
          stream.getTracks().forEach((track) => track.stop());
        };
        
        mediaRecorderRef.current.start();
        setIsRecording(true);
      } catch (err) {
        alert("Microphone access denied or unavailable.");
      }
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-content animate-fade" style={{ maxWidth: "560px" }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Plus size={18} style={{ color: "var(--accent-indigo)" }} />
            <h2 style={{ fontFamily: "var(--font-display)", margin: 0, fontSize: "1.2rem" }}>
              Capture Memory
            </h2>
            <div style={{ marginLeft: "1rem", display: "flex", gap: "0.5rem" }}>
              <input type="file" accept="application/pdf" id="pdf-upload" style={{ display: "none" }} onChange={handlePdfUpload} />
              <label htmlFor="pdf-upload" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.3rem", background: "var(--bg-elevated)", padding: "0.3rem 0.6rem", borderRadius: "6px", border: "1px dashed var(--accent-indigo)", color: "var(--accent-indigo)", fontSize: "0.75rem", transition: "all 0.2s" }} title="Upload PDF">
                <FileText size={14} /> <span className="hide-mobile">PDF</span>
              </label>

              <input type="file" accept="image/*" id="img-upload" style={{ display: "none" }} onChange={handleImageUpload} />
              <label htmlFor="img-upload" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.3rem", background: "var(--bg-elevated)", padding: "0.3rem 0.6rem", borderRadius: "6px", border: "1px dashed var(--accent-violet)", color: "var(--accent-violet)", fontSize: "0.75rem", transition: "all 0.2s" }} title="Extract Text from Image">
                <ImageIcon size={14} /> <span className="hide-mobile">Image</span>
              </label>

              <button 
                type="button" 
                onClick={handleRecordToggle}
                style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "0.3rem", background: isRecording ? "rgba(244, 63, 94, 0.15)" : "var(--bg-elevated)", padding: "0.3rem 0.6rem", borderRadius: "6px", border: isRecording ? "1px solid var(--accent-rose)" : "1px dashed var(--accent-emerald)", color: isRecording ? "var(--accent-rose)" : "var(--accent-emerald)", fontSize: "0.75rem", transition: "all 0.2s" }}
                title="Transcribe Voice Memo"
              >
                <Mic size={14} className={isRecording ? "animate-pulse" : ""} />
                <span className="hide-mobile">{isRecording ? "Stop" : "Voice"}</span>
              </button>
            </div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", display: "flex" }}>
            <X size={18} />
          </button>
        </div>

        {/* Title */}
        <div style={{ marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.4rem" }}>
            Title
          </label>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What is this about?"
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: "var(--bg-deep)",
              border: "1px solid var(--border-muted)",
              borderRadius: "10px",
              padding: "0.65rem 0.9rem",
              color: "var(--text-primary)",
              fontSize: "1rem",
              outline: "none",
              fontFamily: "var(--font-sans)",
              transition: "border-color 0.2s"
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--accent-indigo)")}
            onBlur={(e) => (e.target.style.borderColor = "var(--border-muted)")}
          />
        </div>

        {/* Content */}
        <div style={{ marginBottom: "1.5rem" }}>
          <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.4rem" }}>
            Content / Decision / Notes
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Paste text, a decision, a highlight, or anything you want to remember..."
            rows={5}
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: "var(--bg-deep)",
              border: "1px solid var(--border-muted)",
              borderRadius: "10px",
              padding: "0.65rem 0.9rem",
              color: "var(--text-primary)",
              fontSize: "0.95rem",
              outline: "none",
              fontFamily: "var(--font-mono)",
              resize: "vertical",
              transition: "border-color 0.2s"
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--accent-indigo)")}
            onBlur={(e) => (e.target.style.borderColor = "var(--border-muted)")}
          />
        </div>

        {/* Source Selector */}
        <div style={{ marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.4rem" }}>
            Source
          </label>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {SOURCES.map((s) => {
              const Icon = s.icon;
              return (
                <button
                  key={s.value}
                  onClick={() => setSource(s.value)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    background: source === s.value ? "var(--bg-elevated)" : "transparent",
                    border: `1px solid ${source === s.value ? s.color : "var(--border-muted)"}`,
                    color: source === s.value ? s.color : "var(--text-secondary)",
                    padding: "0.4rem 0.8rem",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    transition: "all 0.2s"
                  }}
                >
                  <Icon size={14} /> {s.value}
                </button>
              );
            })}
          </div>
        </div>

        {/* URL */}
        <div style={{ marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.4rem" }}>
            URL (optional)
          </label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://..."
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: "var(--bg-deep)",
              border: "1px solid var(--border-muted)",
              borderRadius: "10px",
              padding: "0.65rem 0.9rem",
              color: "var(--text-primary)",
              fontSize: "0.875rem",
              outline: "none",
              fontFamily: "var(--font-sans)",
              transition: "border-color 0.2s"
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--accent-indigo)")}
            onBlur={(e) => (e.target.style.borderColor = "var(--border-muted)")}
          />
        </div>

        {/* Tags */}
        <div style={{ marginBottom: "1.5rem" }}>
          <label style={{ fontSize: "0.75rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.4rem" }}>
            Tags
            <span style={{ marginLeft: "0.5rem", color: "var(--accent-violet)", fontSize: "0.65rem" }}>
              <Sparkles size={10} style={{ display: "inline", marginRight: "0.2rem" }} />
              AI will suggest tags if left empty
            </span>
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.5rem" }}>
            {tags.map((tag) => (
              <span
                key={tag}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.3rem",
                  background: "rgba(99, 102, 241, 0.1)",
                  border: "1px solid rgba(99, 102, 241, 0.3)",
                  color: "#4f46e5",
                  padding: "0.2rem 0.5rem",
                  borderRadius: "6px",
                  fontSize: "0.75rem"
                }}
              >
                #{tag}
                <button onClick={() => removeTag(tag)} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 0, display: "flex" }}>
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={addTag}
            placeholder="Type a tag and press Enter..."
            style={{
              width: "100%",
              boxSizing: "border-box",
              background: "var(--bg-deep)",
              border: "1px solid var(--border-muted)",
              borderRadius: "10px",
              padding: "0.6rem 0.9rem",
              color: "var(--text-primary)",
              fontSize: "0.875rem",
              outline: "none",
              fontFamily: "var(--font-sans)",
              transition: "border-color 0.2s"
            }}
            onFocus={(e) => (e.target.style.borderColor = "var(--accent-indigo)")}
            onBlur={(e) => (e.target.style.borderColor = "var(--border-muted)")}
          />
        </div>

        {/* Save Button */}
        <button
          className="btn-primary"
          onClick={handleSave}
          disabled={!title.trim() || !content.trim() || saving}
          style={{ width: "100%", justifyContent: "center", padding: "0.8rem", fontSize: "1rem" }}
        >
          {saving ? "Capturing..." : "Save to Memory"}
        </button>
      </div>
    </div>
  );
}
