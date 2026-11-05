import { useState } from 'react';
import { AlertTriangle, Check, MessageSquareText, Sparkles } from 'lucide-react';
import { analyzeText } from '../lib/api';
import { LIMITS } from '../lib/config';
import { newId } from '../lib/storage';
import { CATEGORIES, fmtInt, fmtPct } from '../lib/sentiment';
import { HighlightedText, PageHeader, ProbabilityGauge } from '../components/ui';

const EXAMPLES = [
  { label: 'Olumlu', text: "Just got my order and it's amazing!! Super fast shipping and great quality :) #happy" },
  { label: 'Olumsuz', text: "@support the app keeps crashing after the update 😡 can't log in for 3 days, sooo frustrating!!" },
  { label: 'Kararsız', text: "The package arrived today, haven't opened it yet." },
  { label: 'İronik', text: 'Oh great, another update that breaks everything. Just what I needed today.' },
];

const PLATFORMS = ['X (Twitter)', 'Instagram', 'YouTube', 'Reddit', 'Diğer'];
const SAVE_PREF_KEY = 'izlek.saveSingle';

function readSavePref() {
  try { return localStorage.getItem(SAVE_PREF_KEY) !== '0'; } catch { return true; }
}

function FeatureChips({ features }) {
  const chips = [];
  if (features.emojis) chips.push(`Emoji · ${features.emojis}`);
  if (features.emoticons?.length) chips.push(`Duygu ifadesi · ${features.emoticons.join(' ')}`);
  if (features.mentions) chips.push(`@mention · ${features.mentions}`);
  if (features.hashtags?.length) chips.push(`#hashtag · ${features.hashtags.map((h) => `#${h}`).join(' ')}`);
  if (features.urls) chips.push(`Link · ${features.urls}`);
  features.elongations?.forEach((e) => chips.push(`Harf uzatma · ${e.from} → ${e.to}`));
  if (features.exclamations) chips.push(`Ünlem · ${features.exclamations}`);
  if (features.htmlEntities) chips.push(`HTML kodu · ${features.htmlEntities}`);
  if (!chips.length) return <p className="muted small">Emoji, etiket, link gibi özel bir öğe bulunmadı.</p>;
  return <div className="chips">{chips.map((c) => <span key={c} className="chip">{c}</span>)}</div>;
}

export default function SingleAnalysis({ saved, onSave, onUpdate }) {
  const [text, setText] = useState(saved?.items[0]?.text ?? '');
  const [platform, setPlatform] = useState(saved?.items[0]?.platform ?? '');
  const [saveToHistory, setSaveToHistory] = useState(readSavePref);
  const [status, setStatus] = useState(saved ? 'done' : 'idle');
  const [result, setResult] = useState(saved?.result ?? null);
  const [error, setError] = useState('');
  const [savedId, setSavedId] = useState(saved?.id ?? null);
  const [feedback, setFeedback] = useState(saved?.feedback?.label ?? null);
  const [askFeedback, setAskFeedback] = useState(false);

  const toggleSave = (value) => {
    setSaveToHistory(value);
    try { localStorage.setItem(SAVE_PREF_KEY, value ? '1' : '0'); } catch { /* yok say */ }
  };

  const analyze = async () => {
    const trimmed = text.trim();
    if (!trimmed) { setError('Analiz için önce bir yorum yaz.'); setStatus('idle'); return; }
    setError('');
    setStatus('loading');
    setFeedback(null);
    setAskFeedback(false);
    try {
      const r = await analyzeText(trimmed);
      setResult(r);
      setStatus('done');
      if (saveToHistory) {
        const id = newId();
        onSave({
          id,
          type: 'single',
          title: trimmed.length > 90 ? `${trimmed.slice(0, 90)}…` : trimmed,
          source: 'text',
          createdAt: new Date().toISOString(),
          model: r.model,
          items: [{ text: trimmed, p: r.prob_positive, platform }],
          result: r,
          tags: [],
        });
        setSavedId(id);
      } else {
        setSavedId(null);
      }
    } catch (err) {
      setError(err.message);
      setStatus('error');
    }
  };

  const reset = () => { setText(''); setResult(null); setStatus('idle'); setError(''); setSavedId(null); setFeedback(null); };

  const sendFeedback = (label) => {
    setFeedback(label);
    setAskFeedback(false);
    if (savedId) onUpdate(savedId, { feedback: { label, at: new Date().toISOString() } });
  };

  const cat = result ? CATEGORIES[result.category] : null;

  return (
    <>
      <PageHeader eyebrow="TEKLİ ANALİZ" title="Bir yorumun duygusunu incele" description="İngilizce bir sosyal medya yorumu yapıştır; modelin kararını ve buna neyin yol açtığını gör." />
      <div className="two-col">
        <section className="panel">
          <h2 className="panel-title">Yorum</h2>
          <div className="field">
            <label htmlFor="comment" className="field-label">YORUM METNİ (İNGİLİZCE)</label>
            <textarea id="comment" value={text} maxLength={LIMITS.textMaxChars} onChange={(e) => setText(e.target.value)} placeholder="Paste an English tweet or comment here…" rows={6} />
            <div className="field-meta"><span>Kişisel bilgi içeren yorumları paylaşmamaya dikkat et.</span><span>{fmtInt(text.length)} / {fmtInt(LIMITS.textMaxChars)}</span></div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="platform" className="field-label">PLATFORM (İSTEĞE BAĞLI)</label>
              <select id="platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                <option value="">Seçilmedi</option>
                {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="field">
              <span className="field-label">KAYIT</span>
              <label className="check"><input type="checkbox" checked={saveToHistory} onChange={(e) => toggleSave(e.target.checked)} />Sonucu geçmişe kaydet</label>
            </div>
          </div>
          <div className="examples">
            <span>Örnek dene:</span>
            {EXAMPLES.map((ex) => <button key={ex.label} type="button" className="pill" onClick={() => setText(ex.text)}>{ex.label}</button>)}
          </div>
          {error && status !== 'error' && <div className="inline-error" role="alert">{error}</div>}
          <div className="panel-footer">
            <button type="button" className="btn-ghost" onClick={reset}>Temizle</button>
            <button type="button" className="btn-primary" onClick={analyze} disabled={status === 'loading'}>
              <Sparkles size={16} className="accent" />{status === 'loading' ? 'Analiz ediliyor…' : 'Analiz et'}
            </button>
          </div>
        </section>

        <section className="panel result-panel" aria-live="polite">
          {status === 'idle' && (
            <div className="empty-state">
              <span className="empty-icon"><MessageSquareText size={22} /></span>
              <strong>Henüz analiz yok</strong>
              <p>Bir yorum yazıp “Analiz et”e bas. Sonuç burada görünecek.</p>
            </div>
          )}
          {status === 'loading' && (
            <div className="skeleton" aria-label="Analiz ediliyor">
              <span style={{ width: '45%', height: 28 }} />
              <span style={{ height: 12 }} />
              <span style={{ width: '90%' }} />
              <span style={{ width: '75%' }} />
            </div>
          )}
          {status === 'error' && (
            <div className="error-box" role="alert">
              <div className="error-title"><AlertTriangle size={18} />Analiz yapılamadı</div>
              <p>{error} Yorumun silinmedi.</p>
              <button type="button" className="btn-secondary" onClick={analyze}>Tekrar dene</button>
            </div>
          )}
          {status === 'done' && result && (
            <div className="result">
              <div className="result-head">
                <div>
                  <div className="field-label">DUYGU</div>
                  <div className="result-label"><i className={`swatch big seg-${cat.className}`} aria-hidden="true" />{cat.label}</div>
                </div>
                <div className="result-conf">
                  <div className="muted small">Güven</div>
                  <div className="result-number">{fmtPct(result.confidence)}</div>
                </div>
              </div>
              <ProbabilityGauge probPositive={result.prob_positive} />
              <p className="muted small">Olumlu olasılığı {fmtPct(result.prob_positive)} · olumsuz olasılığı {fmtPct(1 - result.prob_positive)}</p>

              <div className="block">
                <div className="field-label">KARARI ETKİLEYEN İFADELER</div>
                <HighlightedText text={text.trim()} highlights={result.highlights} />
                <div className="muted small">Mavi olumlu, turuncu olumsuz yönde etkiler; koyu vurgu etkisi daha güçlü olandır.</div>
              </div>

              <div className="block">
                <div className="field-label">METİNDE BULUNANLAR</div>
                <FeatureChips features={result.features} />
              </div>

              <details className="block details">
                <summary>Ön işleme sonrası metin</summary>
                <code className="normalized">{result.normalized_text}</code>
              </details>

              <div className="result-foot">
                <span className="muted small">{result.model?.name} · v{result.model?.version} · {result.latency_ms} ms</span>
                {feedback ? (
                  <span className="success small"><Check size={14} /> Geri bildirim kaydedildi: aslında {feedback === 'positive' ? 'olumlu' : 'olumsuz'}</span>
                ) : askFeedback ? (
                  <span className="feedback-row">
                    <button type="button" className="btn-secondary small" onClick={() => sendFeedback('positive')}>Aslında olumlu</button>
                    <button type="button" className="btn-secondary small" onClick={() => sendFeedback('negative')}>Aslında olumsuz</button>
                  </span>
                ) : (
                  <button type="button" className="btn-secondary small" onClick={() => setAskFeedback(true)}>Sonuç yanlış mı?</button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
