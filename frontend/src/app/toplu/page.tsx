import type { Metadata } from 'next';
import { BatchUploadView } from '@/components/analysis/batch-upload-view';

export const metadata: Metadata = { title: 'Toplu analiz' };

export default function Page() {
  return <BatchUploadView />;
}
