'use client';

import { ChartColumn, Download, Layers, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { EmptyState, PageSkeleton } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { DistributionBar, SentimentBadge } from '@/components/ui/sentiment';
import { CountShare, StatCard } from '@/components/ui/stat-card';
import { downloadText, toCSV } from '@/lib/csv';
import { summarize } from '@/lib/report';
import { categorize, CATEGORIES, CATEGORY_ORDER, confidenceOf, fmtDateTime, fmtDecimal, fmtInt, fmtPct } from '@/lib/sentiment';
import { useAnalysesState } from '@/lib/storage';
import type { BatchAnalysis, SentimentCategory } from '@/lib/types';

const PAGE_SIZE = 20;

/** /toplu/[id]: kayıtlı bir toplu analizin sonuçları. */
export function BatchResultsView({ id }: { id: string }) {
  const state = useAnalysesState();
  if (!state) return <PageSkeleton />;
  const analysis = state.analyses.find((a): a is BatchAnalysis => a.id === id && a.type === 'batch');
  if (!analysis) {
    return (
      <EmptyState icon={Layers} title="Analiz bulunamadı" action={<Link className="btn-secondary" href="/gecmis">Geçmişe dön</Link>}>
        Bu analiz silinmiş ya da bu tarayıcıda kayıtlı değil.
      </EmptyState>
    );
  }
  return <BatchResults key={analysis.id} analysis={analysis} />;
}

function BatchResults({ analysis }: { analysis: BatchAnalysis }) {
  const [filter, setFilter] = useState<SentimentCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState('');
  const [sort, setSort] = useState<'file' | 'neg' | 'pos'>('file');
  const [page, setPage] = useState(0);

  const { items } = analysis;
  const summary = useMemo(() => summarize(items), [items]);
  const platforms = useMemo(() => [...new Set(items.map((i) => i.platform).filter((p): p is string => Boolean(p)))], [items]);
  const hasDates = items.some((i) => i.date);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = items.map((it, index) => ({ ...it, index, category: categorize(it.p) }));
    if (filter !== 'all') rows = rows.filter((r) => r.category === filter);
    if (platform) rows = rows.filter((r) => r.platform === platform);
    if (q) rows = rows.filter((r) => r.text.toLowerCase().includes(q));
    if (sort === 'neg') rows.sort((a, b) => a.p - b.p);
    if (sort === 'pos') rows.sort((a, b) => b.p - a.p);
    return rows;
  }, [items, filter, platform, query, sort]);

  const isFiltered = filtered.length !== items.length;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  // Filtre değişince ilk sayfaya dön.
  const changeFilter = <T,>(setter: (value: T) => void) => (value: T) => { setter(value); setPage(0); };

  const exportCsv = () => {
    const headers = ['text', 'sentiment', 'prob_positive', 'confidence', ...(hasDates ? ['date'] : []), ...(platforms.length ? ['platform'] : [])];
    const rows = filtered.map((r) => [
      r.text,
      CATEGORIES[r.category].label,
      fmtDecimal(r.p),
      fmtDecimal(confidenceOf(r.p)),
      ...(hasDates ? [r.date] : []),
      ...(platforms.length ? [r.platform] : []),
    ]);
    downloadText(`${analysis.title.replace(/\.[^.]+$/, '')}_sonuclar.csv`, toCSV(headers, rows));
  };

  return (
    <>
      <PageHeader
        eyebrow="TOPLU ANALİZ · TAMAMLANDI"
        title={analysis.title}
        description={<>{fmtInt(summary.total)} yorum · {fmtDateTime(analysis.createdAt)}{analysis.tags.length > 0 && <> · {analysis.tags.map((t) => <span key={t} className="tag">{t}</span>)}</>}</>}
        actions={(
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={exportCsv}
              title={isFiltered ? 'Yalnızca filtreyle eşleşen yorumlar aktarılır' : 'Tüm yorumlar aktarılır'}
            >
              <Download size={16} />Dışa aktar (CSV{isFiltered ? ` · ${fmtInt(filtered.length)}` : ''})
            </button>
            <Link className="btn-primary" href={`/raporlar/${analysis.id}`}><ChartColumn size={16} className="accent" />Raporu aç</Link>
          </>
        )}
      />

      <section className="panel stack">
        <DistributionBar counts={summary.counts} total={summary.total} height={14} />
        <div className="stat-grid">
          {CATEGORY_ORDER.map((k) => (
            <button key={k} type="button" className={`stat-button ${filter === k ? 'selected' : ''}`} onClick={() => changeFilter(setFilter)(filter === k ? 'all' : k)} aria-pressed={filter === k}>
              <StatCard tone={CATEGORIES[k].className} label={CATEGORIES[k].label} value={<CountShare count={summary.counts[k]} total={summary.total} />} sub={k === 'uncertain' ? 'Elle kontrol önerilir' : null} />
            </button>
          ))}
          <StatCard label="Net duygu" value={`${summary.netScore > 0 ? '+' : ''}${summary.netScore}`} sub="Olumlu payı − olumsuz payı" />
        </div>
      </section>

      <section className="panel flush">
        <div className="toolbar">
          <label className="search"><Search size={16} /><input value={query} onChange={(e) => changeFilter(setQuery)(e.target.value)} placeholder="Yorumlarda ara…" aria-label="Yorumlarda ara" /></label>
          <div className="pill-group">
            <button type="button" className={`pill ${filter === 'all' ? 'on' : ''}`} aria-pressed={filter === 'all'} onClick={() => changeFilter(setFilter)('all')}>Tümü · {fmtInt(summary.total)}</button>
            {CATEGORY_ORDER.map((k) => (
              <button key={k} type="button" className={`pill ${filter === k ? 'on' : ''}`} aria-pressed={filter === k} onClick={() => changeFilter(setFilter)(k)}>{CATEGORIES[k].label}</button>
            ))}
          </div>
          {platforms.length > 0 && (
            <select aria-label="Platform" value={platform} onChange={(e) => changeFilter(setPlatform)(e.target.value)}>
              <option value="">Tüm platformlar</option>
              {platforms.map((p) => <option key={p}>{p}</option>)}
            </select>
          )}
          <select aria-label="Sıralama" value={sort} onChange={(e) => changeFilter(setSort)(e.target.value as typeof sort)}>
            <option value="file">Dosya sırası</option>
            <option value="neg">En olumsuz önce</option>
            <option value="pos">En olumlu önce</option>
          </select>
        </div>
        <div className="table-wrap borderless">
          <table className="table">
            <thead>
              <tr>
                <th>Yorum</th>
                <th className="w-sent">Duygu</th>
                <th className="w-prob">Olumlu olasılığı</th>
                {platforms.length > 0 && <th className="w-plat">Platform</th>}
                {hasDates && <th className="w-date">Tarih</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.index} className={r.category === 'uncertain' ? 'row-uncertain' : ''}>
                  <td>{r.text}</td>
                  <td><SentimentBadge category={r.category} /></td>
                  <td>{fmtPct(r.p)}</td>
                  {platforms.length > 0 && <td className="muted">{r.platform}</td>}
                  {hasDates && <td className="muted">{r.date}</td>}
                </tr>
              ))}
              {!visible.length && <tr><td colSpan={5} className="muted center">Bu filtreyle eşleşen yorum yok.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <span>{filtered.length ? `${fmtInt(safePage * PAGE_SIZE + 1)}–${fmtInt(Math.min(filtered.length, (safePage + 1) * PAGE_SIZE))}` : '0'} / {fmtInt(filtered.length)} yorum</span>
          <div className="pager-buttons">
            <button type="button" className="btn-secondary small" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Önceki</button>
            <button type="button" className="btn-secondary small" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>Sonraki</button>
          </div>
        </div>
      </section>
    </>
  );
}
