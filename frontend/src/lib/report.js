// Bir toplu analizin sonuçlarından rapor verileri üretir.
import { categorize } from './sentiment';
import { normalize } from './preprocess';

const STOPWORDS = new Set(`a an the and or but if then so to of in on at for with from by about as is are was were be been being am
i me my mine we us our you your yours he him his she her it its they them their this that these those there here
do does did doing have has had having will would can could should shall may might must just only also too very
not no nor than more most much many some any all each every both few other such own same again once up down out
off over under into through during before after above below what which who whom whose when where why how
im ive id ill youre its dont doesnt didnt cant wont isnt wasnt arent got get gets getting go going gone u ur lol
rt via amp one like really still even now today yet ever way day back know think make made new`.split(/\s+/));

export function summarize(items) {
  const counts = { positive: 0, uncertain: 0, negative: 0 };
  let sum = 0;
  for (const it of items) {
    counts[categorize(it.p)] += 1;
    sum += it.p;
  }
  const total = items.length;
  const share = (k) => (total ? counts[k] / total : 0);
  return {
    total,
    counts,
    shares: { positive: share('positive'), uncertain: share('uncertain'), negative: share('negative') },
    netScore: Math.round((share('positive') - share('negative')) * 100),
    avgPositive: total ? sum / total : 0,
  };
}

function toDayKey(value) {
  if (!value) return null;
  const t = Date.parse(value);
  if (Number.isNaN(t)) return null;
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Gün gün dağılım (en fazla son 21 gün).
export function byDay(items) {
  const map = new Map();
  for (const it of items) {
    const key = toDayKey(it.date);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { day: key, positive: 0, uncertain: 0, negative: 0, total: 0 });
    const row = map.get(key);
    row[categorize(it.p)] += 1;
    row.total += 1;
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-21);
}

export function byPlatform(items) {
  const map = new Map();
  for (const it of items) {
    if (!it.platform) continue;
    if (!map.has(it.platform)) map.set(it.platform, { platform: it.platform, positive: 0, uncertain: 0, negative: 0, total: 0 });
    const row = map.get(it.platform);
    row[categorize(it.p)] += 1;
    row.total += 1;
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

// Bir kategoride, diğerlerine göre daha sık geçen kelimeler.
export function topWords(items, category, limit = 6) {
  const inCat = new Map();
  const overall = new Map();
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
    .map(([word, n]) => ({ word, count: n, score: n * (n / overall.get(word)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function extremes(items, category, limit = 3) {
  const sorted = [...items].sort((a, b) => (category === 'negative' ? a.p - b.p : b.p - a.p));
  return sorted.filter((it) => categorize(it.p) === category).slice(0, limit);
}
