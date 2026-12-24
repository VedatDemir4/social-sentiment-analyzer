# İzlek

İngilizce sosyal medya yorumlarını **olumlu** ya da **olumsuz** olarak sınıflandıran bir web uygulaması. Tek bir yorumu ya da bir CSV dosyasındaki yorumların tamamını analiz eder, sonuçları tablo ve grafiklerle gösterir.

> Arayüz varsayılan olarak **demo modunda** çalışır: tahminler basit bir kelime listesiyle yapılır, geçmiş tarayıcıda saklanır. Eğitilmiş modeli kullanmak için backend'i çalıştırıp arayüzü ona bağlayın (aşağıda).

## Teknolojiler

| Katman | Teknoloji |
| --- | --- |
| Arayüz | [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript |
| API | [FastAPI](https://fastapi.tiangolo.com), Pydantic |
| Model | scikit-learn: TF-IDF + lojistik regresyon |
| Veritabanı | PostgreSQL, SQLAlchemy 2.0 ORM, Alembic |
| Araçlar | uv, Ruff, mypy, pytest · npm, ESLint, Vitest · Docker Compose · GitHub Actions |

## Proje yapısı

Yapı, [FastAPI'nin resmi full-stack şablonunu](https://github.com/fastapi/full-stack-fastapi-template) izler: iki ayrı uygulama, kökte ortak ayarlar.

```
izlek/
├── backend/           FastAPI + veritabanı        → backend/README.md
│   ├── app/           api/, core/, models/, alembic/
│   ├── scripts/
│   └── tests/
├── frontend/          Next.js arayüzü             → frontend/README.md
│   ├── public/
│   └── src/           app/ (sayfalar), components/, lib/
├── data/              raw/ (veri seti), models/ (eğitilen model); .csv ve .pkl git'e eklenmez
├── scripts/           proje geneli betikler
├── .github/workflows/ CI: her push'ta testler, lint ve derleme
├── compose.yml        geliştirme için PostgreSQL
├── .env.example       backend ve Docker Compose ayarları
└── development.md     kurulum ve geliştirme rehberi
```

## Hızlı başlangıç

Gerekenler: **Node.js 22+**, **Python 3.11+** ve [uv](https://docs.astral.sh/uv/), **Docker** (ya da kurulu bir PostgreSQL).

```bash
cp .env.example .env               # Windows: copy .env.example .env
docker compose up -d               # PostgreSQL

cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.ml.train      # modeli eğitir (data/raw/Tweets.csv gerekir)
uv run python -m app.ml.register   # modeli veritabanına aktif model olarak kaydeder
uv run fastapi dev                 # http://localhost:8000/docs

cd ../frontend
npm install
npm run dev                        # http://localhost:3000
```

Arayüzü backend'e bağlamak için `frontend/.env.example` dosyasını `frontend/.env.local` adıyla kopyalayıp `NEXT_PUBLIC_API_URL=http://localhost:8000` yazın. Ayrıntılar için [development.md](development.md).

## Ekranlar

| Ekran | Adres | Ne işe yarar |
| --- | --- | --- |
| Tekli analiz | `/tekli` | Bir yorumun duygusunu, güven oranını ve kararı etkileyen kelimeleri gösterir |
| Toplu analiz | `/toplu` | CSV yükleyip ya da yorumları yapıştırıp hepsini birden analiz eder |
| Raporlar | `/raporlar` | Duygu dağılımı, günlere ve platformlara göre değişim, öne çıkan kelimeler |
| Geçmiş | `/gecmis` | Kayıtlı analizleri açma, etiketleme ve silme |

Denemek için örnek dosya: `frontend/public/ornek_yorumlar.csv`

## Dataset

**[Kaggle — Twitter Tweets Sentiment Dataset](https://www.kaggle.com/datasets/yasserh/twitter-tweets-sentiment-dataset)** (CC0)

- 27.481 İngilizce tweet: olumlu, olumsuz ve nötr. Eğitimde yalnızca olumlu ve olumsuzlar (16 bin) kullanılır
- Yalnızca modeli eğitmek için kullanılır; kullanıcılar uygulamaya kendi yorumlarını yükler
- `Tweets.csv` dosyasını indirip `data/raw/` klasörüne koyun (git'e eklenmez)

## Model

Eğitimde hiç kullanılmayan 3.259 tweet üzerinde:

| | Doğruluk |
| --- | --- |
| **TF-IDF + lojistik regresyon (1.0)** | **%88,9** (F1: 0,889) |
| Kelime listesi tahmincisi (karşılaştırma) | %68,2 |

Model nötr sınıfı bilmez. Bu yüzden olumlu olasılığı **%25–75** arasında kalan yorumlar ekranda **Kararsız** olarak gösterilir. Veri setindeki nötr tweet'lerin %68'i bu aralığa düşer, kalanı olumlu ya da olumsuz görünür. Bedeli: gerçekten olumlu ya da olumsuz olan tweet'lerin de %32'si "Kararsız" çıkar; model geri kalanında %97 doğrudur. İroni ve Türkçe metinlerde de sonuçlar güvenilir değildir.

Nasıl çalıştığı ve yeniden eğitme: [backend/README.md › Model](backend/README.md#model)

## Veritabanı

Şema diyagramı, tasarım kararları ve migration akışı [backend/README.md](backend/README.md#veritabanı) dosyasında.

## Yol haritası

- [x] Arayüz
- [x] Veritabanı tasarımı ve kurulumu (PostgreSQL, SQLAlchemy, Alembic)
- [x] Proje yapısı: FastAPI + Next.js
- [x] CI (GitHub Actions)
- [x] Modelin Kaggle verisiyle eğitilmesi
- [x] Analiz endpoint'leri (FastAPI)
- [ ] Arayüzün geçmişi veritabanından okuması
