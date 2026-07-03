// ---------------------------------------------------------------------------
// Mnemora – Background Service Worker
// Tracks dwell time per tab. If a tab stays active for 30+ seconds on a
// non-blocklisted page, asks the content script to extract text and POSTs
// the capture to the local API.
// ---------------------------------------------------------------------------

const DWELL_THRESHOLD_MS = 30_000; // 30 seconds
const API_ENDPOINT = "http://127.0.0.1:8000/capture";

const BLOCKLIST = [
  "youtube.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "reddit.com",
  "tiktok.com",
  "netflix.com",
  "google.com/search",
];

// State -----------------------------------------------------------------------
// tabTimers:  tabId → { timerId, url }
// captured:   Set of URLs already sent this session (avoids duplicates)
const tabTimers = new Map();
const captured = new Set();

// Helpers ---------------------------------------------------------------------

function isBlocklisted(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    const full = host + u.pathname;
    return BLOCKLIST.some(
      (b) => host === b || host.endsWith("." + b) || full.startsWith(b)
    );
  } catch {
    return true; // skip invalid URLs
  }
}

function isCapturableUrl(url) {
  if (!url) return false;
  if (url.startsWith("chrome://") || url.startsWith("chrome-extension://")) return false;
  if (url.startsWith("about:") || url.startsWith("edge://")) return false;
  if (url.startsWith("devtools://")) return false;
  return !isBlocklisted(url);
}

async function isEnabled() {
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  return enabled;
}

async function incrementCaptureCount() {
  const { captureCount } = await chrome.storage.local.get({ captureCount: 0 });
  await chrome.storage.local.set({ captureCount: captureCount + 1 });
}

// Core capture logic ----------------------------------------------------------

async function performCapture(tabId, url) {
  if (captured.has(url)) return;
  if (!(await isEnabled())) return;

  try {
    // Ask the content script for highlighted text
    const results = await chrome.tabs.sendMessage(tabId, { type: "GET_SELECTION" });
    const selectedText = results?.selectedText || "";

    // Get the tab title
    const tab = await chrome.tabs.get(tabId);
    const title = tab?.title || "";

    const payload = {
      title,
      content: selectedText,
      source: "Browser",
      url,
      tags: [],
    };

    const resp = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (resp.ok) {
      captured.add(url);
      await incrementCaptureCount();
      console.log("[Mnemora] Captured:", title, url);
    } else {
      console.warn("[Mnemora] API error:", resp.status);
    }
  } catch (err) {
    // Content script may not be injected, or API may be unreachable – silent fail
    console.warn("[Mnemora] Capture failed:", err.message);
  }
}

// Timer management ------------------------------------------------------------

function clearTabTimer(tabId) {
  const entry = tabTimers.get(tabId);
  if (entry) {
    clearTimeout(entry.timerId);
    tabTimers.delete(tabId);
  }
}

async function startDwellTimer(tabId, url) {
  clearTabTimer(tabId);

  if (!isCapturableUrl(url)) return;
  if (captured.has(url)) return;
  if (!(await isEnabled())) return;

  const timerId = setTimeout(() => {
    performCapture(tabId, url);
    tabTimers.delete(tabId);
  }, DWELL_THRESHOLD_MS);

  tabTimers.set(tabId, { timerId, url });
}

// Event listeners -------------------------------------------------------------

// Tab activated (user switches tabs)
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab?.url) {
      startDwellTimer(tabId, tab.url);
    }
  } catch {
    // Tab may have been closed
  }
});

// Tab updated (navigation within a tab)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.active && tab.url) {
    startDwellTimer(tabId, tab.url);
  }
});

// Tab closed – clean up timer
chrome.tabs.onRemoved.addListener((tabId) => {
  clearTabTimer(tabId);
});

// Window focus changed – pause/resume
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // All windows lost focus – clear all timers
    for (const [tabId] of tabTimers) {
      clearTabTimer(tabId);
    }
    return;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (tab?.url) {
      startDwellTimer(tab.id, tab.url);
    }
  } catch {
    // ignore
  }
});

// Listen for messages from popup (toggle, count reset, etc.)
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_STATUS") {
    chrome.storage.local.get({ enabled: true, captureCount: 0 }, (data) => {
      sendResponse(data);
    });
    return true; // async response
  }
});
