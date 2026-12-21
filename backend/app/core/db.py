"""Veritabanı bağlantısı."""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    echo=settings.DATABASE_ECHO,
    pool_size=settings.DATABASE_POOL_SIZE,
    max_overflow=settings.DATABASE_MAX_OVERFLOW,
    pool_pre_ping=True,  # kopmuş bağlantıları kullanmadan önce yakalar
)

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
