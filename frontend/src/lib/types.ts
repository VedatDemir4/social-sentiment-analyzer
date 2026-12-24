// Uygulama genelinde paylaşılan tipler.

/** Modelin ürettiği iki sınıf. */
export type SentimentLabel = 'positive' | 'negative';

/** Ekranda gösterilen üç kategori; "uncertain" olasılıktan türetilir. */
export type SentimentCategory = 'positive' | 'uncertain' | 'negative';

export interface ModelInfo {
  name: string;
  version: string;
}

/** Kararı etkileyen bir ifadenin metindeki yeri ve ağırlığı. */
export interface Highlight {
  start: number;
  end: number;
  text: string;
  weight: number;
}

/** Metinde bulunan özel öğeler (emoji, etiket, link...). */
export interface TextFeatures {
  urls: number;
  mentions: number;
  hashtags: string[];
  emojis: number;
  emoticons: string[];
  exclamations: number;
  elongations: { from: string; to: string }[];
  htmlEntities: number;
}

/** Tek bir yorumun analiz sonucu. */
export interface AnalysisResult {
  label: SentimentLabel;
  prob_positive: number;
  confidence: number;
  category: SentimentCategory;
  highlights: Highlight[];
  features: TextFeatures;
  normalized_text: string;
  model: ModelInfo | null;
  latency_ms?: number;
}

/** Kayıtlı bir analizdeki yorum. `p`: olumlu olasılığı. */
export interface AnalysisItem {
  text: string;
  p: number;
  /** Database prediction id, available when loaded from FastAPI. */
  predictionId?: number;
  date?: string;
  platform?: string;
}

export interface ColumnMapping {
  text: string;
  date: string;
  platform: string;
}

export interface Feedback {
  label: SentimentLabel;
  at: string;
}

interface AnalysisBase {
  id: string;
  title: string;
  createdAt: string;
  model: ModelInfo | null;
  items: AnalysisItem[];
  tags: string[];
}

export interface SingleAnalysis extends AnalysisBase {
  type: 'single';
  source: 'text';
  result: AnalysisResult;
  feedback?: Feedback;
}

export interface BatchAnalysis extends AnalysisBase {
  type: 'batch';
  source: 'file' | 'paste';
  columns: ColumnMapping;
}

export type Analysis = SingleAnalysis | BatchAnalysis;

/** Kayıtlı bir analizde sonradan değiştirilebilen alanlar. */
export interface AnalysisPatch {
  tags?: string[];
  feedback?: Feedback;
}
