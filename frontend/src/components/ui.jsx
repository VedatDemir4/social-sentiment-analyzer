// Sayfalar arasında paylaşılan küçük arayüz parçaları.
import { UNCERTAIN_BAND } from '../lib/config';
import { CATEGORIES, CATEGORY_ORDER, fmtInt, fmtPct } from '../lib/sentiment';

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function SentimentBadge({ category, suffix }) {
  const c = CATEGORIES[category];
  return <span className={`badge badge-${c.className}`}>{c.label}{suffix ? ` · ${suffix}` : ''}</span>;
}

export function DistributionBar({ counts, total, height = 12, label }) {
  const aria = label ?? CATEGORY_ORDER.map((k) => `${CATEGORIES[k].label} ${total ? fmtPct(counts[k] / total) : '%0'}`).join(', ');
  return (
    <div className="dist-bar" role="img" aria-label={aria} style={{ height }}>
      {CATEGORY_ORDER.map((k) => counts[k] > 0 && (
        <span key={k} className={`seg-${CATEGORIES[k].className}`} style={{ flexGrow: counts[k] }} />
      ))}
    </div>
  );
}

export function Legend() {
  return (
    <div className="legend">
      {CATEGORY_ORDER.map((k) => (
        <span key={k}><i className={`swatch seg-${CATEGORIES[k].className}`} aria-hidden="true" />{CATEGORIES[k].label}</span>
      ))}
    </div>
  );
}

// Olumsuz ← → olumlu ekseni; ortadaki gri bölge "Kararsız" bandı.
export function ProbabilityGauge({ probPositive }) {
  const left = `${UNCERTAIN_BAND.low * 100}%`;
  const width = `${(UNCERTAIN_BAND.high - UNCERTAIN_BAND.low) * 100}%`;
  return (
    <div className="gauge">
      <div className="gauge-track" role="img" aria-label={`Olumlu olasılığı ${fmtPct(probPositive)}`}>
        <span className="gauge-band" style={{ left, width }} />
        <span className="gauge-marker" style={{ left: `${probPositive * 100}%` }} />
      </div>
      <div className="gauge-labels">
        <span>Olumsuz</span>
        <span>Kararsız ({fmtPct(UNCERTAIN_BAND.low)}–{fmtPct(UNCERTAIN_BAND.high)})</span>
        <span>Olumlu</span>
      </div>
    </div>
  );
}

// Kararı etkileyen ifadeleri metnin üzerinde vurgular.
export function HighlightedText({ text, highlights }) {
  if (!highlights?.length) return <p className="highlighted">{text}</p>;
  const sorted = [...highlights].sort((a, b) => a.start - b.start);
  const parts = [];
  let cursor = 0;
  sorted.forEach((h, i) => {
    if (h.start < cursor) return;
    if (h.start > cursor) parts.push(text.slice(cursor, h.start));
    const strong = Math.abs(h.weight) >= 1.5;
    const tone = h.weight > 0 ? 'pos' : 'neg';
    parts.push(<mark key={i} className={`hl hl-${tone} ${strong ? 'hl-strong' : ''}`} title={`Etki: ${h.weight > 0 ? '+' : ''}${h.weight}`}>{text.slice(h.start, h.end)}</mark>);
    cursor = h.end;
  });
  parts.push(text.slice(cursor));
  return <p className="highlighted">{parts}</p>;
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="empty-state">
      {Icon && <span className="empty-icon"><Icon size={22} /></span>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function StatCard({ label, value, sub, tone }) {
  return (
    <div className={`stat-card ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-label">{tone && <i className={`swatch seg-${tone}`} aria-hidden="true" />}{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function CountShare({ count, total }) {
  return <>{fmtInt(count)} <small>{total ? fmtPct(count / total) : '%0'}</small></>;
}
