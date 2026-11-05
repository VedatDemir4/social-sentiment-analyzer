import { useEffect, useState } from 'react';
import { Activity, BarChart3, CircleHelp, Clock3, Layers, MessageSquareText } from 'lucide-react';
import { checkHealth } from '../lib/api';

const NAV = [
  { group: 'ANALİZ', items: [
    { page: 'tekli', label: 'Tekli analiz', icon: MessageSquareText },
    { page: 'toplu', label: 'Toplu analiz', icon: Layers },
  ] },
  { group: 'SONUÇLAR', items: [
    { page: 'raporlar', label: 'Raporlar', icon: BarChart3 },
    { page: 'gecmis', label: 'Geçmiş', icon: Clock3 },
  ] },
];

function ModelStatus() {
  const [health, setHealth] = useState({ status: 'checking' });
  useEffect(() => {
    let alive = true;
    checkHealth().then((h) => alive && setHealth(h));
    return () => { alive = false; };
  }, []);

  const view = {
    checking: { dot: 'dot-wait', title: 'Bağlantı kontrol ediliyor', sub: '' },
    demo: { dot: 'dot-demo', title: 'Demo modu', sub: 'Sözlük tabanlı tahmin · backend bağlı değil' },
    online: { dot: 'dot-ok', title: 'Model çevrimiçi', sub: health.model ? `${health.model.name} · v${health.model.version}` : 'Backend bağlı' },
    offline: { dot: 'dot-err', title: 'Backend’e ulaşılamıyor', sub: 'API adresini ve sunucuyu kontrol et' },
  }[health.status];

  return (
    <div className="model-status" role="status">
      <div className="model-status-title"><span className={`dot ${view.dot}`} aria-hidden="true" />{view.title}</div>
      {view.sub && <div className="model-status-sub">{view.sub}</div>}
    </div>
  );
}

export default function Sidebar({ page }) {
  return (
    <aside className="sidebar">
      <a className="brand" href="#/tekli">
        <span className="brand-mark"><Activity size={18} strokeWidth={2.2} /></span>
        <span>izlek<span className="brand-dot">.</span></span>
      </a>
      <nav aria-label="Ana menü">
        {NAV.map((section) => (
          <div className="nav-section" key={section.group}>
            <div className="nav-label">{section.group}</div>
            {section.items.map(({ page: id, label, icon: Icon }) => (
              <a key={id} href={`#/${id}`} className={`nav-item ${page === id ? 'active' : ''}`} aria-current={page === id ? 'page' : undefined}>
                <Icon size={18} />{label}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <ModelStatus />
        <a href="#/yardim" className={`nav-item ${page === 'yardim' ? 'active' : ''}`}><CircleHelp size={18} />Yardım</a>
      </div>
    </aside>
  );
}
