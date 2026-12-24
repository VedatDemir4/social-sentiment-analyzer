// Backend ile konuşan katman. NEXT_PUBLIC_API_URL tanımlı değilse demo modeline düşer.
// Endpoint'ler FastAPI'de /api/v1 altında tanımlıdır (backend/app/api/routes).
import { API_V1, DEMO_MODE, DEMO_MODEL, LIMITS } from './config';
import { demoAnalyze } from './demo-model';
import { extractFeatures, normalize } from './preprocess';
import { categorize, confidenceOf } from './sentiment';
import type { Analysis, AnalysisResult, ModelInfo } from './types';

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
export function enrich(result: ApiPrediction, text: string): AnalysisResult {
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

interface ApiFeedback {
  corrected_label: 'positive' | 'negative';
  updated_at: string;
}

interface ApiPredictionDetail extends Omit<ApiPrediction, 'latency_ms'> {
  id: number;
  model: ModelInfo;
  created_at: string;
  latency_ms: number | null;
  feedback: ApiFeedback | null;
}

interface ApiCommentDetail {
  id: number;
  position: number;
  text: string;
  platform: string | null;
  posted_at: string | null;
  posted_at_raw: string | null;
  predictions: ApiPredictionDetail[];
}

interface ApiAnalysisDetail {
  id: string;
  type: 'single' | 'batch';
  source: 'text' | 'paste' | 'file';
  title: string;
  source_filename: string | null;
  column_mapping: { text?: string; date?: string; platform?: string } | null;
  tags: string[];
  comments: ApiCommentDetail[];
  created_at: string;
}

function fromApiAnalysis(raw: ApiAnalysisDetail): Analysis {
  const comments = [...raw.comments].sort((a, b) => a.position - b.position);
  const items = comments.map((comment) => {
    const prediction = comment.predictions[0];
    return {
      text: comment.text,
      p: prediction?.prob_positive ?? 0.5,
      date: comment.posted_at ?? comment.posted_at_raw ?? undefined,
      platform: comment.platform ?? undefined,
      predictionId: prediction?.id,
    };
  });
  const common = {
    id: raw.id,
    title: raw.title,
    createdAt: raw.created_at,
    model: comments[0]?.predictions[0]?.model ?? null,
    items,
    tags: raw.tags,
  };

  if (raw.type === 'single') {
    const prediction = comments[0]?.predictions[0];
    const feedback = prediction?.feedback;
    return {
      ...common,
      type: 'single',
      source: 'text',
      result: prediction
        ? enrich({ ...prediction, latency_ms: prediction.latency_ms ?? undefined }, comments[0].text)
        : enrich({ prob_positive: 0.5 }, comments[0]?.text ?? ''),
      feedback: feedback ? { label: feedback.corrected_label, at: feedback.updated_at } : undefined,
    };
  }

  return {
    ...common,
    type: 'batch',
    source: raw.source === 'file' ? 'file' : 'paste',
    columns: {
      text: raw.column_mapping?.text ?? '',
      date: raw.column_mapping?.date ?? '',
      platform: raw.column_mapping?.platform ?? '',
    },
  };
}

function toApiAnalysis(analysis: Analysis) {
  return {
    type: analysis.type,
    source: analysis.source,
    title: analysis.title,
    source_filename: analysis.source === 'file' ? analysis.title : null,
    column_mapping: analysis.type === 'batch' ? analysis.columns : null,
    tags: analysis.tags,
    comments: analysis.items.map((item) => ({
      text: item.text,
      platform: item.platform || null,
      posted_at: item.date && !Number.isNaN(Date.parse(item.date)) ? new Date(item.date).toISOString() : null,
      posted_at_raw: item.date && Number.isNaN(Date.parse(item.date)) ? item.date : null,
      prob_positive: item.p,
      highlights: analysis.type === 'single' ? analysis.result.highlights : null,
      latency_ms: analysis.type === 'single' ? analysis.result.latency_ms ?? null : null,
    })),
  };
}

/** Kaydı veritabanına yazar; demo modunda mevcut tarayıcı kaydını döndürür. */
export async function createSavedAnalysis(analysis: Analysis): Promise<Analysis> {
  if (DEMO_MODE) return analysis;
  const result = await request<ApiAnalysisDetail>('/analyses/', {
    method: 'POST',
    body: JSON.stringify(toApiAnalysis(analysis)),
  });
  return fromApiAnalysis(result);
}

/** Geçmişi veritabanından ayrıntılarıyla yükler. */
export async function listSavedAnalyses(): Promise<Analysis[]> {
  if (DEMO_MODE) return [];
  const ids: string[] = [];
  let offset = 0;
  let total = 0;
  do {
    const page = await request<{ items: { id: string }[]; total: number }>(`/analyses/?limit=100&offset=${offset}`);
    ids.push(...page.items.map((item) => item.id));
    total = page.total;
    if (!page.items.length) break;
    offset += page.items.length;
  } while (offset < total);
  const analyses: Analysis[] = [];
  for (let index = 0; index < ids.length; index += 10) {
    const details = await Promise.all(ids.slice(index, index + 10).map((id) =>
      request<ApiAnalysisDetail>(`/analyses/${id}`).then(fromApiAnalysis),
    ));
    analyses.push(...details);
  }
  return analyses;
}

export async function updateSavedAnalysis(id: string, patch: { tags?: string[] }): Promise<Analysis> {
  const result = await request<ApiAnalysisDetail>(`/analyses/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return fromApiAnalysis(result);
}

export async function deleteSavedAnalysis(id: string): Promise<void> {
  await request<void>(`/analyses/${id}`, { method: 'DELETE' });
}

export async function saveAnalysisFeedback(id: string, predictionId: number, label: 'positive' | 'negative'): Promise<void> {
  await request(`/analyses/${id}/predictions/${predictionId}/feedback`, {
    method: 'PUT',
    body: JSON.stringify({ corrected_label: label }),
  });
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
