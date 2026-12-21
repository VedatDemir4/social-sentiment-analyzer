import { CircleHelp } from 'lucide-react';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/ui/page-header';
import { DEMO_MODE, UNCERTAIN_BAND } from '@/lib/config';
import { fmtPct } from '@/lib/sentiment';

export const metadata: Metadata = { title: 'Yardım' };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="YARDIM" title="İzlek nasıl çalışır?" description="İngilizce sosyal medya yorumlarını olumlu / olumsuz olarak sınıflandırır." />
      <div className="two-col">
        <section className="panel stack">
          <h2 className="panel-title"><CircleHelp size={18} /> Kullanım</h2>
          <ol className="help-steps">
            <li><b>Tekli analiz:</b> Bir yorumu yapıştır, “Analiz et”e bas. Duygu, güven ve kararı etkileyen kelimeler görünür.</li>
            <li><b>Toplu analiz:</b> CSV dosyası yükle ya da yorumları alt alta yapıştır. Yorum sütununu seç; tarih ve platform sütunları isteğe bağlıdır.</li>
            <li><b>Sonuçlar:</b> Duyguya göre filtrele, ara, CSV olarak dışa aktar.</li>
            <li><b>Raporlar:</b> Dağılımı, günlere ve platformlara göre değişimi, öne çıkan kelimeleri incele.</li>
            <li><b>Geçmiş:</b> Analizleri etiketle, yeniden aç ya da sil.</li>
          </ol>
        </section>
        <section className="panel stack">
          <h2 className="panel-title">Model hakkında</h2>
          <ul className="help-list">
            <li>Model <b>İngilizce</b> tweet’lerle eğitilir; Türkçe yorumlarda doğru sonuç vermez.</li>
            <li>Model iki sınıflıdır: <b>olumlu</b> ve <b>olumsuz</b>. Nötr sınıfı yoktur.</li>
            <li>Olumlu olasılığı {fmtPct(UNCERTAIN_BAND.low)}–{fmtPct(UNCERTAIN_BAND.high)} arasındaki yorumlar <b>Kararsız</b> olarak işaretlenir; bunları elle kontrol etmek iyi olur.</li>
            <li>İroni, alay ve çok kısa yorumlar modelin en çok yanıldığı durumlardır.</li>
            {DEMO_MODE && <li><b>Demo modu açık:</b> Backend bağlı olmadığı için tahminler basit bir kelime listesiyle yapılıyor ve geçmiş yalnızca bu tarayıcıda saklanıyor.</li>}
          </ul>
          <h2 className="panel-title">Gizlilik</h2>
          <p className="muted">Yorumlar yalnızca analiz için kullanılır. Demo modunda hiçbir veri tarayıcıdan dışarı gönderilmez.</p>
        </section>
      </div>
    </>
  );
}
