// DEMO modeli: backend bağlanana kadar arayüzün çalışmasını sağlayan basit,
// sözlük tabanlı bir duygu tahmincisi. Gerçek model değildir; Kaggle verisiyle
// eğitilecek model FastAPI üzerinden bağlandığında kullanılmaz.
import { DEMO_MODEL } from './config';
import { decodeEntities, extractFeatures, normalize, POSITIVE_EMOTICONS, squeeze } from './preprocess';
import { categorize, confidenceOf } from './sentiment';
import type { AnalysisResult, Highlight } from './types';

const LEXICON: Record<string, number> = {
  // olumlu
  love: 2.5, loved: 2.5, loving: 2.2, amazing: 2.5, awesome: 2.5, great: 2, good: 1.5, nice: 1.5,
  happy: 2, thanks: 1.5, thank: 1.5, best: 2, excellent: 2.5, perfect: 2.5, fast: 1, beautiful: 2,
  cool: 1.2, fun: 1.5, glad: 1.8, enjoy: 1.8, enjoyed: 1.8, wonderful: 2.5, fantastic: 2.5,
  recommend: 1.5, like: 0.8, lol: 0.6, yay: 2, win: 1.2, excited: 2, helpful: 1.6, smooth: 1,
  easy: 1, works: 0.8, fixed: 1, cute: 1.6, haha: 1, sweet: 1.5, proud: 1.8, finally: 0.6, congrats: 2,
  // olumsuz
  hate: -2.5, hated: -2.5, terrible: -2.5, awful: -2.5, bad: -1.8, worst: -2.8, sad: -1.8, angry: -2,
  crash: -1.8, crashes: -1.8, crashing: -1.8, broken: -2, breaks: -1.6, bug: -1.4, bugs: -1.4,
  error: -1.4, slow: -1.2, late: -1.2, fail: -1.8, failed: -1.8, disappointed: -2.2,
  disappointing: -2.2, frustrating: -2.2, frustrated: -2.2, annoying: -2, useless: -2.4,
  sucks: -2.4, problem: -1.2, issue: -1, refund: -1, scam: -2.8, waste: -2, sick: -1.2, miss: -0.8,
  sorry: -0.8, ugh: -1.8, rude: -2.2, waiting: -0.8, lost: -1.2, hurt: -1.6, tired: -1.2, boring: -1.8,
  horrible: -2.6, cry: -1.6, crying: -1.6, ruined: -2.2, never: -0.4,
};
const NEGATORS = new Set(['not', 'no', 'never', 'dont', "don't", 'isnt', "isn't", 'wasnt', "wasn't", 'cant', "can't", 'cannot', 'wont', "won't", 'didnt', "didn't", 'doesnt', "doesn't", 'aint', "ain't"]);
const INTENSIFIERS = new Set(['very', 'so', 'soo', 'really', 'extremely', 'too', 'super', 'totally', 'absolutely']);
const IRONY_PHRASES = ['oh great', 'just what i needed', 'yeah right', 'thanks a lot', 'love it when', 'so much fun'];
const POSITIVE_EMOJI = new Set([...'😀😃😄😁😊😍🥰😘👍💕🎉🙌👏😂🤩😎💯✨🥳', '❤']);
const NEGATIVE_EMOJI = new Set([...'😡😠😢😭😞😩😤👎💔🤬😒😔😫🙄']);

const TOKEN_RE = /<3|[:;=][-']?[)(DPp/|\]\[]|\p{Extended_Pictographic}|[\p{L}\p{N}']+/gu;

function lookup(word: string): number {
  return LEXICON[word] ?? LEXICON[squeeze(word, 2)] ?? LEXICON[squeeze(word, 1)] ?? 0;
}

export function demoAnalyze(rawText: string): AnalysisResult {
  const started = performance.now();
  const lower = decodeEntities(rawText).toLowerCase();
  const highlights: Highlight[] = [];
  let score = 0;
  let negateLeft = 0;
  let boost = 1;

  let prevEnd = 0;
  for (const m of rawText.matchAll(TOKEN_RE)) {
    const token = m[0];
    const index = m.index ?? 0;
    const word = token.toLowerCase();
    let weight = 0;
    // Olumsuzluk ve vurgu etkisi cümle / yan cümle sınırını geçmez.
    if (/[.!?,;:]/.test(rawText.slice(prevEnd, index))) { negateLeft = 0; boost = 1; }
    prevEnd = index + token.length;

    if (/^\p{Extended_Pictographic}$/u.test(token)) {
      weight = POSITIVE_EMOJI.has(token) ? 1.5 : NEGATIVE_EMOJI.has(token) ? -2 : 0;
    } else if (/^(<3|[:;=])/.test(token)) {
      weight = POSITIVE_EMOTICONS.has(token) ? 2 : -2;
    } else if (NEGATORS.has(word)) {
      negateLeft = 3;
      continue;
    } else if (INTENSIFIERS.has(word) || INTENSIFIERS.has(squeeze(word, 1))) {
      boost = 1.5;
      continue;
    } else {
      weight = lookup(word);
    }

    if (weight !== 0) {
      if (negateLeft > 0) weight = -weight * 0.8;
      weight *= boost;
      score += weight;
      highlights.push({ start: index, end: index + token.length, text: token, weight: Number(weight.toFixed(2)) });
      boost = 1;
      negateLeft = 0;
    } else if (negateLeft > 0) {
      negateLeft -= 1;
    }
  }

  for (const phrase of IRONY_PHRASES) {
    if (lower.includes(phrase)) score -= 2.2;
  }

  const features = extractFeatures(rawText);
  score *= 1 + 0.1 * Math.min(features.exclamations, 3);

  // Sözlük modeli kesin olamaz: olasılık %3–%97 aralığında tutulur.
  const probPositive = Math.min(0.97, Math.max(0.03, 1 / (1 + Math.exp(-0.7 * score))));
  return {
    label: probPositive >= 0.5 ? 'positive' : 'negative',
    prob_positive: Number(probPositive.toFixed(4)),
    confidence: confidenceOf(probPositive),
    category: categorize(probPositive),
    highlights,
    features,
    normalized_text: normalize(rawText),
    model: { ...DEMO_MODEL },
    latency_ms: Math.max(1, Math.round(performance.now() - started)),
  };
}
