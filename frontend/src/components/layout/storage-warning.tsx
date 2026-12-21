'use client';

import { useAnalysesState } from '@/lib/storage';

export function StorageWarning() {
  const storage = useAnalysesState();
  if (!storage || storage.storageOk) return null;
  return (
    <div className="storage-warning" role="alert">
      Tarayıcı depolamasına yazılamadı (gizli pencere veya kota dolu). Analizler sayfa yenilenince kaybolur.
    </div>
  );
}
