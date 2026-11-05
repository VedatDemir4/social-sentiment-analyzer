# İzlek

İngilizce sosyal medya yorumlarını **olumlu** ya da **olumsuz** olarak sınıflandıran bir web uygulaması. Tek bir yorumu ya da bir CSV dosyasındaki yorumların tamamını analiz eder, sonuçları tablo ve grafiklerle gösterir.

> Şu an yalnızca arayüz hazır. Model ve backend henüz olmadığı için uygulama **demo modunda** çalışır: tahminler basit bir kelime listesiyle yapılır, geçmiş tarayıcıda saklanır.

## Çalıştırma

[Node.js](https://nodejs.org) (LTS) kurulu olmalı.

```bash
cd frontend
npm install
npm run dev
```

Ardından tarayıcıda **http://localhost:5173** adresini açın.

## Dataset

**[Kaggle — Twitter sentiment analysis](https://www.kaggle.com/c/twitter-sentiment-analysis)**

- İngilizce tweet'ler, iki sınıf: olumlu / olumsuz
- Yalnızca modeli eğitmek için kullanılacak; kullanıcılar uygulamaya kendi yorumlarını yükler
- İndirilen dosyalar `data/raw/` klasörüne konacak

Model nötr sınıfı bilmez. Bu yüzden olumlu olasılığı **%40–60** arasında kalan yorumlar ekranda **Kararsız** olarak gösterilir.

## Ekranlar

| Ekran | Ne işe yarar |
| --- | --- |
| Tekli analiz | Bir yorumun duygusunu, güven oranını ve kararı etkileyen kelimeleri gösterir |
| Toplu analiz | CSV yükleyip ya da yorumları yapıştırıp hepsini birden analiz eder |
| Raporlar | Duygu dağılımı, günlere ve platformlara göre değişim, öne çıkan kelimeler |
| Geçmiş | Kayıtlı analizleri açma, etiketleme ve silme |

Denemek için örnek dosya: `frontend/public/ornek_yorumlar.csv`

## Proje yapısı

```
frontend/
├── public/          örnek CSV dosyası
└── src/
    ├── pages/       ekranlar
    ├── components/  ortak arayüz parçaları
    └── lib/         analiz, CSV, rapor ve ayar dosyaları
```

## Veritabanı tasarımı

Backend aşamasında kurulacak veritabanının planı:

```mermaid
erDiagram
    datasets ||--o{ models : "eğitir"
    models ||--o{ analyses : "kullanılır"
    analyses ||--|{ comments : "içerir"
    comments ||--o{ predictions : "tahmin edilir"
    predictions ||--o{ feedback : "düzeltilir"
    analyses }o--o{ tags : "etiketlenir"

    datasets {
        int id PK
        text name
        text source_url
    }
    models {
        int id PK
        text name
        text version
        real accuracy
    }
    analyses {
        int id PK
        text type "tekli | toplu"
        text title
        datetime created_at
    }
    comments {
        int id PK
        int analysis_id FK
        text text
        text platform
        date posted_at
    }
    predictions {
        int id PK
        int comment_id FK
        text label "olumlu | olumsuz"
        real prob_positive
    }
    feedback {
        int id PK
        int prediction_id FK
        text corrected_label
    }
    tags {
        int id PK
        text name
    }
```

- **analyses:** her tekli ya da toplu analiz
- **comments:** analizdeki yorumlar
- **predictions:** modelin her yorum için tahmini
- **feedback:** kullanıcının "Sonuç yanlış mı?" düzeltmeleri
- "Kararsız" ayrıca saklanmaz, olasılıktan hesaplanır

## Yol haritası

- [x] Arayüz
- [x] Veritabanı tasarımı
- [ ] Modelin Kaggle verisiyle eğitilmesi
- [ ] Backend (FastAPI)
- [ ] Veritabanının kurulması
