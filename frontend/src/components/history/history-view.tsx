'use client';

import { Clock3, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, PageSkeleton } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { DistributionBar, SentimentBadge } from '@/components/ui/sentiment';
import { summarize } from '@/lib/report';
import { categorize, confidenceOf, fmtDateTime, fmtInt, fmtPct } from '@/lib/sentiment';
import { removeAnalysis, updateAnalysis, useAnalysesState } from '@/lib/storage';
import type { Analysis } from '@/lib/types';

function TagEditor({ analysis }: { analysis: Analysis }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const { tags } = analysis;

  const add = async () => {
    const t = value.trim().toLowerCase().replace(/\s+/g, '-').slice(0, 40);
    if (t && !tags.includes(t)) {
      try { await updateAnalysis(analysis.id, { tags: [...tags, t] }); setError(''); }
      catch { setError('Etiket kaydedilemedi.'); return; }
    }
    setValue('');
    setAdding(false);
  };

  return (
    <div className="tag-editor">
      {tags.map((t) => (
        <span key={t} className="tag">
          {t}
          <button type="button" aria-label={`${t} etiketini kaldır`} onClick={() => { void updateAnalysis(analysis.id, { tags: tags.filter((x) => x !== t) }).then(() => setError('')).catch(() => setError('Etiket kaydedilemedi.')); }}><X size={12} /></button>
        </span>
      ))}
      {adding ? (
        <input
          autoFocus
          className="tag-input"
          value={value}
          aria-label="Yeni etiket"
          placeholder="etiket"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(false); }}
          onBlur={add}
        />
      ) : (
        <button type="button" className="tag-add" onClick={() => setAdding(true)}><Plus size={12} />Etiket</button>
      )}
      {error && <span className="error small" role="alert">{error}</span>}
    </div>
  );
}

export function HistoryView() {
  const state = useAnalysesState();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<'all' | Analysis['type']>('all');
  const [tag, setTag] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const analyses = useMemo(() => state?.analyses ?? [], [state]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    analyses.forEach((a) => a.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [analyses]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return analyses.filter((a) => {
      if (type !== 'all' && a.type !== type) return false;
      if (tag && !a.tags.includes(tag)) return false;
      if (q && !a.title.toLowerCase().includes(q) && !a.tags.some((t) => t.includes(q))) return false;
      return true;
    });
  }, [analyses, query, type, tag]);

  const header = <PageHeader eyebrow="GEÇMİŞ" title="Kaydedilen analizler" description="Eski bir analizi aç, etiketle ya da sil. “Geçmişe kaydet” kapalıyken yapılan tekli analizler burada görünmez." />;

  if (!state) return <>{header}<PageSkeleton /></>;

  return (
    <>
      {header}
      {!analyses.length ? (
        <EmptyState icon={Clock3} title="Henüz kayıtlı analiz yok" action={<Link className="btn-primary" href="/tekli">İlk analizi yap</Link>}>Yaptığın analizler burada listelenecek.</EmptyState>
      ) : (
        <section className="panel flush">
          {actionError && <div className="inline-error" role="alert">{actionError}</div>}
          <div className="toolbar">
            <label className="search"><Search size={16} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ad veya etiket ara…" aria-label="Geçmişte ara" /></label>
            <div className="pill-group">
              {([['all', 'Tümü'], ['batch', 'Toplu'], ['single', 'Tekli']] as const).map(([k, label]) => (
                <button key={k} type="button" className={`pill ${type === k ? 'on' : ''}`} aria-pressed={type === k} onClick={() => setType(k)}>{label}</button>
              ))}
            </div>
          </div>
          {allTags.length > 0 && (
            <div className="tag-bar">
              <span className="muted small tag-bar-label"><Tag size={14} />Etiketler</span>
              {allTags.map(([t, n]) => (
                <button key={t} type="button" className={`pill small ${tag === t ? 'on' : ''}`} aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>{t} · {n}</button>
              ))}
            </div>
          )}
          <div className="table-wrap borderless">
            <table className="table">
              <thead>
                <tr><th>Analiz</th><th className="w-type">Tür</th><th className="w-num">Yorum</th><th className="w-result">Sonuç</th><th className="w-tags">Etiket</th><th className="w-date">Tarih</th><th className="w-actions"><span className="sr-only">İşlemler</span></th></tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const href = a.type === 'batch' ? `/toplu/${a.id}` : `/tekli/${a.id}`;
                  let result;
                  if (a.type === 'batch') {
                    const s = summarize(a.items);
                    result = <DistributionBar counts={s.counts} total={s.total} height={10} />;
                  } else {
                    const p = a.items[0].p;
                    result = <SentimentBadge category={categorize(p)} suffix={fmtPct(confidenceOf(p))} />;
                  }
                  return (
                    <tr key={a.id}>
                      <td><Link className="row-title" href={href}>{a.type === 'single' ? `“${a.title}”` : a.title}</Link></td>
                      <td className="muted">{a.type === 'batch' ? 'Toplu' : 'Tekli'}</td>
                      <td>{fmtInt(a.items.length)}</td>
                      <td>{result}</td>
                      <td><TagEditor analysis={a} /></td>
                      <td className="muted nowrap">{fmtDateTime(a.createdAt)}</td>
                      <td>
                        {confirmId === a.id ? (
                          <span className="confirm">
                            <button type="button" className="btn-danger small" onClick={() => { void removeAnalysis(a.id).then(() => { setConfirmId(null); setActionError(''); }).catch(() => setActionError('Analiz silinemedi. API bağlantısını kontrol edip tekrar dene.')); }}>Sil</button>
                            <button type="button" className="btn-ghost small" onClick={() => setConfirmId(null)}>Vazgeç</button>
                          </span>
                        ) : (
                          <span className="row-actions">
                            <Link className="btn-secondary small" href={href}>Aç</Link>
                            <button type="button" className="icon-btn" aria-label="Sil" onClick={() => setConfirmId(a.id)}><Trash2 size={16} /></button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && <tr><td colSpan={7} className="muted center">Aramayla eşleşen analiz yok.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="pager"><span>{fmtInt(rows.length)} analiz · Silinen analizler geri alınamaz.</span></div>
        </section>
      )}
    </>
  );
}
