'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** Bulunulan sayfayı işaretleyen menü bağlantısı. */
export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link href={href} className={`nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
      {children}
    </Link>
  );
}

/** Adres okunana kadar (ön çizimde) gösterilen, işaretsiz bağlantı. */
export function PlainNavLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="nav-item">{children}</Link>;
}
