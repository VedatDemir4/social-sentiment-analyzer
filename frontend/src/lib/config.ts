// Uygulama genelindeki ayarlar.

// Backend adresi (.env.local içindeki NEXT_PUBLIC_API_URL). Boşsa uygulama DEMO modunda çalışır.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
export const API_V1 = `${API_URL}/api/v1`;
export const DEMO_MODE = !API_URL;

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? '';

// Model iki sınıflıdır (olumlu / olumsuz). Olumlu olasılığı bu aralıkta kalan
// yorumlar ayrı bir sınıf olarak değil, "Kararsız" olarak işaretlenir.
// Aralık eğitim verisinde seçildi: nötr tweet'ler de varken en yüksek doğruluğu bu veriyor.
// Değiştirirsen backend/app/ml/train.py içindeki UNCERTAIN_LOW/HIGH değerlerini de değiştir.
export const UNCERTAIN_BAND = { low: 0.25, high: 0.75 } as const;

export const LIMITS = {
  textMaxChars: 2000,
  batchMaxRows: 5000,
  fileMaxBytes: 10 * 1024 * 1024,
  batchChunkSize: 50,
} as const;

export const DEMO_MODEL = { name: 'Demo sözlük modeli', version: '0.1' } as const;
