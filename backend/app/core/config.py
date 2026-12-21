"""Uygulama ayarları.

Değerler ortam değişkenlerinden ya da proje kökündeki .env dosyasından okunur.
Örnek değerler için kökteki .env.example dosyasına bakın.
"""

from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import AnyUrl, BeforeValidator, computed_field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]


def _parse_cors(value: Any) -> list[str] | str:
    """ "http://a,http://b" biçimindeki virgüllü listeyi de kabul eder."""
    if isinstance(value, str) and not value.startswith("["):
        return [item.strip() for item in value.split(",") if item.strip()]
    if isinstance(value, list | str):
        return value
    raise ValueError(value)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ROOT_DIR / ".env",
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
    )

    PROJECT_NAME: str = "İzlek"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: Literal["local", "staging", "production"] = "local"

    # Arayüzün adresi; CORS izinlerine otomatik eklenir.
    FRONTEND_HOST: str = "http://localhost:3000"
    # Ek izinli adresler, virgülle ayrılmış: "http://a.com,http://b.com"
    BACKEND_CORS_ORIGINS: Annotated[list[AnyUrl] | str, BeforeValidator(_parse_cors)] = []

    # SQLAlchemy bağlantı adresi. Sürücü olarak psycopg (v3) kullanılır.
    DATABASE_URL: str = "postgresql+psycopg://izlek:izlek@localhost:5432/izlek"
    # True olursa ORM'in ürettiği SQL konsola yazılır (yalnızca hata ayıklama için).
    DATABASE_ECHO: bool = False
    DATABASE_POOL_SIZE: int = 5
    DATABASE_MAX_OVERFLOW: int = 10

    @field_validator("DATABASE_URL")
    @classmethod
    def _require_psycopg_driver(cls, value: str) -> str:
        # "postgresql://" ya da "postgres://" ile verilen adresleri psycopg sürücüsüne çevir.
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix) :]
        if not value.startswith("postgresql+psycopg://"):
            raise ValueError("DATABASE_URL 'postgresql+psycopg://' ile başlamalı.")
        return value

    @computed_field  # type: ignore[prop-decorator]
    @property
    def all_cors_origins(self) -> list[str]:
        origins = [str(origin).rstrip("/") for origin in self.BACKEND_CORS_ORIGINS]
        return [*origins, self.FRONTEND_HOST.rstrip("/")]


settings = Settings()
