// ---------------------------------------------------------------------------
// Mnemora – Popup Script
// Reads capture count and enabled state from chrome.storage.local.
// Writes toggle changes back to storage.
// ---------------------------------------------------------------------------

const countEl = document.getElementById("captureCount");
const toggleEl = document.getElementById("enableToggle");
const statusLabel = document.getElementById("statusLabel");

// Load current state
chrome.storage.local.get({ enabled: true, captureCount: 0 }, (data) => {
  countEl.textContent = data.captureCount;
  toggleEl.checked = data.enabled;
  statusLabel.textContent = data.enabled ? "Active" : "Paused";
});

// Handle toggle
toggleEl.addEventListener("change", () => {
  const enabled = toggleEl.checked;
  chrome.storage.local.set({ enabled });
  statusLabel.textContent = enabled ? "Active" : "Paused";
});
