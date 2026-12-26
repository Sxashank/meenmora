// Talks to the FastAPI backend.
const BASE_URL = (import.meta.env?.VITE_API_URL || "/api").replace(/\/$/, "");

export async function getMemories(source = null, tag = null, importance = false) {
  const params = new URLSearchParams();
  if (source) params.append("source", source);
  if (tag) params.append("tag", tag);
  if (importance) params.append("importance", "true");
  
  // Prevent browser caching by appending a timestamp
  params.append("_t", Date.now().toString());

  const res = await fetch(`${BASE_URL}/memories?${params.toString()}`);
  if (!res.ok) throw new Error("Failed to fetch memories");
  return res.json();
}

export async function captureMemory(data, apiKey = null) {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/capture`, {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to save memory");
  return res.json();
}

export async function uploadPdf(file, apiKey = null) {
  const formData = new FormData();
  formData.append("file", file);
  const headers = {};
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/ingest/pdf`, {
    method: "POST",
    headers,
    body: formData,
  });
  if (!res.ok) throw new Error("Failed to upload PDF");
  return res.json();
}


export async function editMemory(id, data) {
  const res = await fetch(`${BASE_URL}/memories/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to edit memory");
  return res.json();
}

export async function deleteMemory(id) {
  const res = await fetch(`${BASE_URL}/memories/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete memory");
  return res.json();
}

export async function searchMemories(query, history = [], apiKey = null) {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/search`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, history }),
  });
  if (!res.ok) throw new Error("Search failed");
  return res.json();
}

export async function getStats() {
  const res = await fetch(`${BASE_URL}/stats?_t=${Date.now()}`);
  if (!res.ok) throw new Error("Failed to fetch stats");
  return res.json();
}

export async function getDigest() {
  const res = await fetch(`${BASE_URL}/digest?_t=${Date.now()}`);
  if (!res.ok) throw new Error("Failed to fetch digest");
  return res.json();
}

export async function getGraph() {
  const res = await fetch(`${BASE_URL}/graph?_t=${Date.now()}`);
  if (!res.ok) throw new Error("Failed to fetch graph");
  return res.json();
}

export async function getMorningBriefing(apiKey = null) {
  const headers = {};
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/morning_briefing?_t=${Date.now()}`, { headers });
  if (!res.ok) throw new Error("Failed to fetch briefing");
  return res.json();
}

export async function saveApiKey(apiKey) {
  const res = await fetch(`${BASE_URL}/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: "openai_api_key", value: apiKey }),
  });
  if (!res.ok) throw new Error("Failed to save API key");
  return res.json();
}

export async function exportMemories() {
  const data = await getMemories();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `meenmora-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function transcribeAudio(blob, apiKey = null) {
  const formData = new FormData();
  formData.append("file", blob, "audio.webm");
  const headers = {};
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/transcribe`, {
    method: "POST",
    headers,
    body: formData,
  });
  if (!res.ok) throw new Error("Transcription failed");
  return res.json();
}

export async function ocrImage(base64String, apiKey = null) {
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/ocr`, {
    method: "POST",
    headers,
    body: JSON.stringify({ base64: base64String }),
  });
  if (!res.ok) throw new Error("OCR failed");
  return res.json();
}

export async function pinMemory(id) {
  const res = await fetch(`${BASE_URL}/memories/${id}/pin`, { method: "PATCH" });
  if (!res.ok) throw new Error("Failed to pin memory");
  return res.json();
}

export async function getReminders() {
  const res = await fetch(`${BASE_URL}/reminders?_t=${Date.now()}`);
  if (!res.ok) throw new Error("Failed to fetch reminders");
  return res.json();
}

export async function getInsights(apiKey = null) {
  const headers = {};
  if (apiKey) headers["Authorization"] = apiKey;
  const res = await fetch(`${BASE_URL}/insights?_t=${Date.now()}`, { headers });
  if (!res.ok) throw new Error("Failed to fetch insights");
  return res.json();
}

export async function exportBrain(format = "json") {
  const res = await fetch(`${BASE_URL}/export?format=${format}`);
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const ext = format === "md" ? "md" : "json";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `meenmora-export-${new Date().toISOString().slice(0, 10)}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

async function post(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error("That choice could not be saved");
  return res.json();
}
export const confirmUpdate = (draft_id, existing_id) => post("/capture/confirm-update", { draft_id, existing_id });
export const confirmNew = (draft_id) => post("/capture/confirm-new", { draft_id });
export async function discardDraft(draft_id) {
  await fetch(`${BASE_URL}/capture/draft/${draft_id}`, { method: "DELETE" });
}

export const gather = async topic => topic.trim() ? (await searchMemories(topic)).results : (await getMemories()).slice(0, 10);
