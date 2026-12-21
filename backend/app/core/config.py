"""Uygulama ayarları.

Değerler ortam değişkenlerinden ya da backend/.env dosyasından okunur.
Örnek değerler için backend/.env.example dosyasına bakın.
"""
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # SQLAlchemy bağlantı adresi. Sürücü olarak psycopg (v3) kullanılır.
    database_url: str = Field(
        default="postgresql+psycopg://izlek:izlek@localhost:5432/izlek",
        description="PostgreSQL bağlantı adresi",
    )
    # True olursa ORM'in ürettiği SQL konsola yazılır (yalnızca hata ayıklama için).
    database_echo: bool = False
    database_pool_size: int = 5
    database_max_overflow: int = 10

    @field_validator("database_url")
    @classmethod
    def _require_psycopg_driver(cls, value: str) -> str:
        # "postgresql://" ya da "postgres://" ile verilen adresleri psycopg sürücüsüne çevir.
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        if not value.startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL 'postgresql+psycopg://' ile başlamalı.")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
