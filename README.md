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
backend/
├── app/
│   ├── core/        ayarlar (.env okuma)
│   ├── db/          ORM tabanı ve veritabanı bağlantısı
│   └── models/      tablolar (ORM modelleri)
├── alembic/         veritabanı migration'ları
└── tests/           şema testleri
```

## Veritabanı

PostgreSQL kullanılır. Şema **SQLAlchemy 2.0 ORM** modelleriyle tanımlanır, tablolar **Alembic** migration'larıyla kurulur; elle SQL yazılmaz. Kod `backend/` klasöründedir.

### Şema

```mermaid
erDiagram
    datasets ||--o{ ml_models : "eğitir"
    ml_models ||--o{ predictions : "üretir"
    analyses ||--|{ comments : "içerir"
    comments ||--o{ predictions : "tahmin edilir"
    predictions ||--o| feedback : "düzeltilir"
    analyses ||--o{ analysis_tags : ""
    tags ||--o{ analysis_tags : ""

    datasets {
        bigint id PK
        varchar name UK
        varchar source_url
        text description
        int row_count
        timestamptz created_at
    }
    ml_models {
        bigint id PK
        bigint dataset_id FK "boş olabilir"
        varchar name "name + version benzersiz"
        varchar version
        varchar algorithm
        double accuracy "0–1"
        double f1_score "0–1"
        jsonb metrics
        varchar artifact_path
        bool is_active "en fazla bir aktif model"
        timestamptz trained_at
        timestamptz created_at
    }
    analyses {
        uuid id PK
        varchar type "single | batch"
        varchar source "text | paste | file"
        varchar title
        varchar source_filename "yalnızca file"
        jsonb column_mapping
        timestamptz created_at
        timestamptz updated_at
    }
    comments {
        bigint id PK
        uuid analysis_id FK
        int position "analiz içinde benzersiz"
        text text
        varchar platform
        timestamptz posted_at
        varchar posted_at_raw
        timestamptz created_at
    }
    predictions {
        bigint id PK
        bigint comment_id FK
        bigint model_id FK
        double prob_positive "0–1"
        varchar label "olasılıktan hesaplanır"
        jsonb highlights
        int latency_ms
        timestamptz created_at
    }
    feedback {
        bigint id PK
        bigint prediction_id FK, UK
        varchar corrected_label "positive | negative"
        text note
        timestamptz created_at
        timestamptz updated_at
    }
    tags {
        bigint id PK
        varchar name UK "küçük harf"
        timestamptz created_at
    }
    analysis_tags {
        uuid analysis_id PK, FK
        bigint tag_id PK, FK
    }
```

**Tasarım kararları**

- **Tahmin modele bağlı, analize değil.** Aynı yorum yeni bir model sürümüyle yeniden tahmin edilebilir; bir yorum aynı modelden en fazla bir tahmin alır.
- **`label` elle yazılmaz.** PostgreSQL onu `prob_positive` değerinden hesaplar (generated column), bu yüzden etiket olasılıkla çelişemez. "Kararsız" hiç saklanmaz, arayüzde olasılıktan türetilir.
- **Silme kuralları:** Bir analiz silinince yorumları, tahminleri ve geri bildirimleri de silinir; etiketler kalır. Tahmin üretmiş bir model ya da kullanılan bir veri seti silinemez.
- **Analiz kimliği UUID.** Adres çubuğunda görünür (`#/toplu/<id>`) ve tahmin edilemez. Diğer tablolar `BIGINT IDENTITY` kullanır.
- **Sabit değer kümeleri** (`type`, `source`, `corrected_label`) PostgreSQL ENUM yerine `VARCHAR + CHECK` olarak saklanır; yeni bir değer eklemek basit bir migration'dır.
- **Tutarlılık kuralları veritabanında** tutulur: tekli analiz yalnızca elle yazılan metinden gelir, dosya adı yalnızca dosya analizlerinde bulunur, olasılıklar 0–1 arasındadır, etiketler küçük harftir, aynı anda tek aktif model olabilir.
- Tüm zamanlar saat dilimiyle (`timestamptz`) saklanır. Dosyadaki tarih okunamazsa ham değer `posted_at_raw` alanında kalır.

### Kurulum

Gerekenler: **Python 3.11+** ve PostgreSQL. PostgreSQL için en kolay yol Docker'dır; Docker yoksa bilgisayara kurulu bir PostgreSQL'de pgAdmin ile `izlek` ve `izlek_test` adında iki boş veritabanı oluşturmak yeterli.

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS / Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env            # macOS / Linux: cp .env.example .env
                                  # Docker kullanmıyorsan .env içindeki kullanıcı adı ve şifreyi düzenle
docker compose up -d              # PostgreSQL'i başlatır (izlek ve izlek_test veritabanları)
alembic upgrade head              # tabloları oluşturur
pytest                            # şema testleri (izlek_test veritabanında çalışır)
```

### Şemayı değiştirmek

1. `backend/app/models/` altındaki modeli düzenle.
2. `alembic revision --autogenerate -m "ne değişti"` ile migration üret.
3. Üretilen dosyayı `backend/alembic/versions/` içinde gözden geçir.
4. `alembic upgrade head` ile uygula, `pytest` ile doğrula.

Alembic, **CHECK kısıtlarındaki** değişiklikleri otomatik algılamaz. Böyle bir değişiklikte migration'a `op.drop_constraint` / `op.create_check_constraint` adımlarını eklemek gerekir.

## Yol haritası

- [x] Arayüz
- [x] Veritabanı tasarımı
- [ ] Modelin Kaggle verisiyle eğitilmesi
- [ ] Backend (FastAPI)
- [x] Veritabanının kurulması (PostgreSQL, SQLAlchemy, Alembic)
