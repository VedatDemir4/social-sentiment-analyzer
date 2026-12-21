import type { Metadata } from 'next';
import { SingleAnalysisView } from '@/components/analysis/single-analysis-view';

export const metadata: Metadata = { title: 'Tekli analiz' };

export default function Page() {
  return <SingleAnalysisView />;
}
