import { UNCERTAIN_BAND } from './config';

// Ekranda gösterilen üç kategori. Model yalnızca positive/negative üretir;
// "uncertain" olumlu olasılığından ve UNCERTAIN_BAND eşiğinden hesaplanır.
export const CATEGORIES = {
  positive: { key: 'positive', label: 'Olumlu', className: 'pos' },
  uncertain: { key: 'uncertain', label: 'Kararsız', className: 'unc' },
  negative: { key: 'negative', label: 'Olumsuz', className: 'neg' },
};
export const CATEGORY_ORDER = ['positive', 'uncertain', 'negative'];

export function categorize(probPositive, band = UNCERTAIN_BAND) {
  if (probPositive >= band.low && probPositive <= band.high) return 'uncertain';
  return probPositive > band.high ? 'positive' : 'negative';
}

export function confidenceOf(probPositive) {
  return Math.max(probPositive, 1 - probPositive);
}

const intFormat = new Intl.NumberFormat('tr-TR');
export const fmtInt = (n) => intFormat.format(n);
// Türkçede yüzde işareti başa yazılır: %92
export const fmtPct = (ratio) => `%${Math.round(ratio * 100)}`;

export function fmtDateTime(iso) {
  try {
    return new Date(iso).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export function fmtDay(isoDay) {
  const [y, m, d] = isoDay.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}
