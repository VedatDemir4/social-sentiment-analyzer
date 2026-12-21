import { describe, expect, it } from 'vitest';
import { migrateAnalyses } from './storage';

describe('migrateAnalyses', () => {
  it("v0.2'deki 'csv' kaynağını 'file' yapar", () => {
    const [a] = migrateAnalyses([{ id: 'x', type: 'batch', source: 'csv', title: 't', items: [], tags: [] }]);
    expect(a.source).toBe('file');
  });

  it('bozuk kayıtları atlar, eksik etiket listesini tamamlar', () => {
    const out = migrateAnalyses([null, 'x', { id: 1 }, { id: 'ok', type: 'single', source: 'text', items: [] }]);
    expect(out).toHaveLength(1);
    expect(out[0].tags).toEqual([]);
  });

  it('dizi olmayan veride boş liste döner', () => {
    expect(migrateAnalyses({})).toEqual([]);
  });
});
