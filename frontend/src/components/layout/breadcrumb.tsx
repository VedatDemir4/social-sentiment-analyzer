'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import { BREADCRUMBS } from './navigation';

/** Üst bardaki "Bölüm / Sayfa" başlığı. */
export function Breadcrumb() {
  const crumb = BREADCRUMBS[useSelectedLayoutSegment() ?? ''];
  if (!crumb) return null;
  return <>{crumb[0]} <span aria-hidden="true">/</span> <b>{crumb[1]}</b></>;
}
