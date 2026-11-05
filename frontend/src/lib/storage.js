// Analiz geçmişini tarayıcıda (localStorage) saklar. Backend ve veritabanı
// kurulduğunda bu katmanın yerini API çağrıları alacak.
const KEY = 'izlek.analyses.v1';

export function loadAnalyses() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistAnalyses(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false; // gizli pencere veya kota dolu: uygulama bellekte çalışmaya devam eder
  }
}

export function newId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
