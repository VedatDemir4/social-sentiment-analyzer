// Uygulama genelindeki ayarlar.

// Backend adresi (.env dosyasındaki VITE_API_URL). Boşsa uygulama DEMO modunda çalışır.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const DEMO_MODE = !API_URL;

// Model iki sınıflıdır (olumlu / olumsuz). Olumlu olasılığı bu aralıkta kalan
// yorumlar ayrı bir sınıf olarak değil, "Kararsız" olarak işaretlenir.
export const UNCERTAIN_BAND = { low: 0.4, high: 0.6 };

export const LIMITS = {
  textMaxChars: 2000,
  batchMaxRows: 5000,
  fileMaxBytes: 10 * 1024 * 1024,
  batchChunkSize: 50,
};

export const DEMO_MODEL = { name: 'Demo sözlük modeli', version: '0.1' };
