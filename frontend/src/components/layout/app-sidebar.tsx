import { Activity, CircleHelp } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';
import { ModelStatus } from './model-status';
import { NAV } from './navigation';
import { NavLink, PlainNavLink } from './nav-link';

// Adres yalnızca istemcide bilindiği için her bağlantı Suspense içinde:
// sayfa iskeleti önceden çizilir, aktif bağlantı adres gelince işaretlenir.
function SidebarLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Suspense fallback={<PlainNavLink href={href}>{children}</PlainNavLink>}>
      <NavLink href={href}>{children}</NavLink>
    </Suspense>
  );
}

export function AppSidebar() {
  return (
    <aside className="sidebar">
      <Link className="brand" href="/tekli">
        <span className="brand-mark"><Activity size={18} strokeWidth={2.2} /></span>
        <span>izlek<span className="brand-dot">.</span></span>
      </Link>
      <nav aria-label="Ana menü">
        {NAV.map((section) => (
          <div className="nav-section" key={section.group}>
            <div className="nav-label">{section.group}</div>
            {section.items.map(({ href, label, icon: Icon }) => (
              <SidebarLink key={href} href={href}><Icon size={18} />{label}</SidebarLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <ModelStatus />
        <SidebarLink href="/yardim"><CircleHelp size={18} />Yardım</SidebarLink>
      </div>
    </aside>
  );
}
