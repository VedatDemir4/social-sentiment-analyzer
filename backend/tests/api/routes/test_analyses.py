import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.core.config import settings
from app.main import app
from app.models import MLModel, Tag

URL = f"{settings.API_V1_STR}/analyses/"


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_create_get_list_update_delete_single_analysis(
    client: TestClient, db: Session, trained_artifact: Path
) -> None:
    db.add(MLModel(name="tfidf-logreg", version="1.0", is_active=True, artifact_path=str(trained_artifact)))
    db.flush()

    create_resp = client.post(
        URL,
        json={
            "type": "single",
            "source": "text",
            "title": "İlk tekli analiz",
            "comments": [{"text": "I love this product so much!"}],
            "tags": ["Kampanya", " kampanya ", "test"],
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    analysis_id = created["id"]
    assert created["tags"] == ["kampanya", "test"]
    assert len(created["comments"]) == 1
    assert created["comments"][0]["predictions"][0]["label"] == "positive"
    assert created["comments"][0]["predictions"][0]["model"] == {"name": "tfidf-logreg", "version": "1.0"}

    # Listeleme ve filtreleme
    list_resp = client.get(URL, params={"type": "single", "tag": "KAMPANYA"})
    assert list_resp.status_code == 200
    listing = list_resp.json()
    assert listing["total"] == 1
    assert listing["items"][0]["id"] == analysis_id
    assert listing["items"][0]["comment_count"] == 1

    # Detay
    detail_resp = client.get(f"{URL}{analysis_id}")
    assert detail_resp.status_code == 200
    assert detail_resp.json()["title"] == "İlk tekli analiz"

    # Güncelleme
    patch_resp = client.patch(
        f"{URL}{analysis_id}",
        json={"title": "Güncel başlık", "tags": ["yeni-etiket"]},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["title"] == "Güncel başlık"
    assert patch_resp.json()["tags"] == ["yeni-etiket"]

    # Geri bildirim (oluşturma + güncelleme)
    prediction_id = created["comments"][0]["predictions"][0]["id"]
    fb_resp = client.put(
        f"{URL}{analysis_id}/predictions/{prediction_id}/feedback",
        json={"corrected_label": "negative", "note": "İroni içeriyor"},
    )
    assert fb_resp.status_code == 200
    assert fb_resp.json()["corrected_label"] == "negative"

    fb_update_resp = client.put(
        f"{URL}{analysis_id}/predictions/{prediction_id}/feedback",
        json={"corrected_label": "positive", "note": "Aslında olumlu"},
    )
    assert fb_update_resp.status_code == 200
    assert fb_update_resp.json()["corrected_label"] == "positive"

    # Silme (etiketler kalmalı)
    del_resp = client.delete(f"{URL}{analysis_id}")
    assert del_resp.status_code == 204
    assert client.get(f"{URL}{analysis_id}").status_code == 404
    assert db.scalar(select(Tag).where(Tag.name == "yeni-etiket")) is not None


def test_create_batch_analysis_from_file(client: TestClient) -> None:
    response = client.post(
        URL,
        json={
            "type": "batch",
            "source": "file",
            "title": "ornek_yorumlar.csv",
            "source_filename": "ornek_yorumlar.csv",
            "column_mapping": {"text": "text", "date": "date", "platform": "platform"},
            "comments": [
                {"text": "Awesome update!", "platform": "X", "prob_positive": 0.92},
                {"text": "Broken again.", "platform": "Instagram", "prob_positive": 0.12},
            ],
            "tags": ["dosya"],
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert len(body["comments"]) == 2
    assert [c["predictions"][0]["label"] for c in body["comments"]] == ["positive", "negative"]


@pytest.mark.parametrize(
    "payload",
    [
        {"type": "single", "source": "paste", "title": "x", "comments": [{"text": "hi"}]},
        {"type": "batch", "source": "text", "title": "x", "comments": [{"text": "hi"}]},
        {"type": "batch", "source": "file", "title": "x", "comments": [{"text": "hi"}]},
        {
            "type": "batch",
            "source": "paste",
            "title": "x",
            "source_filename": "a.csv",
            "comments": [{"text": "hi"}],
        },
        {"type": "single", "source": "text", "title": "   ", "comments": [{"text": "hi"}]},
    ],
)
def test_create_analysis_validation_errors(client: TestClient, payload: dict[str, object]) -> None:
    response = client.post(URL, json=payload)
    assert response.status_code == 422


def test_get_missing_analysis_returns_404(client: TestClient) -> None:
    response = client.get(f"{URL}{uuid.uuid4()}")
    assert response.status_code == 404
