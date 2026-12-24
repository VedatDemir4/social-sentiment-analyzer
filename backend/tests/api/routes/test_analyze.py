from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import settings
from app.main import app
from app.models import MLModel
from app.services.preprocess import decode_entities, normalize, squeeze
from app.services.sentiment import BASELINE_MODEL_NAME, BASELINE_MODEL_VERSION

ANALYZE_URL = f"{settings.API_V1_STR}/analyze"
BATCH_URL = f"{settings.API_V1_STR}/analyze/batch"


class _EmptySession:
    """Veritabanı olmadan yalnızca endpoint ve temel tahminciyi sınamak için sahte oturum."""

    def scalars(self, *_: object) -> "_EmptyResult":
        return _EmptyResult()


class _EmptyResult:
    def one_or_none(self) -> None:
        return None


@pytest.fixture
def unit_client() -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = _EmptySession
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def db_client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_preprocess_helpers() -> None:
    assert decode_entities("AT&amp;T &quot;best&quot;") == 'AT&T "best"'
    assert squeeze("sooooo goooood") == "soo good"
    assert normalize("Check https://example.com @alice #Happy :)") == "check <url> <user> happy <smile>"


def test_analyze_positive_text(unit_client: TestClient) -> None:
    response = unit_client.post(ANALYZE_URL, json={"text": "I really love this awesome app!"})
    assert response.status_code == 200
    body = response.json()
    assert body["label"] == "positive"
    assert body["prob_positive"] > 0.7
    assert body["model"] == {"name": BASELINE_MODEL_NAME, "version": BASELINE_MODEL_VERSION}
    assert body["latency_ms"] >= 1
    assert any(h["text"].lower() == "love" for h in body["highlights"])


def test_analyze_negative_and_negation(unit_client: TestClient) -> None:
    response = unit_client.post(ANALYZE_URL, json={"text": "Not good at all, terrible experience."})
    assert response.status_code == 200
    body = response.json()
    assert body["label"] == "negative"
    assert body["prob_positive"] < 0.4


def test_analyze_rejects_blank_text(unit_client: TestClient) -> None:
    response = unit_client.post(ANALYZE_URL, json={"text": "   \t\n "})
    assert response.status_code == 422


def test_analyze_batch_preserves_order(unit_client: TestClient) -> None:
    texts = ["Amazing service, loved it!", "Worst crash ever, horrible.", "Arrived today."]
    response = unit_client.post(BATCH_URL, json={"texts": texts})
    assert response.status_code == 200
    results = response.json()["results"]
    assert len(results) == 3
    assert results[0]["label"] == "positive"
    assert results[1]["label"] == "negative"
    assert 0.0 <= results[2]["prob_positive"] <= 1.0


def test_analyze_batch_rejects_too_many_items(unit_client: TestClient) -> None:
    response = unit_client.post(BATCH_URL, json={"texts": ["hello"] * 51})
    assert response.status_code == 422


def test_analyze_uses_active_db_model(db_client: TestClient, db: Session, trained_artifact: Path) -> None:
    db.add(MLModel(name="tfidf-logreg", version="2.0", is_active=True, artifact_path=str(trained_artifact)))
    db.flush()

    response = db_client.post(ANALYZE_URL, json={"text": "Great job!"})
    assert response.status_code == 200
    body = response.json()
    assert body["model"] == {"name": "tfidf-logreg", "version": "2.0"}
    assert body["label"] == "positive"

    batch = db_client.post(BATCH_URL, json={"texts": ["love it", "hate it"]}).json()["results"]
    assert [r["label"] for r in batch] == ["positive", "negative"]


@pytest.mark.parametrize("artifact_path", [None, "data/models/yok.pkl"])
def test_analyze_reports_missing_model_file(
    db_client: TestClient, db: Session, artifact_path: str | None
) -> None:
    """Model dosyası yoksa sözlük tahmini eğitilmiş modelinmiş gibi gösterilmez; 503 döner."""
    db.add(MLModel(name="tfidf-logreg", version="2.0", is_active=True, artifact_path=artifact_path))
    db.flush()

    response = db_client.post(ANALYZE_URL, json={"text": "Great job!"})
    assert response.status_code == 503
    assert "tfidf-logreg 2.0" in response.json()["detail"]
