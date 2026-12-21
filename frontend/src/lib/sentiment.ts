import { UNCERTAIN_BAND } from './config';
import type { SentimentCategory } from './types';

// Ekranda gösterilen üç kategori. Model yalnızca positive/negative üretir;
// "uncertain" olumlu olasılığından ve UNCERTAIN_BAND eşiğinden hesaplanır.
export const CATEGORIES: Record<SentimentCategory, { key: SentimentCategory; label: string; className: 'pos' | 'unc' | 'neg' }> = {
  positive: { key: 'positive', label: 'Olumlu', className: 'pos' },
  uncertain: { key: 'uncertain', label: 'Kararsız', className: 'unc' },
  negative: { key: 'negative', label: 'Olumsuz', className: 'neg' },
};
export const CATEGORY_ORDER: SentimentCategory[] = ['positive', 'uncertain', 'negative'];

export function categorize(probPositive: number, band: { low: number; high: number } = UNCERTAIN_BAND): SentimentCategory {
  if (probPositive >= band.low && probPositive <= band.high) return 'uncertain';
  return probPositive > band.high ? 'positive' : 'negative';
}

export function confidenceOf(probPositive: number): number {
  return Math.max(probPositive, 1 - probPositive);
}

const intFormat = new Intl.NumberFormat('tr-TR');
export const fmtInt = (n: number): string => intFormat.format(n);
// Türkçede yüzde işareti başa yazılır: %92
export const fmtPct = (ratio: number): string => `%${Math.round(ratio * 100)}`;
// Türkçe ondalık ayracı virgüldür: 0,9400 (Excel'e aktarılan sayılar için).
const decimalFormat = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 4, maximumFractionDigits: 4, useGrouping: false });
export const fmtDecimal = (n: number): string => decimalFormat.format(n);

export function fmtDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export function fmtDay(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
