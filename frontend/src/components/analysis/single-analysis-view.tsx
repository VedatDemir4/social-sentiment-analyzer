'use client';

import { Check, MessageSquareText, Sparkles, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { EmptyState, PageSkeleton } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { HighlightedText, ProbabilityGauge } from '@/components/ui/sentiment';
import { analyzeText } from '@/lib/api';
import { LIMITS } from '@/lib/config';
import { CATEGORIES, fmtInt, fmtPct } from '@/lib/sentiment';
import { newId, saveAnalysis, updateAnalysis, useAnalysesState, useBooleanPref } from '@/lib/storage';
import type { AnalysisResult, SentimentLabel, SingleAnalysis, TextFeatures } from '@/lib/types';

const EXAMPLES = [
  { label: 'Olumlu', text: "Just got my order and it's amazing!! Super fast shipping and great quality :) #happy" },
  { label: 'Olumsuz', text: "@support the app keeps crashing after the update 😡 can't log in for 3 days, sooo frustrating!!" },
  { label: 'Kararsız', text: "The package arrived today, haven't opened it yet." },
  { label: 'İronik', text: 'Oh great, another update that breaks everything. Just what I needed today.' },
];

const PLATFORMS = ['X', 'Instagram', 'YouTube', 'Reddit', 'Diğer'];

type Status = 'idle' | 'loading' | 'done' | 'error';

function FeatureChips({ features }: { features: TextFeatures }) {
  const chips: string[] = [];
  if (features.emojis) chips.push(`Emoji · ${features.emojis}`);
  if (features.emoticons.length) chips.push(`Duygu ifadesi · ${features.emoticons.join(' ')}`);
  if (features.mentions) chips.push(`@mention · ${features.mentions}`);
  if (features.hashtags.length) chips.push(`#hashtag · ${features.hashtags.map((h) => `#${h}`).join(' ')}`);
  if (features.urls) chips.push(`Link · ${features.urls}`);
  features.elongations.forEach((e) => chips.push(`Harf uzatma · ${e.from} → ${e.to}`));
  if (features.exclamations) chips.push(`Ünlem · ${features.exclamations}`);
  if (features.htmlEntities) chips.push(`HTML kodu · ${features.htmlEntities}`);
  if (!chips.length) return <p className="muted small">Emoji, etiket, link gibi özel bir öğe bulunmadı.</p>;
  return <div className="chips">{chips.map((c) => <span key={c} className="chip">{c}</span>)}</div>;
}

/** /tekli/[id]: kayıtlı bir tekli analizi açar. */
export function SavedSingleAnalysisView({ id }: { id: string }) {
  const state = useAnalysesState();
  if (!state) return <PageSkeleton />;
  const saved = state.analyses.find((a): a is SingleAnalysis => a.id === id && a.type === 'single');
  if (!saved) {
    return (
      <EmptyState icon={MessageSquareText} title="Analiz bulunamadı" action={<Link className="btn-secondary" href="/gecmis">Geçmişe dön</Link>}>
        Bu analiz silinmiş ya da bu tarayıcıda kayıtlı değil.
      </EmptyState>
    );
  }
  return <SingleAnalysisView key={saved.id} saved={saved} />;
}

export function SingleAnalysisView({ saved }: { saved?: SingleAnalysis }) {
  const [text, setText] = useState(saved?.items[0]?.text ?? '');
  const [platform, setPlatform] = useState(saved?.items[0]?.platform ?? '');
  const [saveToHistory, setSaveToHistory] = useBooleanPref('izlek.saveSingle', true);
  const [status, setStatus] = useState<Status>(saved ? 'done' : 'idle');
  const [result, setResult] = useState<AnalysisResult | null>(saved?.result ?? null);
  // Vurguların konumları bu metne göredir; kutudaki metin sonradan değişse de kaymaz.
  const [analyzedText, setAnalyzedText] = useState(saved?.items[0]?.text ?? '');
  const [error, setError] = useState('');
  const [savedId, setSavedId] = useState<string | null>(saved?.id ?? null);
  const [feedback, setFeedback] = useState<SentimentLabel | null>(saved?.feedback?.label ?? null);
  const [askFeedback, setAskFeedback] = useState(false);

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
      setAnalyzedText(trimmed);
      setStatus('done');
      if (saveToHistory) {
        const saved = await saveAnalysis({
          id: newId(),
          type: 'single',
          title: trimmed.length > 90 ? `${trimmed.slice(0, 90)}…` : trimmed,
          source: 'text',
          createdAt: new Date().toISOString(),
          model: r.model,
          items: [{ text: trimmed, p: r.prob_positive, platform }],
          result: r,
          tags: [],
        });
        setSavedId(saved.id);
      } else {
        setSavedId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beklenmeyen bir hata oluştu.');
      setStatus('error');
    }
  };

  const reset = () => { setText(''); setResult(null); setStatus('idle'); setError(''); setSavedId(null); setFeedback(null); };

  const sendFeedback = async (label: SentimentLabel) => {
    setAskFeedback(false);
    try {
      if (savedId) await updateAnalysis(savedId, { feedback: { label, at: new Date().toISOString() } });
      setFeedback(label);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Geri bildirim kaydedilemedi.');
    }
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
              <label className="check"><input type="checkbox" checked={saveToHistory} onChange={(e) => setSaveToHistory(e.target.checked)} />Sonucu geçmişe kaydet</label>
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
              <div className="error-title"><TriangleAlert size={18} />Analiz yapılamadı</div>
              <p>{error} Yorumun silinmedi.</p>
              <button type="button" className="btn-secondary" onClick={analyze}>Tekrar dene</button>
            </div>
          )}
          {status === 'done' && result && cat && (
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
                <HighlightedText text={analyzedText} highlights={result.highlights} />
                {text.trim() !== analyzedText && <div className="muted small">Metni değiştirdin; sonuç önceki metne ait. Güncellemek için yeniden analiz et.</div>}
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
                ) : !savedId ? (
                  <span className="muted small">Geri bildirim vermek için “Sonucu geçmişe kaydet” açık olmalı.</span>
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
