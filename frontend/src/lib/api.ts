// Backend ile konuşan katman. NEXT_PUBLIC_API_URL tanımlı değilse demo modeline düşer.
// Endpoint'ler FastAPI'de /api/v1 altında tanımlıdır (backend/app/api/routes).
import { API_V1, DEMO_MODE, DEMO_MODEL, LIMITS } from './config';
import { demoAnalyze } from './demo-model';
import { extractFeatures, normalize } from './preprocess';
import { categorize, confidenceOf } from './sentiment';
import type { AnalysisResult, ModelInfo } from './types';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Backend'in döndürdüğü tahmin; en az olumlu olasılığını içerir. */
type ApiPrediction = Partial<AnalysisResult> & { prob_positive: number };

// Backend yanıtını arayüzün beklediği şekle getirir; eksik alanları tamamlar.
function enrich(result: ApiPrediction, text: string): AnalysisResult {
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
    model: result.model ?? null,
  };
}

async function request<T>(path: string, options: RequestInit = {}, timeoutMs = 30_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_V1}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
      signal: controller.signal,
    });
    if (!res.ok) {
      let detail = `Sunucu ${res.status} hatası döndürdü.`;
      try {
        const body: unknown = await res.json();
        if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') detail = body.detail;
      } catch { /* gövde JSON değil */ }
      throw new ApiError(detail, res.status);
    }
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') throw new ApiError('Sunucu zamanında yanıt vermedi.', 0);
    throw new ApiError('Analiz servisine ulaşılamadı.', 0);
  } finally {
    clearTimeout(timer);
  }
}

export async function analyzeText(text: string): Promise<AnalysisResult> {
  if (DEMO_MODE) {
    await wait(400);
    return demoAnalyze(text);
  }
  const result = await request<ApiPrediction>('/analyze', { method: 'POST', body: JSON.stringify({ text }) });
  return enrich(result, text);
}

export async function analyzeBatch(
  texts: string[],
  { onProgress }: { onProgress?: (done: number, total: number) => void } = {},
): Promise<AnalysisResult[]> {
  const out: AnalysisResult[] = [];
  const size = LIMITS.batchChunkSize;
  for (let i = 0; i < texts.length; i += size) {
    const chunk = texts.slice(i, i + size);
    let results: AnalysisResult[];
    if (DEMO_MODE) {
      await wait(25);
      results = chunk.map((t) => demoAnalyze(t));
    } else {
      const body = await request<{ results: ApiPrediction[] }>(
        '/analyze/batch',
        { method: 'POST', body: JSON.stringify({ texts: chunk }) },
        120_000,
      );
      results = body.results.map((r, j) => enrich(r, chunk[j]));
    }
    out.push(...results);
    onProgress?.(out.length, texts.length);
  }
  return out;
}

export type Health =
  | { status: 'demo'; model: ModelInfo }
  | { status: 'online'; model: ModelInfo | null }
  | { status: 'offline'; model: null };

export async function checkHealth(): Promise<Health> {
  if (DEMO_MODE) return { status: 'demo', model: { ...DEMO_MODEL } };
  try {
    const body = await request<{ model: ModelInfo | null }>('/utils/health-check/', {}, 5_000);
    return { status: 'online', model: body.model ?? null };
  } catch {
    return { status: 'offline', model: null };
  }
}
