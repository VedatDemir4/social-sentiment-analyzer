# İzlek — Backend

FastAPI uygulaması ve PostgreSQL veritabanı katmanı. Yapı, [FastAPI'nin resmi full-stack şablonunu](https://github.com/fastapi/full-stack-fastapi-template) izler.

## Yapı

```
backend/
├── app/
│   ├── main.py            FastAPI uygulaması (CORS, router'lar)
│   ├── api/
│   │   ├── main.py        tüm router'ları /api/v1 altında toplar
│   │   ├── deps.py        ortak bağımlılıklar (veritabanı oturumu: SessionDep)
│   │   └── routes/        endpoint'ler, konu başına bir dosya
│   ├── core/
│   │   ├── config.py      ayarlar (kökteki .env dosyasından)
│   │   └── db.py          veritabanı bağlantısı (engine, session)
│   ├── services/          metin temizliği, sözlük tahmincisi, eğitilmiş model
│   ├── ml/                modelin eğitimi (train) ve veritabanı kaydı (register)
│   ├── models/            SQLAlchemy ORM modelleri, tablo başına bir dosya
│   └── alembic/           veritabanı migration'ları
├── scripts/               prestart, test, lint ve format betikleri
├── tests/                 pytest testleri (api/, db/, ml/, services/)
├── alembic.ini
└── pyproject.toml         bağımlılıklar ve araç ayarları (uv)
```

## Endpoint'ler

Uygulama çalışırken etkileşimli belge: http://localhost:8000/docs

| Yöntem | Adres | Durum |
| --- | --- | --- |
| `GET` | `/api/v1/utils/health-check/` | Hazır. API ve veritabanı çalışıyorsa aktif modeli (yoksa `null`) döndürür. |
| `POST` | `/api/v1/analyze` | Hazır. `{"text": "..."}` alır, tahmin döndürür (aktif model yoksa temel sözlük tahmincisi kullanılır). |
| `POST` | `/api/v1/analyze/batch` | Hazır. `{"texts": [...]}` (en fazla 50) alır, aynı sırada `{"results": [...]}` döndürür. |
| `GET` / `POST` | `/api/v1/analyses/` | Hazır. Analiz geçmişini listeler veya yeni tekli/toplu analiz kaydeder. |
| `GET` / `PATCH` / `DELETE` | `/api/v1/analyses/{id}` | Hazır. Analiz detayını okur, başlık/etiket günceller veya analizi siler. |
| `PUT` | `/api/v1/analyses/{id}/predictions/{prediction_id}/feedback` | Hazır. Bir tahmin için kullanıcı düzeltmesini kaydeder veya günceller. |

Bir tahmin en az `prob_positive` (0–1) içerir; arayüz `label`, `highlights`, `normalized_text` ve `model` alanlarını da kullanır, eksik olanları kendisi tamamlar.

## Model

Eğitilmiş model depodadır (`data/models/tfidf-logreg-1.0.pkl`), yeniden eğitmek gerekmez. Herkes kendi veritabanına bir kez kaydeder:

```bash
uv run python -m app.ml.register     # aktif model yapar; önce: alembic upgrade head
```

Yalnızca modeli yeniden eğitmek istersen:

```bash
uv run python -m app.ml.train        # eğitir ve ölçer; veritabanı gerekmez
```

`train`, `data/raw/Tweets.csv` dosyasını okur ve `data/models/` içine iki dosya yazar: `tfidf-logreg-1.0.pkl` (model) ve `tfidf-logreg-1.0.json` (ölçümler). API, veritabanındaki aktif modelin dosyasını ilk istekte yükler.

**Nasıl çalışır**

1. `normalize()` metni temizler: link, @kullanıcı, `:)` ve emojiler işarete dönüşür; tekrarlı harfler kısalır; farklı kesme işaretleri birleştirilir.
2. `mark_negation()` olumsuzluktan sonraki en çok 3 kelimeyi işaretler: `don't love it` → `don't not_love not_it`.
3. TF-IDF, kelimeleri ve kelime çiftlerini sayıya çevirir; lojistik regresyon olumlu olasılığını hesaplar.
4. Vurgular modelin kendi katsayılarından gelir: her kelimenin karara eklediği ya da çıkardığı pay.

**Yeniden eğitmek:** Veriyi ya da ayarları değiştirirsen yeni sürüm ver, böylece eski tahminlerin hangi modelden geldiği karışmaz: `train --version 1.1`, ardından `register --version 1.1`. Başka veri eklemek için `train --data ../data/raw/Tweets.csv ../data/raw/yeni.csv`; dosyada bir metin (`text`, `tweet`, `SentimentText`) ve bir etiket (`sentiment`, `label`, `target`) sütunu olmalı. Etiketler `positive`/`negative` ya da 1/0 olabilir.

**Model yoksa:** Veritabanında aktif model yokken sözlük tahmincisi (`lexicon-baseline`) çalışır. Aktif model kayıtlı ama dosyası yoksa API sebebi yazan bir 503 hatası döndürür.

`metrics.confusion_matrix` satırları gerçek, sütunları tahmin edilen etiketi gösterir. `f1_score`, iki sınıfın F1 ortalamasıdır (macro).

## Veritabanı

PostgreSQL kullanılır. Şema **SQLAlchemy 2.0 ORM** modelleriyle tanımlanır, tablolar **Alembic** migration'larıyla kurulur; elle SQL yazılmaz.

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
- **Analiz kimliği UUID.** Adres çubuğunda görünür (`/toplu/<id>`) ve tahmin edilemez. Diğer tablolar `BIGINT IDENTITY` kullanır.
- **Sabit değer kümeleri** (`type`, `source`, `corrected_label`) PostgreSQL ENUM yerine `VARCHAR + CHECK` olarak saklanır; yeni bir değer eklemek basit bir migration'dır.
- **Tutarlılık kuralları veritabanında** tutulur: tekli analiz yalnızca elle yazılan metinden gelir, dosya adı yalnızca dosya analizlerinde bulunur, olasılıklar 0–1 arasındadır, etiketler küçük harftir, aynı anda tek aktif model olabilir.
- Yorum metni, analiz başlığı ve etiket **boş ya da yalnızca boşluktan oluşamaz** (en az bir boşluk-dışı karakter).
- **Uzunluk sınırları** `app/models/limits.py` içinde tek yerde tanımlıdır. Sınırı aşan tek bir değer bütün işlemi geri aldırır; bu yüzden API şemaları gelen veriyi aynı sabitlerle önceden doğrulamalı.
- Analizin `updated_at` alanı, etiketleri değiştiğinde de güncellenir.
- Tüm zamanlar saat dilimiyle (`timestamptz`) saklanır. Dosyadaki tarih okunamazsa ham değer `posted_at_raw` alanında kalır.

### Şemayı değiştirmek

1. `app/models/` altındaki modeli düzenle.
2. `uv run alembic revision --autogenerate -m "ne değişti"` ile migration üret.
3. Üretilen dosyayı `app/alembic/versions/` içinde gözden geçir.
4. `uv run alembic upgrade head` ile uygula, `uv run pytest` ile doğrula.

Alembic iki tür değişikliği **otomatik algılamaz**; bunlarda migration'ı elle yazmak gerekir (örnek: `app/alembic/versions/*_reject_blank_text.py`):

- **CHECK kısıtları:** `op.drop_constraint` / `op.create_check_constraint`. Unutulursa `test_check_constraints_match_models` testi yakalar.
- **Hesaplanan sütunlar** (`predictions.label`): `POSITIVE_THRESHOLD` değişirse sütunun yeniden oluşturulması gerekir. Unutulursa `test_label_threshold_matches_python_constant` testi yakalar.

Daha önce uygulanmış bir migration dosyasını değiştirmeyin; her değişiklik için yeni bir migration ekleyin.

## Testler

Testler gerçek bir PostgreSQL veritabanında çalışır ve her çalıştırmada o veritabanındaki tabloları silip migration'larla yeniden kurar. Bu yüzden `TEST_DATABASE_URL` adı **`_test` ile biten** ve `DATABASE_URL`'den farklı bir veritabanını göstermelidir; değilse testler hiç başlamaz. `TEST_DATABASE_URL` boşsa veritabanı testleri atlanır.

| Klasör | Ne sınar |
| --- | --- |
| `tests/db/` | Şema: kısıtlar, silme kuralları, migration'ların modellerle uyumu |
| `tests/api/` | Endpoint'ler (veritabanı oturumu test oturumuyla değiştirilir) |
| `tests/ml/`, `tests/services/` | Eğitim, kayıt, metin temizliği ve tahmin. Birkaç cümleyle eğitilen küçük bir model kullanır; veri seti gerekmez |

## Komutlar

Kurulum adımları için kökteki [development.md](../development.md) dosyasına bakın. `backend/` klasöründe:

```bash
uv sync                              # bağımlılıkları kurar (.venv)
uv run fastapi dev                   # geliştirme sunucusu: http://localhost:8000
uv run alembic upgrade head          # veritabanını en son şemaya getirir
uv run pytest                        # testler (TEST_DATABASE_URL gerekir)
uv run bash scripts/test.sh          # testler + kapsam (coverage) raporu
uv run bash scripts/lint.sh          # mypy + ruff
uv run bash scripts/format.sh        # kodu biçimlendirir
```
