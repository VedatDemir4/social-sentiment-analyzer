import { ChartColumn, Clock3, Layers, MessageSquareText, type LucideIcon } from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'ANALİZ',
    items: [
      { href: '/tekli', label: 'Tekli analiz', icon: MessageSquareText },
      { href: '/toplu', label: 'Toplu analiz', icon: Layers },
    ],
  },
  {
    group: 'SONUÇLAR',
    items: [
      { href: '/raporlar', label: 'Raporlar', icon: ChartColumn },
      { href: '/gecmis', label: 'Geçmiş', icon: Clock3 },
    ],
  },
];

/** Üst bardaki "Bölüm / Sayfa" başlıkları, adresin ilk parçasına göre. */
export const BREADCRUMBS: Record<string, [section: string, title: string]> = {
  tekli: ['Analiz', 'Tekli analiz'],
  toplu: ['Analiz', 'Toplu analiz'],
  raporlar: ['Sonuçlar', 'Raporlar'],
  gecmis: ['Sonuçlar', 'Geçmiş'],
  yardim: ['Destek', 'Yardım'],
};
