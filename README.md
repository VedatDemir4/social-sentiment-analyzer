# İzlek

İngilizce sosyal medya yorumlarını **olumlu** ya da **olumsuz** olarak sınıflandıran bir web uygulaması. Tek bir yorumu ya da bir CSV dosyasındaki yorumların tamamını analiz eder, sonuçları tablo ve grafiklerle gösterir.

> Arayüz, veritabanı ve API iskeleti hazır; model henüz eğitilmedi. Bu yüzden arayüz varsayılan olarak **demo modunda** çalışır: tahminler basit bir kelime listesiyle yapılır, geçmiş tarayıcıda saklanır.

## Teknolojiler

| Katman | Teknoloji |
| --- | --- |
| Arayüz | [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript |
| API | [FastAPI](https://fastapi.tiangolo.com), Pydantic |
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

**[Kaggle — Twitter sentiment analysis](https://www.kaggle.com/c/twitter-sentiment-analysis)**

- İngilizce tweet'ler, iki sınıf: olumlu / olumsuz
- Yalnızca modeli eğitmek için kullanılacak; kullanıcılar uygulamaya kendi yorumlarını yükler
- İndirilen dosyalar `data/raw/` klasörüne konacak (git'e eklenmez)

Model nötr sınıfı bilmez. Bu yüzden olumlu olasılığı **%40–60** arasında kalan yorumlar ekranda **Kararsız** olarak gösterilir.

## Veritabanı

Şema diyagramı, tasarım kararları ve migration akışı [backend/README.md](backend/README.md#veritabanı) dosyasında.

## Yol haritası

- [x] Arayüz
- [x] Veritabanı tasarımı ve kurulumu (PostgreSQL, SQLAlchemy, Alembic)
- [x] Proje yapısı: FastAPI + Next.js
- [x] CI (GitHub Actions)
- [ ] Modelin Kaggle verisiyle eğitilmesi
- [ ] Analiz endpoint'leri (FastAPI)
- [ ] Arayüzün geçmişi veritabanından okuması
