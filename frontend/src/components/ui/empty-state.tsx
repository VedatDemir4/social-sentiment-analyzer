import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      {Icon && <span className="empty-icon"><Icon size={22} /></span>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Tarayıcıdaki kayıtlar okunurken gösterilen yer tutucu. */
export function PageSkeleton() {
  return (
    <div className="panel" aria-busy="true" aria-label="Yükleniyor">
      <div className="skeleton">
        <span style={{ width: '35%', height: 28 }} />
        <span style={{ height: 14 }} />
        <span style={{ width: '90%' }} />
        <span style={{ width: '75%' }} />
      </div>
    </div>
  );
}
