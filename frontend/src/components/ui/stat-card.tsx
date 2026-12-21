import type { ReactNode } from 'react';
import { fmtInt, fmtPct } from '@/lib/sentiment';

interface StatCardProps {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'pos' | 'unc' | 'neg';
}

export function StatCard({ label, value, sub, tone }: StatCardProps) {
  return (
    <div className={`stat-card ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-label">{tone && <i className={`swatch seg-${tone}`} aria-hidden="true" />}{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function CountShare({ count, total }: { count: number; total: number }) {
  return <>{fmtInt(count)} <small>{total ? fmtPct(count / total) : '%0'}</small></>;
}
