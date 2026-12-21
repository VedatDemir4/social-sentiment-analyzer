import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BatchResultsView } from '@/components/analysis/batch-results-view';
import { PageSkeleton } from '@/components/ui/empty-state';

export const metadata: Metadata = { title: 'Toplu analiz sonuçları' };

export default function Page({ params }: PageProps<'/toplu/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ id }) => <BatchResultsView id={id} />)}
    </Suspense>
  );
}
