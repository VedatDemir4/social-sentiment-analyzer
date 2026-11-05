import { useCallback, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import Sidebar from './components/Sidebar';
import { DEMO_MODE } from './lib/config';
import { loadAnalyses, persistAnalyses } from './lib/storage';
import SingleAnalysis from './pages/SingleAnalysis';
import BatchUpload from './pages/BatchUpload';
import BatchResults from './pages/BatchResults';
import Reports from './pages/Reports';
import History from './pages/History';
import Help from './pages/Help';

const TITLES = {
  tekli: ['Analiz', 'Tekli analiz'],
  toplu: ['Analiz', 'Toplu analiz'],
  raporlar: ['Sonuçlar', 'Raporlar'],
  gecmis: ['Sonuçlar', 'Geçmiş'],
  yardim: ['Destek', 'Yardım'],
};

// Basit hash yönlendirme: #/tekli, #/toplu, #/toplu/<id>, #/raporlar/<id>, #/gecmis, #/yardim
function readRoute() {
  const [page, id] = window.location.hash.replace(/^#\/?/, '').split('/');
  return { page: TITLES[page] ? page : 'tekli', id: id ? decodeURIComponent(id) : null };
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [analyses, setAnalyses] = useState(loadAnalyses);
  const [storageOk, setStorageOk] = useState(true);

  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const commit = useCallback((updater) => {
    setAnalyses((prev) => {
      const next = updater(prev);
      setStorageOk(persistAnalyses(next));
      return next;
    });
  }, []);

  const saveAnalysis = useCallback((a) => commit((prev) => [a, ...prev]), [commit]);
  const updateAnalysis = useCallback((id, patch) => commit((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a))), [commit]);
  const removeAnalysis = useCallback((id) => commit((prev) => prev.filter((a) => a.id !== id)), [commit]);

  const { page, id } = route;
  const [section, title] = TITLES[page];
  const current = id ? analyses.find((a) => a.id === id) : null;

  let content;
  if (page === 'tekli') content = <SingleAnalysis key={id || 'new'} saved={current?.type === 'single' ? current : null} onSave={saveAnalysis} onUpdate={updateAnalysis} />;
  else if (page === 'toplu') content = id ? <BatchResults analysis={current} onUpdate={updateAnalysis} /> : <BatchUpload onSave={saveAnalysis} />;
  else if (page === 'raporlar') content = <Reports analyses={analyses} id={id} />;
  else if (page === 'gecmis') content = <History analyses={analyses} onRemove={removeAnalysis} onUpdate={updateAnalysis} />;
  else content = <Help />;

  return (
    <div className="app-shell">
      <Sidebar page={page} />
      <main className="main">
        <header className="topbar">
          <div className="crumb">{section} <span aria-hidden="true">/</span> <b>{title}</b></div>
          {DEMO_MODE && <a className="demo-pill" href="#/yardim"><Sparkles size={14} /> Demo modu</a>}
        </header>
        {!storageOk && (
          <div className="storage-warning" role="alert">Tarayıcı depolamasına yazılamadı (gizli pencere veya kota dolu). Analizler sayfa yenilenince kaybolur.</div>
        )}
        <div className="content">{content}</div>
        <footer className="footer">
          <span>İzlek · İngilizce sosyal medya yorumları için duygu analizi</span>
          <span>v0.2</span>
        </footer>
      </main>
    </div>
  );
}
