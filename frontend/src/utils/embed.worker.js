import { pipeline } from "@huggingface/transformers";
let model; const sizes = {};
const load = () => model ||= pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8", device: "wasm", progress_callback: p => { if (p.status === "progress" && p.total > 1e6) { sizes[p.file] = [p.loaded, p.total]; const v = Object.values(sizes); postMessage({ loaded: v.reduce((a, b) => a + b[0], 0), total: v.reduce((a, b) => a + b[1], 0) }); } } }).catch(e => { model = null; throw e; });
onmessage = async ({ data: { id, texts } }) => {
  try { const f = await load(), t = await f(texts, { pooling: "mean", normalize: true }), n = t.dims[1]; postMessage({ id, vectors: texts.map((_, i) => Float32Array.from(t.data.slice(i * n, i * n + n))) }); }
  catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
