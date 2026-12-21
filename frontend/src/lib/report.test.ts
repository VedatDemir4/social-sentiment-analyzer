import { describe, expect, it } from 'vitest';
import { byDay, byPlatform, summarize, toDayKey, topWords } from './report';

describe('toDayKey', () => {
  // vitest.config.mts testleri America/New_York saat diliminde çalıştırır:
  // eski sürüm "2026-10-28" değerini UTC sayıp 27 Ekim'e kaydırıyordu.
  it('ISO tarihi saat dilimine göre kaydırmaz', () => {
    expect(toDayKey('2026-10-28')).toBe('2026-10-28');
    expect(toDayKey('2026-10-28T23:30:00Z')).toBe('2026-10-28');
    expect(toDayKey('2026-1-5 08:00')).toBe('2026-01-05');
  });

  it('Türkçe gün.ay.yıl biçimini okur', () => {
    expect(toDayKey('28.10.2026')).toBe('2026-10-28');
    expect(toDayKey('5.1.2026 14:00')).toBe('2026-01-05');
  });

  it('eğik çizgili biçimde günü ve ayı ayırt eder', () => {
    expect(toDayKey('28/10/2026')).toBe('2026-10-28');
    expect(toDayKey('10/28/2026')).toBe('2026-10-28');
  });

  it('geçersiz ya da boş değerleri reddeder', () => {
    expect(toDayKey('31.02.2026')).toBeNull();
    expect(toDayKey('dün')).toBeNull();
    expect(toDayKey('')).toBeNull();
    expect(toDayKey(undefined)).toBeNull();
  });
});

const items = [
  { text: 'great product love it', p: 0.9, date: '2026-10-28', platform: 'X' },
  { text: 'terrible refund waiting', p: 0.1, date: '28.10.2026', platform: 'X' },
  { text: 'arrived today', p: 0.5, date: '2026-10-29', platform: 'Instagram' },
];

describe('rapor hesapları', () => {
  it('özetler ve net skoru hesaplar', () => {
    const s = summarize(items);
    expect(s.counts).toEqual({ positive: 1, uncertain: 1, negative: 1 });
    expect(s.netScore).toBe(0);
    expect(s.avgPositive).toBeCloseTo(0.5);
  });

  it('farklı biçimlerdeki aynı günü birleştirir', () => {
    expect(byDay(items).map((d) => [d.day, d.total])).toEqual([['2026-10-28', 2], ['2026-10-29', 1]]);
  });

  it('platformları yorum sayısına göre sıralar', () => {
    expect(byPlatform(items).map((p) => p.platform)).toEqual(['X', 'Instagram']);
  });

  it('kategoride öne çıkan kelimeleri bulur, durak kelimeleri atlar', () => {
    const words = topWords(items, 'negative').map((w) => w.word);
    expect(words).toContain('refund');
    expect(words).not.toContain('it');
  });
});
