"""Testler gerçek bir PostgreSQL veritabanında çalışır.

TEST_DATABASE_URL ortam değişkeninden ya da proje kökündeki .env dosyasından okunur;
boş ya da tanımsızsa veritabanı testleri atlanır.

Test veritabanındaki tablolar her çalıştırmada silinip yeniden kurulur. Asıl
veritabanını yanlışlıkla silmemek için testler yalnızca adı "_test" ile biten ve
DATABASE_URL'den farklı bir veritabanında çalışır; değilse hiç başlamaz.
"""

import os
from collections.abc import Iterator
from pathlib import Path

import joblib
import pytest
from alembic import command
from alembic.config import Config
from dotenv import load_dotenv
from sqlalchemy import Connection, Engine, create_engine, make_url
from sqlalchemy.orm import Session

from app.core.config import Settings, settings
from app.ml.train import build_pipeline, to_inputs

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR.parent / ".env", override=False)


def _test_database_url() -> str | None:
    raw = os.environ.get("TEST_DATABASE_URL", "").strip()
    if not raw:
        return None
    # Settings, "postgresql://" adresini psycopg sürücüsüne çevirir.
    url = make_url(Settings(DATABASE_URL=raw).DATABASE_URL)
    main = make_url(settings.DATABASE_URL)
    if not (url.database or "").endswith("_test"):
        pytest.exit(
            f"TEST_DATABASE_URL'deki veritabanı adı '_test' ile bitmeli (şu an: {url.database!r}). "
            "Testler bu veritabanındaki tabloları siler.",
            returncode=4,
        )
    if (url.host, url.port, url.database) == (main.host, main.port, main.database):
        pytest.exit("TEST_DATABASE_URL, DATABASE_URL ile aynı veritabanını gösteriyor.", returncode=4)
    return url.render_as_string(hide_password=False)


def _alembic_config(connection: Connection) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "app" / "alembic"))
    cfg.attributes["connection"] = connection
    return cfg


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    url = _test_database_url()
    if url is None:
        pytest.skip("TEST_DATABASE_URL tanımlı değil")
    engine = create_engine(url)
    # Migration'ları baştan sona, geri ve tekrar ileri çalıştırır:
    # hem upgrade hem downgrade adımları her test çalışmasında sınanmış olur.
    with engine.begin() as conn:
        cfg = _alembic_config(conn)
        command.downgrade(cfg, "base")
        command.upgrade(cfg, "head")
        command.downgrade(cfg, "base")
        command.upgrade(cfg, "head")
    yield engine
    engine.dispose()


@pytest.fixture
def connection(engine: Engine) -> Iterator[Connection]:
    with engine.connect() as conn:
        yield conn


@pytest.fixture
def db(connection: Connection) -> Iterator[Session]:
    """Her test kendi işleminde (transaction) çalışır ve sonunda geri alınır."""
    outer = connection.begin()
    session = Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()
        outer.rollback()


@pytest.fixture(scope="session")
def trained_artifact(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Birkaç cümleyle eğitilmiş küçük bir model dosyası. Asıl model git'te olmadığı için
    testler (ve CI) ona bağlı değildir."""
    positive = ["I love this", "great job", "love it, great", "this is awesome :)", "awesome job :)"]
    negative = ["I hate this", "bad job", "hate it, bad", "I don't love this :/", "don't love it :/"]
    texts = [*positive, *negative] * 3
    pipeline = build_pipeline().fit(to_inputs(texts), ([1] * 5 + [0] * 5) * 3)
    path = tmp_path_factory.mktemp("models") / "tiny.pkl"
    joblib.dump(pipeline, path)
    return path
