import { describe, expect, it } from 'vitest';
import { demoAnalyze } from './demo-model';
import { categorize, confidenceOf, fmtDecimal, fmtPct } from './sentiment';

describe('categorize', () => {
  it('%25–75 bandını (sınırlar dahil) kararsız sayar', () => {
    expect(categorize(0.25)).toBe('uncertain');
    expect(categorize(0.75)).toBe('uncertain');
    expect(categorize(0.76)).toBe('positive');
    expect(categorize(0.24)).toBe('negative');
  });

  it('güven, baskın sınıfın olasılığıdır', () => {
    expect(confidenceOf(0.2)).toBeCloseTo(0.8);
  });
});

describe('biçimlendirme', () => {
  it('Türkçe yüzde ve ondalık yazar', () => {
    expect(fmtPct(0.923)).toBe('%92');
    expect(fmtDecimal(0.94)).toBe('0,9400');
  });
});

describe('demo modeli', () => {
  it('açık olumlu ve olumsuz yorumları ayırt eder', () => {
    expect(demoAnalyze('I love it, amazing!').category).toBe('positive');
    expect(demoAnalyze('Worst service ever, so rude').category).toBe('negative');
  });

  it('olumsuzlamayı ve ironiyi hesaba katar', () => {
    expect(demoAnalyze("I don't love it").label).toBe('negative');
    expect(demoAnalyze('Oh great, another update. Just what I needed.').label).toBe('negative');
  });

  it('vurgu konumları metinle örtüşür', () => {
    const text = '@support the app keeps crashing 😡';
    for (const h of demoAnalyze(text).highlights) expect(text.slice(h.start, h.end)).toBe(h.text);
  });
});
