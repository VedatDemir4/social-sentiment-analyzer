// Analiz geçmişini tarayıcıda (localStorage) saklayan küçük bir depo.
// Bileşenler React'in useSyncExternalStore'u ile abone olur. Sunucuda veri
// olmadığı için ilk çizimde `null` ("henüz yüklenmedi") döner.
// Backend ve veritabanı bağlandığında bu katmanın yerini API çağrıları alacak.
import { useSyncExternalStore } from 'react';
import { createSavedAnalysis, deleteSavedAnalysis, listSavedAnalyses, saveAnalysisFeedback, updateSavedAnalysis } from './api';
import { DEMO_MODE } from './config';
import type { Analysis, AnalysisPatch } from './types';

const KEY = 'izlek.analyses.v1';

export interface AnalysesState {
  analyses: Analysis[];
  /** false ise son yazma başarısız oldu (gizli pencere ya da kota dolu). */
  storageOk: boolean;
}

let state: AnalysesState | null = null;
const listeners = new Set<() => void>();
let backendLoadStarted = false;
let mutationVersion = 0;

/** Eski sürümlerin kayıtlarını bugünkü biçime getirir. */
export function migrateAnalyses(raw: unknown): Analysis[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((a): a is Analysis => Boolean(a) && typeof a === 'object' && typeof a.id === 'string' && Array.isArray(a.items))
    .map((a) => {
      const tags = Array.isArray(a.tags) ? a.tags : [];
      // v0.2'de dosyadan gelen toplu analizlerin kaynağı 'csv' idi; backend ile aynı ad: 'file'.
      if (a.type === 'batch' && (a.source as string) === 'csv') return { ...a, source: 'file', tags };
      return { ...a, tags };
    });
}

function load(): Analysis[] {
  try {
    return migrateAnalyses(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch {
    return [];
  }
}

function persist(list: Analysis[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false; // uygulama bellekte çalışmaya devam eder
  }
}

function getState(): AnalysesState {
  state ??= { analyses: load(), storageOk: true };
  return state;
}

function emit() {
  listeners.forEach((listener) => listener());
}

function loadBackendAnalyses() {
  if (DEMO_MODE || backendLoadStarted) return;
  backendLoadStarted = true;
  const startedAtVersion = mutationVersion;
  void listSavedAnalyses().then((analyses) => {
    if (startedAtVersion !== mutationVersion) return;
    state = { analyses, storageOk: true };
    emit();
  }).catch(() => {
    backendLoadStarted = false;
    // Keep the local cache available while the API is offline.
  });
}

function onFocus() {
  loadBackendAnalyses();
}

// Başka bir sekmede yapılan değişiklikleri de yansıtır.
function onStorage(event: StorageEvent) {
  if (event.key !== KEY) return;
  state = { analyses: load(), storageOk: getState().storageOk };
  emit();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);
  }
  listeners.add(listener);
  loadBackendAnalyses();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
    }
  };
}

/** Tüm analizler; tarayıcıdan okunana kadar `null`. */
export function useAnalysesState(): AnalysesState | null {
  return useSyncExternalStore(subscribe, getState, () => null);
}

function commit(updater: (prev: Analysis[]) => Analysis[]) {
  mutationVersion += 1;
  const analyses = updater(getState().analyses);
  state = { analyses, storageOk: persist(analyses) };
  emit();
}

export async function saveAnalysis(analysis: Analysis): Promise<Analysis> {
  const saved = DEMO_MODE ? analysis : await createSavedAnalysis(analysis);
  commit((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
  return saved;
}

export async function updateAnalysis(id: string, patch: AnalysisPatch): Promise<void> {
  if (!DEMO_MODE) {
    const existing = getState().analyses.find((item) => item.id === id);
    if (patch.tags) await updateSavedAnalysis(id, { tags: patch.tags });
    if (patch.feedback) {
      const predictionId = existing?.items[0]?.predictionId;
      if (predictionId === undefined) throw new Error('Geri bildirim için kayıtlı tahmin bulunamadı.');
      await saveAnalysisFeedback(id, predictionId, patch.feedback.label);
    }
  }
  commit((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
}

export async function removeAnalysis(id: string): Promise<void> {
  if (!DEMO_MODE) await deleteSavedAnalysis(id);
  commit((prev) => prev.filter((a) => a.id !== id));
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// --- Küçük kullanıcı tercihleri -----------------------------------------------

const prefListeners = new Set<() => void>();
// localStorage yazılamazsa (gizli pencere) tercih bu oturum boyunca bellekte tutulur.
const prefMemory = new Map<string, boolean>();

function subscribePref(listener: () => void) {
  prefListeners.add(listener);
  return () => prefListeners.delete(listener);
}

/** localStorage'da "1"/"0" olarak saklanan bir açık/kapalı tercih. */
export function useBooleanPref(key: string, defaultValue: boolean): [boolean, (value: boolean) => void] {
  const read = () => {
    const remembered = prefMemory.get(key);
    if (remembered !== undefined) return remembered;
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? defaultValue : raw === '1';
    } catch {
      return defaultValue;
    }
  };
  const value = useSyncExternalStore(subscribePref, read, () => defaultValue);
  const setValue = (next: boolean) => {
    try {
      localStorage.setItem(key, next ? '1' : '0');
    } catch {
      prefMemory.set(key, next);
    }
    prefListeners.forEach((listener) => listener());
  };
  return [value, setValue];
}
