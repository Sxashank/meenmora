import React, { useState } from "react";
import { Download } from "lucide-react";

export default function Onboarding({ onComplete }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");

  const handleNext = () => {
    if (step === 1 && name.trim()) {
      localStorage.setItem("mnemora_user_name", name.trim());
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    } else if (step === 3) {
      onComplete([]);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content onboarding-card animate-fade">
        {step === 1 && (
          <div>
            <h2 style={{ fontFamily: "var(--font-display)", marginBottom: "1rem" }}>
              Welcome to Meenmora 👋
            </h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: "2rem" }}>
              Your private, local-first AI memory layer. Let's get started.
            </p>
            <h3 style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>
              What should I call you?
            </h3>
            <div style={{ marginBottom: "2rem" }}>
              <input
                autoFocus
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name..."
                style={{
                  width: "100%",
                  padding: "0.8rem 1rem",
                  fontSize: "1rem",
                  borderRadius: "10px",
                  border: "1px solid var(--border-muted)",
                  background: "var(--bg-deep)",
                  color: "var(--text-primary)",
                  outline: "none"
                }}
              />
            </div>
            <button
              className="btn-primary"
              disabled={!name.trim()}
              onClick={handleNext}
              style={{ width: "100%", justifyContent: "center" }}
            >
              Continue
            </button>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 style={{ fontFamily: "var(--font-display)", marginBottom: "1rem" }}>
              Passive Capture 📥
            </h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: "2rem" }}>
              Meenmora works best when it automatically remembers what you read online. 
              Install the Chrome Extension for passive web capture.
            </p>
            <div style={{ textAlign: "center", background: "var(--bg-deep)", padding: "2rem 1rem", borderRadius: "10px", border: "1px dashed var(--accent-indigo)", marginBottom: "2rem" }}>
              <Download size={32} style={{ color: "var(--accent-indigo)", marginBottom: "1rem" }} />
              <div style={{ fontSize: "0.95rem", color: "var(--text-primary)", marginBottom: "0.5rem", fontWeight: "500" }}>
                Meenmora Web Clipper
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                Captures tabs you read for &gt;30 seconds
              </div>
            </div>
            <div style={{ display: "flex", gap: "1rem" }}>
              <button
                onClick={handleNext}
                style={{ flex: 1, background: "transparent", border: "1px solid var(--border-muted)", color: "var(--text-secondary)", padding: "0.8rem", borderRadius: "8px", cursor: "pointer" }}
              >
                I'll do this later
              </button>
              <button
                className="btn-primary"
                onClick={handleNext}
                style={{ flex: 1, justifyContent: "center" }}
              >
                Installed!
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 style={{ fontFamily: "var(--font-display)", marginBottom: "1rem" }}>
              Ask your Brain 🔍
            </h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: "2rem" }}>
              We'll populate your brain with a few sample memories to start.
              Try pressing <strong>Cmd/Ctrl + K</strong> to search once you are in.
            </p>
            
            <div style={{ background: "var(--bg-deep)", padding: "1rem", borderRadius: "10px", border: "1px solid var(--border-muted)", marginBottom: "2rem" }}>
              <div style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "0.5rem" }}>Try searching for:</div>
              <div style={{ color: "var(--accent-indigo)", fontWeight: "500", fontSize: "0.95rem" }}>
                "What did I decide about the Q3 roadmap?"
              </div>
            </div>

            <button
              className="btn-primary"
              onClick={handleNext}
              style={{ width: "100%", justifyContent: "center" }}
            >
              Enter Meenmora
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
