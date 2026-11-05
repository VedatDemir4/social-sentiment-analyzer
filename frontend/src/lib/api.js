// Backend ile konuşan katman. VITE_API_URL tanımlı değilse demo modeline düşer.
// Endpoint sözleşmesi README.md içindeki "API sözleşmesi" bölümündedir.
import { API_URL, DEMO_MODE, DEMO_MODEL, LIMITS } from './config';
import { demoAnalyze } from './demoModel';
import { categorize, confidenceOf } from './sentiment';
import { extractFeatures, normalize } from './preprocess';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Backend yanıtını arayüzün beklediği şekle getirir; eksik alanları tamamlar.
function enrich(result, text) {
  const p = Number(result.prob_positive);
  return {
    ...result,
    prob_positive: p,
    label: result.label ?? (p >= 0.5 ? 'positive' : 'negative'),
    confidence: confidenceOf(p),
    category: categorize(p),
    highlights: result.highlights ?? [],
    features: result.features ?? extractFeatures(text),
    normalized_text: result.normalized_text ?? normalize(text),
  };
}

async function request(path, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `Sunucu ${res.status} hatası döndürdü.`;
      try {
        const body = await res.json();
        if (body?.detail) detail = typeof body.detail === 'string' ? body.detail : detail;
      } catch { /* gövde JSON değil */ }
      throw new ApiError(detail, res.status);
    }
    return await res.json();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') throw new ApiError('Sunucu zamanında yanıt vermedi.', 0);
    throw new ApiError('Analiz servisine ulaşılamadı.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeText(text) {
  if (DEMO_MODE) {
    await wait(400);
    return demoAnalyze(text);
  }
  const result = await request('/api/analyze', { method: 'POST', body: JSON.stringify({ text }) });
  return enrich(result, text);
}

export async function analyzeBatch(texts, { onProgress } = {}) {
  const out = [];
  const size = LIMITS.batchChunkSize;
  for (let i = 0; i < texts.length; i += size) {
    const chunk = texts.slice(i, i + size);
    let results;
    if (DEMO_MODE) {
      await wait(25);
      results = chunk.map((t) => demoAnalyze(t));
    } else {
      const body = await request('/api/analyze/batch', { method: 'POST', body: JSON.stringify({ texts: chunk }) }, 120000);
      results = body.results.map((r, j) => enrich(r, chunk[j]));
    }
    out.push(...results);
    onProgress?.(out.length, texts.length);
  }
  return out;
}

export async function checkHealth() {
  if (DEMO_MODE) return { status: 'demo', model: DEMO_MODEL };
  try {
    const body = await request('/api/health', {}, 5000);
    return { status: 'online', model: body.model ?? null };
  } catch {
    return { status: 'offline', model: null };
  }
}
