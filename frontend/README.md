# İzlek — Frontend

Next.js 16 (App Router) ve TypeScript ile yazılmış arayüz.

## Yapı

```
frontend/
├── public/                  statik dosyalar (örnek CSV)
└── src/
    ├── app/                 sayfalar: her klasör bir adres
    │   ├── layout.tsx       ortak iskelet: kenar çubuğu, üst bar, alt bilgi
    │   ├── tekli/           /tekli ve /tekli/[id]
    │   ├── toplu/           /toplu ve /toplu/[id]
    │   ├── raporlar/        /raporlar ve /raporlar/[id]
    │   ├── gecmis/          /gecmis
    │   └── yardim/          /yardim
    ├── components/
    │   ├── layout/          kenar çubuğu, üst bar, menü tanımı
    │   ├── ui/              küçük ortak parçalar (başlık, rozet, grafik çubuğu...)
    │   ├── analysis/        tekli ve toplu analiz ekranları
    │   ├── reports/         rapor ekranı
    │   └── history/         geçmiş ekranı
    └── lib/                 API istemcisi, demo modeli, CSV, rapor hesapları, tipler
                             (*.test.ts: yanlarındaki birim testleri)
```

`app/` altındaki `page.tsx` dosyaları ince tutulur; ekranın kendisi `components/` altındadır.

## Ayarlar

`.env.example` dosyasını `.env.local` adıyla kopyalayın:

| Değişken | Açıklama |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | FastAPI adresi, ör. `http://localhost:8000`. Boşsa **demo modu**: tahminler tarayıcıda basit bir kelime listesiyle yapılır. |

`NEXT_PUBLIC_` ile başlayan değişkenler derleme sırasında koda gömülür; değiştirince geliştirme sunucusunu yeniden başlatın.

## Komutlar

```bash
npm run dev         # geliştirme sunucusu: http://localhost:3000
npm run build       # üretim derlemesi
npm run start       # derlenmiş uygulamayı çalıştırır
npm run lint        # ESLint
npm run typecheck   # TypeScript kontrolü
npm test            # birim testleri (Vitest)
```

## Notlar

- Analiz geçmişi şimdilik tarayıcının `localStorage` alanında tutulur (`src/lib/storage.ts`). Backend'e analiz endpoint'leri eklendiğinde bu katman API çağrılarıyla değişecek.
- Fontlar `@fontsource` paketlerinden yüklenir; Google Fonts'a istek gitmez.
- Dışa aktarılan CSV, Türkçe Excel'de doğrudan açılacak şekilde `;` ayracı ve virgüllü ondalık kullanır. `=`, `+`, `-`, `@` ile başlayan hücrelerin başına `'` eklenir; böylece Excel onları formül olarak çalıştırmaz.
- `AGENTS.md` dosyasını Next.js üretir (`next dev` her çalıştığında yeniden yazar); kod yardımcılarına bu Next.js sürümünün belgelerinin yerini söyler.
