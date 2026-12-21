import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { DEMO_MODE } from '@/lib/config';
import { Breadcrumb } from './breadcrumb';
import { StorageWarning } from './storage-warning';

export function TopBar() {
  return (
    <>
      <header className="topbar">
        <div className="crumb">
          <Suspense fallback={null}><Breadcrumb /></Suspense>
        </div>
        {DEMO_MODE && <Link className="demo-pill" href="/yardim"><Sparkles size={14} /> Demo modu</Link>}
      </header>
      <StorageWarning />
    </>
  );
}
