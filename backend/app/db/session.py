"""Veritabanı bağlantısı ve oturum (session) yönetimi."""
from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

_settings = get_settings()

engine = create_engine(
    _settings.database_url,
    echo=_settings.database_echo,
    pool_size=_settings.database_pool_size,
    max_overflow=_settings.database_max_overflow,
    pool_pre_ping=True,  # kopmuş bağlantıları kullanmadan önce yakalar
)

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """Her istek için bir oturum açar, iş bitince kapatır.

    FastAPI'de bağımlılık olarak kullanılır: `db: Session = Depends(get_db)`.
    Hata olursa yapılan değişiklikler geri alınır.
    """
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
