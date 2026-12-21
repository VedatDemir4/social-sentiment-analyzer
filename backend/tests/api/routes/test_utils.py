from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import settings
from app.main import app
from app.models import MLModel

URL = f"{settings.API_V1_STR}/utils/health-check/"


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    """Endpoint'leri test veritabanı oturumuyla çalıştırır."""
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_health_check_without_active_model(client: TestClient) -> None:
    response = client.get(URL)
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "model": None}


def test_health_check_reports_active_model(client: TestClient, db: Session) -> None:
    db.add_all(
        [
            MLModel(name="tfidf-logreg", version="1.0", is_active=False),
            MLModel(name="tfidf-logreg", version="1.1", is_active=True),
        ]
    )
    db.flush()
    response = client.get(URL)
    assert response.json()["model"] == {"name": "tfidf-logreg", "version": "1.1"}


def test_cors_allows_frontend(client: TestClient) -> None:
    response = client.options(
        URL,
        headers={"Origin": settings.FRONTEND_HOST, "Access-Control-Request-Method": "GET"},
    )
    assert response.headers["access-control-allow-origin"] == settings.FRONTEND_HOST


def test_health_check_reports_database_outage() -> None:
    """Veritabanına ulaşılamazsa 503 döner (arayüz bunu "Backend'e ulaşılamıyor" diye gösterir)."""

    class BrokenSession:
        def scalars(self, *_: object) -> None:
            raise OperationalError("SELECT 1", {}, Exception("bağlantı reddedildi"))

    app.dependency_overrides[get_db] = BrokenSession
    try:
        with TestClient(app) as test_client:
            response = test_client.get(URL)
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 503
