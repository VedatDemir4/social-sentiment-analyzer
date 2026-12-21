import { Compass } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/ui/empty-state';

export default function NotFound() {
  return (
    <EmptyState icon={Compass} title="Sayfa bulunamadı" action={<Link className="btn-primary" href="/tekli">Tekli analize dön</Link>}>
      Aradığın adres bu uygulamada yok.
    </EmptyState>
  );
}
