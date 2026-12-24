# Geliştirme rehberi

## Gerekenler

| Araç | Sürüm | Not |
| --- | --- | --- |
| Node.js | 22 veya üstü | Node 20'nin desteği Nisan 2026'da bitti |
| Python | 3.11 veya üstü | uv gerekirse doğru sürümü kendisi indirir |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) | güncel | Python bağımlılık yöneticisi |
| Docker | güncel | Yalnızca PostgreSQL için; yerine kurulu bir PostgreSQL de olur |

## Ortam dosyaları

| Dosya | Kim okur | Nasıl oluşturulur |
| --- | --- | --- |
| `.env` (kök) | backend, Docker Compose, testler | `.env.example` dosyasını kopyala |
| `frontend/.env.local` | Next.js | `frontend/.env.example` dosyasını kopyala |

İkisi de git'e eklenmez. `frontend/.env.local` içinde `NEXT_PUBLIC_API_URL` boşsa arayüz demo modunda çalışır.

## 1. Veritabanı

```bash
docker compose up -d
```

Bu komut `izlek` ve testler için `izlek_test` veritabanlarını oluşturur. Docker kullanmıyorsan kurulu PostgreSQL'de pgAdmin ile bu iki veritabanını oluşturup `.env` içindeki kullanıcı adı ve şifreyi düzenle.

## 2. Backend

```bash
cd backend
uv sync                          # .venv oluşturur, bağımlılıkları kurar
uv run alembic upgrade head      # tabloları oluşturur
uv run python -m app.ml.train    # modeli eğitir (data/raw/Tweets.csv gerekir)
uv run python -m app.ml.register # modeli aktif yapar
uv run fastapi dev               # http://localhost:8000  ·  belge: /docs
```

uv kullanmak istemezsen: `python -m venv .venv`, sanal ortamı etkinleştir, sonra `pip install -e . --group dev` (pip 25.1+).

## 3. Frontend

```bash
cd frontend
npm install
npm run dev                      # http://localhost:3000
```

## Kontroller

Commit atmadan önce:

```bash
# backend/
uv run pytest                    # şema ve API testleri (izlek_test veritabanında)
uv run bash scripts/lint.sh      # mypy + ruff
uv run alembic check             # modeller ile migration'lar aynı mı?

# frontend/
npm run lint
npm run typecheck
npm test                         # birim testleri (src/lib/*.test.ts)
npm run build
```

## CI (GitHub Actions)

`.github/workflows/ci.yml`, `main` ve `develop` dallarına her push'ta ve her pull request'te yukarıdaki kontrollerin hepsini çalıştırır. Backend işi PostgreSQL'i bu depodaki `compose.yml` ile (PostgreSQL 18) başlatır; migration'ları ileri, geri ve yeniden ileri uygular. Sonuçlar GitHub'da deponun **Actions** sekmesinde görünür.

## Sık yapılan işler

**Veritabanı şemasını değiştirmek:** [backend/README.md › Şemayı değiştirmek](backend/README.md#şemayı-değiştirmek)

**Yeni bir endpoint eklemek:** `backend/app/api/routes/` altına bir dosya aç, `router = APIRouter(prefix=..., tags=[...])` tanımla ve `backend/app/api/main.py` içinde `api_router.include_router(...)` ile ekle. Veritabanı oturumu için parametreye `db: SessionDep` yaz.

**Yeni bir sayfa eklemek:** `frontend/src/app/<adres>/page.tsx` dosyası oluştur, ekranı `frontend/src/components/` altında yaz. Menüye eklemek için `frontend/src/components/layout/navigation.ts` dosyasını düzenle.

## Satır sonları

Depo `.gitattributes` ile bütün metin dosyalarını LF satır sonuyla tutar; Windows'ta da öyle kalır. Bu sayede gereksiz "her satır değişti" farkları ve `LF will be replaced by CRLF` uyarıları oluşmaz.
