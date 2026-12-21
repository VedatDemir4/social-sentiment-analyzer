import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SavedSingleAnalysisView } from '@/components/analysis/single-analysis-view';
import { PageSkeleton } from '@/components/ui/empty-state';

export const metadata: Metadata = { title: 'Tekli analiz' };

// Kayıtlar tarayıcıda tutulduğu için sayfa iskeleti önceden hazırlanır,
// içerik adres parametresi gelince istemcide çizilir.
export default function Page({ params }: PageProps<'/tekli/[id]'>) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      {params.then(({ id }) => <SavedSingleAnalysisView id={id} />)}
    </Suspense>
  );
}
