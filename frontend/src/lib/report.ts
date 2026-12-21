// Bir toplu analizin sonuçlarından rapor verileri üretir.
import { normalize } from './preprocess';
import { categorize } from './sentiment';
import type { AnalysisItem, SentimentCategory } from './types';

const STOPWORDS = new Set(`a an the and or but if then so to of in on at for with from by about as is are was were be been being am
i me my mine we us our you your yours he him his she her it its they them their this that these those there here
do does did doing have has had having will would can could should shall may might must just only also too very
not no nor than more most much many some any all each every both few other such own same again once up down out
off over under into through during before after above below what which who whom whose when where why how
im ive id ill youre its dont doesnt didnt cant wont isnt wasnt arent got get gets getting go going gone u ur lol
rt via amp one like really still even now today yet ever way day back know think make made new`.split(/\s+/));

export type CategoryCounts = Record<SentimentCategory, number>;

export interface Summary {
  total: number;
  counts: CategoryCounts;
  shares: CategoryCounts;
  netScore: number;
  avgPositive: number;
}

export function summarize(items: AnalysisItem[]): Summary {
  const counts: CategoryCounts = { positive: 0, uncertain: 0, negative: 0 };
  let sum = 0;
  for (const it of items) {
    counts[categorize(it.p)] += 1;
    sum += it.p;
  }
  const total = items.length;
  const share = (k: SentimentCategory) => (total ? counts[k] / total : 0);
  return {
    total,
    counts,
    shares: { positive: share('positive'), uncertain: share('uncertain'), negative: share('negative') },
    netScore: Math.round((share('positive') - share('negative')) * 100),
    avgPositive: total ? sum / total : 0,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

function dayKey(year: number, month: number, day: number): string | null {
  // 31.02.2026 gibi var olmayan tarihleri reddet.
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Dosyadaki tarih değerini "YYYY-AA-GG" gün anahtarına çevirir; okunamazsa null.
 * - 2026-10-28 (saatli ya da saatsiz): yazılan gün alınır. Saat dilimine göre kaymaz.
 * - 28.10.2026: Türkçe biçim, gün.ay.yıl
 * - 10/28/2026: ilk sayı 12'den büyükse gün/ay/yıl, değilse ABD biçimi ay/gün/yıl
 * - Diğerleri ("Oct 28, 2026" gibi): tarayıcının ayrıştırması, yerel saate göre.
 */
export function toDayKey(value: string | undefined): string | null {
  const v = value?.trim();
  if (!v) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/.exec(v);
  if (m) return dayKey(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:$|\s)/.exec(v);
  if (m) return dayKey(+m[3], +m[2], +m[1]);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:$|\s)/.exec(v);
  if (m) return +m[1] > 12 ? dayKey(+m[3], +m[2], +m[1]) : dayKey(+m[3], +m[1], +m[2]);
  const t = Date.parse(v);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  return dayKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export interface DayRow extends CategoryCounts {
  day: string;
  total: number;
}

// Gün gün dağılım (en fazla son 21 gün).
export function byDay(items: AnalysisItem[]): DayRow[] {
  const map = new Map<string, DayRow>();
  for (const it of items) {
    const key = toDayKey(it.date);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { day: key, positive: 0, uncertain: 0, negative: 0, total: 0 });
    const row = map.get(key)!;
    row[categorize(it.p)] += 1;
    row.total += 1;
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-21);
}

export interface PlatformRow extends CategoryCounts {
  platform: string;
  total: number;
}

export function byPlatform(items: AnalysisItem[]): PlatformRow[] {
  const map = new Map<string, PlatformRow>();
  for (const it of items) {
    if (!it.platform) continue;
    if (!map.has(it.platform)) map.set(it.platform, { platform: it.platform, positive: 0, uncertain: 0, negative: 0, total: 0 });
    const row = map.get(it.platform)!;
    row[categorize(it.p)] += 1;
    row.total += 1;
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

export interface WordScore {
  word: string;
  count: number;
  score: number;
}

// Bir kategoride, diğerlerine göre daha sık geçen kelimeler.
export function topWords(items: AnalysisItem[], category: SentimentCategory, limit = 6): WordScore[] {
  const inCat = new Map<string, number>();
  const overall = new Map<string, number>();
  for (const it of items) {
    const words = new Set(
      normalize(it.text)
        .replace(/<[a-z]+>/g, ' ')
        .split(/[^a-z']+/)
        .map((w) => w.replace(/'/g, ''))
        .filter((w) => w.length > 2 && !STOPWORDS.has(w)),
    );
    const cat = categorize(it.p);
    for (const w of words) {
      overall.set(w, (overall.get(w) || 0) + 1);
      if (cat === category) inCat.set(w, (inCat.get(w) || 0) + 1);
    }
  }
  const minCount = items.length >= 200 ? 3 : items.length >= 50 ? 2 : 1;
  return [...inCat.entries()]
    .filter(([, n]) => n >= minCount)
    .map(([word, n]) => ({ word, count: n, score: n * (n / (overall.get(word) ?? n)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function extremes(items: AnalysisItem[], category: SentimentCategory, limit = 3): AnalysisItem[] {
  const sorted = [...items].sort((a, b) => (category === 'negative' ? a.p - b.p : b.p - a.p));
  return sorted.filter((it) => categorize(it.p) === category).slice(0, limit);
}
