'use client';

import { useEffect, useState } from 'react';
import { checkHealth, type Health } from '@/lib/api';

type Status = Health | { status: 'checking' };

export function ModelStatus() {
  const [health, setHealth] = useState<Status>({ status: 'checking' });

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      checkHealth().then((h) => {
        if (alive) setHealth(h);
      });
    };
    refresh();
    // Backend sonradan açılırsa sekmeye dönüldüğünde durum güncellenir.
    window.addEventListener('focus', refresh);
    return () => {
      alive = false;
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const view = {
    checking: { dot: 'dot-wait', title: 'Bağlantı kontrol ediliyor', sub: '' },
    demo: { dot: 'dot-demo', title: 'Demo modu', sub: 'Sözlük tabanlı tahmin · backend bağlı değil' },
    online: {
      dot: 'dot-ok',
      title: 'Backend bağlı',
      sub: health.status === 'online' && health.model ? `${health.model.name} · v${health.model.version}` : 'Henüz aktif model yok',
    },
    offline: { dot: 'dot-err', title: 'Backend’e ulaşılamıyor', sub: 'API adresini ve sunucuyu kontrol et' },
  }[health.status];

  return (
    <div className="model-status" role="status">
      <div className="model-status-title"><span className={`dot ${view.dot}`} aria-hidden="true" />{view.title}</div>
      {view.sub && <div className="model-status-sub">{view.sub}</div>}
    </div>
  );
}
