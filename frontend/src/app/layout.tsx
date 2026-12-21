import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './globals.css';

import type { Metadata, Viewport } from 'next';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { TopBar } from '@/components/layout/top-bar';
import { APP_VERSION } from '@/lib/config';

export const metadata: Metadata = {
  title: { default: 'İzlek — Sosyal medya duygu analizi', template: '%s · İzlek' },
  description: 'İngilizce sosyal medya yorumlarını olumlu ya da olumsuz olarak sınıflandırır.',
};

export const viewport: Viewport = {
  themeColor: '#f4f3ee',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="tr">
      <body>
        <div className="app-shell">
          <AppSidebar />
          <main className="main">
            <TopBar />
            <div className="content">{children}</div>
            <footer className="footer">
              <span>İzlek · İngilizce sosyal medya yorumları için duygu analizi</span>
              {APP_VERSION && <span>v{APP_VERSION}</span>}
            </footer>
          </main>
        </div>
      </body>
    </html>
  );
}
