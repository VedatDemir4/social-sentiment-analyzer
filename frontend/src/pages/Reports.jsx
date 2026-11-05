import { useMemo } from 'react';
import { BarChart3, Printer } from 'lucide-react';
import { navigate } from '../lib/router';
import { byDay, byPlatform, extremes, summarize, topWords } from '../lib/report';
import { CATEGORIES, CATEGORY_ORDER, fmtDay, fmtInt, fmtPct } from '../lib/sentiment';
import { DistributionBar, EmptyState, Legend, PageHeader, StatCard } from '../components/ui';

function WordBars({ title, words, tone }) {
  const max = Math.max(1, ...words.map((w) => w.count));
  return (
    <section className="panel stack-sm">
      <h2 className="panel-title">{title}</h2>
      {words.length ? words.map((w) => (
        <div key={w.word} className="word-row">
          <span>{w.word}</span>
          <span className="word-track"><span className={`seg-${tone}`} style={{ width: `${(w.count / max) * 100}%` }} /></span>
          <span className="muted right">{fmtInt(w.count)}</span>
        </div>
      )) : <p className="muted small">Yeterli yorum yok.</p>}
    </section>
  );
}

export default function Reports({ analyses, id }) {
  const batches = analyses.filter((a) => a.type === 'batch');
  const analysis = (id && batches.find((a) => a.id === id)) || batches[0];
  const items = analysis?.items ?? [];

  const data = useMemo(() => ({
    summary: summarize(items),
    days: byDay(items),
    platforms: byPlatform(items),
    negWords: topWords(items, 'negative'),
    posWords: topWords(items, 'positive'),
    worst: extremes(items, 'negative'),
    best: extremes(items, 'positive'),
  }), [items]);

  if (!analysis) {
    return (
      <>
        <PageHeader eyebrow="RAPOR" title="Raporlar" />
        <EmptyState icon={BarChart3} title="Henüz rapor yok" action={<a className="btn-primary" href="#/toplu">Toplu analiz başlat</a>}>Raporlar bir toplu analizden oluşturulur. Önce bir CSV yükle ya da yorumları yapıştır.</EmptyState>
      </>
    );
  }

  const { summary, days, platforms, negWords, posWords, worst, best } = data;
  const worstPlatform = [...platforms].filter((p) => p.total >= 5).sort((a, b) => b.negative / b.total - a.negative / a.total)[0];

  return (
    <>
      <PageHeader
        eyebrow="RAPOR"
        title={analysis.title}
        description={`${fmtInt(summary.total)} yorumun duygu özeti`}
        actions={(
          <>
            <select aria-label="Analiz seç" value={analysis.id} onChange={(e) => navigate(`raporlar/${e.target.value}`)}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.title} · {fmtInt(b.items.length)} yorum</option>)}
            </select>
            <button type="button" className="btn-secondary no-print" onClick={() => window.print()}><Printer size={16} />Yazdır / PDF</button>
          </>
        )}
      />

      <div className="stat-grid">
        <StatCard label="Net duygu" value={`${summary.netScore > 0 ? '+' : ''}${summary.netScore}`} sub={`${fmtPct(summary.shares.positive)} olumlu − ${fmtPct(summary.shares.negative)} olumsuz`} />
        <StatCard label="Toplam yorum" value={fmtInt(summary.total)} sub={days.length ? `${fmtDay(days[0].day)} – ${fmtDay(days[days.length - 1].day)}` : 'Tarih bilgisi yok'} />
        <StatCard label="Kararsız" value={fmtInt(summary.counts.uncertain)} sub="Elle kontrol önerilir" />
        {worstPlatform
          ? <StatCard label="En olumsuz platform" value={worstPlatform.platform} sub={`yorumların ${fmtPct(worstPlatform.negative / worstPlatform.total)}’i olumsuz`} />
          : <StatCard label="Ortalama olumlu olasılığı" value={fmtPct(summary.avgPositive)} sub="Tüm yorumların ortalaması" />}
      </div>

      <section className="panel stack">
        <div className="spread wrap"><h2 className="panel-title">Genel dağılım</h2><Legend /></div>
        <DistributionBar counts={summary.counts} total={summary.total} height={16} />
        <div className="dist-numbers">
          {CATEGORY_ORDER.map((k) => <span key={k}><b>{CATEGORIES[k].label}</b> {fmtInt(summary.counts[k])} ({fmtPct(summary.shares[k])})</span>)}
        </div>
      </section>

      {(days.length > 1 || platforms.length > 0) && (
        <div className="two-col">
          {days.length > 1 && (
            <section className="panel stack">
              <h2 className="panel-title">Günlere göre dağılım</h2>
              <div className="day-chart" role="img" aria-label="Günlere göre duygu dağılımı">
                {days.map((d) => (
                  <div key={d.day} className="day-col" title={`${fmtDay(d.day)}: ${d.total} yorum`}>
                    <div className="day-stack">
                      <span className="seg-neg" style={{ flexGrow: d.negative }} />
                      <span className="seg-unc" style={{ flexGrow: d.uncertain }} />
                      <span className="seg-pos" style={{ flexGrow: d.positive }} />
                    </div>
                    <span className="day-label">{fmtDay(d.day)}</span>
                  </div>
                ))}
              </div>
              <div className="muted small">Her sütun o günün yorumlarının %100’ü; üstte olumsuz, altta olumlu pay.</div>
            </section>
          )}
          {platforms.length > 0 && (
            <section className="panel stack">
              <h2 className="panel-title">Platformlara göre</h2>
              {platforms.slice(0, 6).map((p) => (
                <div key={p.platform} className="stack-xs">
                  <div className="spread"><b>{p.platform}</b><span className="muted small">{fmtInt(p.total)} yorum · {fmtPct(p.negative / p.total)} olumsuz</span></div>
                  <DistributionBar counts={p} total={p.total} height={12} />
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      <div className="three-col">
        <WordBars title="Olumsuz yorumlarda öne çıkanlar" words={negWords} tone="neg" />
        <WordBars title="Olumlu yorumlarda öne çıkanlar" words={posWords} tone="pos" />
        <section className="panel stack-sm">
          <h2 className="panel-title">En olumsuz yorumlar</h2>
          {worst.length ? worst.map((w, i) => (
            <div key={i} className="quote"><span>“{w.text}”</span><span className="muted small">{[w.platform, w.date, `olumlu olasılığı ${fmtPct(w.p)}`].filter(Boolean).join(' · ')}</span></div>
          )) : <p className="muted small">Olumsuz yorum yok.</p>}
          {best.length > 0 && <h2 className="panel-title mt">En olumlu yorum</h2>}
          {best.slice(0, 1).map((w, i) => (
            <div key={i} className="quote"><span>“{w.text}”</span><span className="muted small">olumlu olasılığı {fmtPct(w.p)}</span></div>
          ))}
          <a className="link no-print" href={`#/toplu/${analysis.id}`}>Tüm yorumları gör →</a>
        </section>
      </div>
    </>
  );
}
