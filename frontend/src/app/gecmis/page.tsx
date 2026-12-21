import type { Metadata } from 'next';
import { HistoryView } from '@/components/history/history-view';

export const metadata: Metadata = { title: 'Geçmiş' };

export default function Page() {
  return <HistoryView />;
}
