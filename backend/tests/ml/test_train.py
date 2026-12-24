import json
from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ml import train as train_module
from app.ml.register import register
from app.ml.train import prepare, read_rows, save, train
from app.models import MLModel
from app.services.trained_model import predictor_for


def _rows() -> list[tuple[str, str]]:
    rows = [(f"I love number {i}", "positive") for i in range(30)]
    rows += [(f"I hate number {i}", "negative") for i in range(30)]
    return [*rows, ("Number seven", "neutral")]


def test_read_rows_accepts_known_column_names(tmp_path: Path) -> None:
    path = tmp_path / "a.csv"
    path.write_bytes(
        'ItemID,Sentiment,SentimentText\n1,0,"bad, caf\xe9"\n2,1,good\n3,9,?\n'.encode("latin-1")
    )
    assert list(read_rows(path)) == [("bad, café", "negative"), ("good", "positive")]


def test_read_rows_rejects_unknown_columns(tmp_path: Path) -> None:
    path = tmp_path / "leaderboard.csv"
    path.write_text("Rank,TeamName\n1,x\n", encoding="utf-8")
    with pytest.raises(SystemExit, match=r"leaderboard\.csv"):
        list(read_rows(path))


def test_prepare_removes_duplicates_and_conflicts() -> None:
    texts, targets, neutral = prepare(
        [
            ("Good", "positive"),
            ("good ", "positive"),
            ("hm", "positive"),
            ("hm", "negative"),
            ("ok", "neutral"),
        ]
    )
    assert (texts, targets, neutral) == (["Good"], [1], ["ok"])


def test_train_save_and_register(db: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(train_module, "MODELS_DIR", tmp_path)
    old = MLModel(name="eski", version="1.0", is_active=True)
    db.add(old)
    db.flush()

    pipeline, metrics = train(_rows())
    artifact = save(pipeline, metrics, "9.9", [Path("Tweets.csv")], len(_rows()))
    assert json.loads(artifact.with_suffix(".json").read_text(encoding="utf-8"))["version"] == "9.9"
    assert metrics["train_rows"] + metrics["test_rows"] == 60

    # İkinci kayıt yeni satır açmaz, aynı modeli günceller.
    assert register(db, artifact) is register(db, artifact)
    active = db.scalars(select(MLModel).where(MLModel.is_active)).one()
    assert (active.name, active.version) == ("tfidf-logreg", "9.9")
    assert active.dataset is not None and active.dataset.row_count == 61
    assert active.accuracy == metrics["accuracy"]
    db.refresh(old)
    assert old.is_active is False
    assert predictor_for(active)("I love number 3").prob_positive > 0.5
