import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    // Tarih testleri saat dilimine duyarlıdır; UTC'nin gerisindeki bir dilimde çalıştırılır.
    env: { TZ: 'America/New_York' },
  },
});
