import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReportsView } from '@/components/reports/reports-view';
import { PageSkeleton } from '@/components/ui/empty-state';

export const metadata: Metadata = { title: 'Raporlar' };

export default function Page({ params }: PageProps<'/raporlar/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ id }) => <ReportsView id={id} />)}
    </Suspense>
  );
}
