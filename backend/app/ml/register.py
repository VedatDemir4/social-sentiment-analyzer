"""Eğitilmiş modeli veritabanına kaydeder ve API'nin kullandığı aktif model yapar.

backend/ klasöründe, tablolar kurulduktan sonra (uv run alembic upgrade head):

    uv run python -m app.ml.register
"""

import argparse
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.config import ROOT_DIR
from app.core.db import SessionLocal
from app.ml.train import MODEL_NAME, MODELS_DIR
from app.models import Dataset, MLModel

logger = logging.getLogger(__name__)

# Bilinen veri dosyalarının kaynağı.
DATASETS = {
    "Tweets.csv": {
        "name": "Twitter Tweets Sentiment Dataset",
        "source_url": "https://www.kaggle.com/datasets/yasserh/twitter-tweets-sentiment-dataset",
        "description": "İngilizce tweet'ler: olumlu, olumsuz, nötr (nötrler eğitimde kullanılmaz). CC0.",
    }
}


def _dataset_for(db: Session, info: dict[str, Any]) -> Dataset:
    sources: list[str] = info["sources"]
    known = DATASETS.get(sources[0]) if len(sources) == 1 else None
    values = known or {"name": " + ".join(sources)}
    dataset = db.scalars(select(Dataset).where(Dataset.name == values["name"])).one_or_none()
    if dataset is None:
        dataset = Dataset(**values)
        db.add(dataset)
    dataset.row_count = info["row_count"]
    return dataset


def register(db: Session, artifact: Path) -> MLModel:
    """Modeli ekler (aynı ad ve sürüm varsa günceller) ve tek aktif model yapar."""
    info: dict[str, Any] = json.loads(artifact.with_suffix(".json").read_text(encoding="utf-8"))
    name, version = info["name"], info["version"]

    # Veritabanı aynı anda tek aktif modele izin verir; önce eskisini kapat.
    db.execute(update(MLModel).where(MLModel.is_active).values(is_active=False))
    model = db.scalars(select(MLModel).where(MLModel.name == name, MLModel.version == version)).one_or_none()
    if model is None:
        model = MLModel(name=name, version=version)
        db.add(model)
    model.dataset = _dataset_for(db, info)
    model.algorithm = info["algorithm"]
    model.accuracy = info["metrics"]["accuracy"]
    model.f1_score = info["metrics"]["f1_macro"]
    model.metrics = info["metrics"]
    model.trained_at = datetime.fromisoformat(info["trained_at"])
    # Proje köküne göre yol: her makinede ve işletim sisteminde aynı kalır.
    path = artifact.resolve()
    model.artifact_path = (
        path.relative_to(ROOT_DIR).as_posix() if path.is_relative_to(ROOT_DIR) else path.as_posix()
    )
    model.is_active = True
    db.flush()
    return model


def main() -> None:
    parser = argparse.ArgumentParser(description="Eğitilmiş modeli veritabanına aktif model olarak kaydeder.")
    parser.add_argument("--version", default="1.0", help="kaydedilecek model sürümü")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    artifact = MODELS_DIR / f"{MODEL_NAME}-{args.version}.pkl"
    if not artifact.is_file() or not artifact.with_suffix(".json").is_file():
        raise SystemExit(f"Model bulunamadı: {artifact}. Önce: uv run python -m app.ml.train")
    try:
        with SessionLocal.begin() as db:
            model = register(db, artifact)
            logger.info(
                "Aktif model: %s %s (doğruluk %.1f%%)", model.name, model.version, (model.accuracy or 0) * 100
            )
    except OperationalError as exc:
        raise SystemExit(f"Veritabanına bağlanılamadı. PostgreSQL çalışıyor mu? {exc.orig}") from exc


if __name__ == "__main__":
    main()
