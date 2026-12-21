"""Veritabanı şeması ve ORM modelleri için testler."""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import CheckConstraint, func, inspect, select
from sqlalchemy.exc import IntegrityError, StatementError
from sqlalchemy.orm import Session

from app.models import (
    Analysis,
    AnalysisSource,
    AnalysisType,
    Base,
    Comment,
    Dataset,
    Feedback,
    MLModel,
    Prediction,
    SentimentLabel,
    Tag,
)
from app.models.prediction import POSITIVE_THRESHOLD

# --- yardımcılar -------------------------------------------------------------


def make_model(db: Session, name: str = "tfidf-logreg", version: str = "1.0", **kw) -> MLModel:
    model = MLModel(name=name, version=version, **kw)
    db.add(model)
    db.flush()
    return model


def make_batch(db: Session, model: MLModel, texts_and_probs: list[tuple[str, float]]) -> Analysis:
    analysis = Analysis(
        type=AnalysisType.BATCH,
        source=AnalysisSource.FILE,
        title="ornek_yorumlar.csv",
        source_filename="ornek_yorumlar.csv",
        column_mapping={"text": "text", "date": "date", "platform": "platform"},
    )
    for i, (text, p) in enumerate(texts_and_probs):
        comment = Comment(position=i, text=text, platform="X")
        comment.predictions.append(Prediction(model=model, prob_positive=p))
        analysis.comments.append(comment)
    db.add(analysis)
    db.flush()
    return analysis


def assert_rejected(db: Session, action: Callable[[], None], constraint: str) -> None:
    """Veritabanının işlemi verilen adlı kısıt yüzünden reddettiğini doğrular."""
    with pytest.raises(IntegrityError) as exc:
        with db.begin_nested():
            action()
            db.flush()
    assert constraint in str(exc.value.orig)


# --- şema --------------------------------------------------------------------


def test_migration_matches_models(connection):
    """Migration'lar ile ORM modelleri birebir aynı şemayı tanımlamalı."""
    diff = compare_metadata(MigrationContext.configure(connection), Base.metadata)
    assert diff == []


def test_check_constraints_match_models(connection):
    """Alembic CHECK kısıtlarını karşılaştırmaz; adlarını burada biz karşılaştırırız.
    Modele eklenen bir kısıt için migration yazılmayı unutulursa bu test yakalar."""
    inspector = inspect(connection)
    for table in Base.metadata.sorted_tables:
        in_models = {str(c.name) for c in table.constraints if isinstance(c, CheckConstraint)}
        in_db = {c["name"] for c in inspector.get_check_constraints(table.name)}
        assert in_db == in_models, table.name


def test_label_threshold_matches_python_constant(db: Session):
    """Etiketi veritabanı hesaplar. Python'daki POSITIVE_THRESHOLD değişir de migration
    yazılmazsa (Alembic bu farkı görmez) bu test başarısız olur."""
    model = make_model(db)
    below = POSITIVE_THRESHOLD - 1e-9
    analysis = make_batch(db, model, [("at", POSITIVE_THRESHOLD), ("below", below)])
    db.expire_all()
    labels = [c.predictions[0].label for c in db.get(Analysis, analysis.id).comments]
    assert labels == [SentimentLabel.POSITIVE, SentimentLabel.NEGATIVE]


# --- kayıt ve ilişkiler -------------------------------------------------------


def test_full_analysis_graph(db: Session):
    dataset = Dataset(
        name="Kaggle Twitter Sentiment", source_url="https://www.kaggle.com/c/twitter-sentiment-analysis"
    )
    model = make_model(
        db, dataset=dataset, accuracy=0.78, metrics={"confusion_matrix": [[1, 2], [3, 4]]}, is_active=True
    )
    analysis = make_batch(
        db, model, [("Loving the new update!", 0.94), ("Worst service ever.", 0.06), ("Arrived today.", 0.5)]
    )
    analysis.tags.append(Tag(name="kampanya"))
    db.flush()
    db.expire_all()

    loaded = db.get(Analysis, analysis.id)
    assert isinstance(loaded.id, uuid.UUID)
    assert loaded.created_at.tzinfo is not None
    assert [c.position for c in loaded.comments] == [0, 1, 2]
    assert [t.name for t in loaded.tags] == ["kampanya"]
    assert loaded.column_mapping["platform"] == "platform"
    assert model.dataset.models == [model]

    labels = [c.predictions[0].label for c in loaded.comments]
    # Etiketi veritabanı hesaplar; 0.5 olumlu tarafa düşer.
    assert labels == [SentimentLabel.POSITIVE, SentimentLabel.NEGATIVE, SentimentLabel.POSITIVE]


def test_label_follows_probability_on_update(db: Session):
    model = make_model(db)
    prediction = make_batch(db, model, [("meh", 0.9)]).comments[0].predictions[0]
    prediction.prob_positive = 0.1
    db.flush()
    db.refresh(prediction)
    assert prediction.label is SentimentLabel.NEGATIVE


def test_single_analysis_with_feedback(db: Session):
    model = make_model(db)
    analysis = Analysis(
        type=AnalysisType.SINGLE, source=AnalysisSource.TEXT, title="Oh great, another update."
    )
    comment = Comment(position=0, text="Oh great, another update.")
    prediction = Prediction(
        model=model, prob_positive=0.71, highlights=[{"start": 3, "end": 8, "text": "great", "weight": 2.0}]
    )
    prediction.feedback = Feedback(corrected_label=SentimentLabel.NEGATIVE)
    comment.predictions.append(prediction)
    analysis.comments.append(comment)
    db.add(analysis)
    db.flush()

    assert prediction.feedback.corrected_label is SentimentLabel.NEGATIVE
    assert prediction.highlights[0]["text"] == "great"


def test_same_comment_can_be_rescored_by_new_model(db: Session):
    old, new = make_model(db, version="1.0"), make_model(db, version="2.0")
    comment = make_batch(db, old, [("not bad at all", 0.3)]).comments[0]
    comment.predictions.append(Prediction(model=new, prob_positive=0.8))
    db.flush()
    assert {p.model.version for p in comment.predictions} == {"1.0", "2.0"}


# --- silme davranışı ----------------------------------------------------------


def test_deleting_analysis_cascades_but_keeps_tags_and_model(db: Session):
    model = make_model(db)
    analysis = make_batch(db, model, [("good", 0.9), ("bad", 0.1)])
    analysis.comments[0].predictions[0].feedback = Feedback(corrected_label=SentimentLabel.NEGATIVE)
    analysis.tags.append(Tag(name="silinecek-analiz"))
    db.flush()

    db.delete(analysis)
    db.flush()

    for entity in (Comment, Prediction, Feedback):
        assert db.scalar(select(func.count()).select_from(entity)) == 0
    assert db.scalar(select(Tag).where(Tag.name == "silinecek-analiz")) is not None
    assert db.get(MLModel, model.id) is not None


def test_model_with_predictions_cannot_be_deleted(db: Session):
    model = make_model(db)
    make_batch(db, model, [("good", 0.9)])
    assert_rejected(db, lambda: db.delete(model), "fk_predictions_model_id_ml_models")


def test_dataset_used_by_model_cannot_be_deleted(db: Session):
    dataset = Dataset(name="Kaggle")
    make_model(db, dataset=dataset)
    assert_rejected(db, lambda: db.delete(dataset), "fk_ml_models_dataset_id_datasets")


# --- kısıtlar -----------------------------------------------------------------


def test_only_one_active_model(db: Session):
    make_model(db, version="1.0", is_active=True)
    make_model(db, version="1.1", is_active=False)
    assert_rejected(
        db, lambda: db.add(MLModel(name="x", version="2.0", is_active=True)), "uq_ml_models_one_active"
    )


@pytest.mark.parametrize("prob", [-0.01, 1.01])
def test_probability_must_be_between_0_and_1(db: Session, prob: float):
    model = make_model(db)
    comment = make_batch(db, model, [("ok", 0.5)]).comments[0]
    other = make_model(db, version="9")
    assert_rejected(
        db,
        lambda: comment.predictions.append(Prediction(model=other, prob_positive=prob)),
        "ck_predictions_prob_positive_range",
    )


def test_duplicate_prediction_for_same_model_rejected(db: Session):
    model = make_model(db)
    comment = make_batch(db, model, [("ok", 0.5)]).comments[0]
    assert_rejected(
        db,
        lambda: db.add(Prediction(comment_id=comment.id, model_id=model.id, prob_positive=0.7)),
        "uq_predictions_comment_id_model_id",
    )


def test_duplicate_comment_position_rejected(db: Session):
    analysis = make_batch(db, make_model(db), [("a", 0.5)])
    assert_rejected(
        db,
        lambda: db.add(Comment(analysis_id=analysis.id, position=0, text="b")),
        "uq_comments_analysis_id_position",
    )


@pytest.mark.parametrize(
    ("kwargs", "constraint"),
    [
        ({"type": AnalysisType.SINGLE, "source": AnalysisSource.PASTE}, "ck_analyses_type_matches_source"),
        ({"type": AnalysisType.BATCH, "source": AnalysisSource.TEXT}, "ck_analyses_type_matches_source"),
        ({"type": AnalysisType.BATCH, "source": AnalysisSource.FILE}, "ck_analyses_filename_only_for_file"),
        (
            {"type": AnalysisType.BATCH, "source": AnalysisSource.PASTE, "source_filename": "a.csv"},
            "ck_analyses_filename_only_for_file",
        ),
        (
            {"type": AnalysisType.SINGLE, "source": AnalysisSource.TEXT, "title": ""},
            "ck_analyses_title_not_blank",
        ),
        (
            {"type": AnalysisType.SINGLE, "source": AnalysisSource.TEXT, "title": " \t\n "},
            "ck_analyses_title_not_blank",
        ),
    ],
)
def test_invalid_analysis_rejected(db: Session, kwargs: dict, constraint: str):
    kwargs = {"title": "deneme", **kwargs}
    assert_rejected(db, lambda: db.add(Analysis(**kwargs)), constraint)


@pytest.mark.parametrize(
    ("name", "constraint"),
    [("Kampanya", "ck_tags_name_lowercase"), ("", "ck_tags_name_length"), ("   ", "ck_tags_name_not_blank")],
)
def test_invalid_tag_rejected(db: Session, name: str, constraint: str):
    assert_rejected(db, lambda: db.add(Tag(name=name)), constraint)


def test_duplicate_tag_rejected(db: Session):
    db.add(Tag(name="kampanya"))
    db.flush()
    assert_rejected(db, lambda: db.add(Tag(name="kampanya")), "uq_tags_name")


@pytest.mark.parametrize("text", ["", "   ", "\n\t"])
def test_blank_comment_rejected(db: Session, text: str):
    analysis = make_batch(db, make_model(db), [("a", 0.5)])
    assert_rejected(
        db,
        lambda: db.add(Comment(analysis_id=analysis.id, position=1, text=text)),
        "ck_comments_text_not_blank",
    )


def test_text_with_surrounding_spaces_is_kept(db: Session):
    analysis = make_batch(db, make_model(db), [("  ok  ", 0.5)])
    assert analysis.comments[0].text == "  ok  "


def test_too_long_platform_rejected(db: Session):
    """Uzunluk sınırını veritabanı da korur; API bu sınırı önceden doğrulamalı."""
    from sqlalchemy.exc import DataError

    from app.models.limits import PLATFORM_MAX

    analysis = make_batch(db, make_model(db), [("a", 0.5)])
    with pytest.raises(DataError):
        with db.begin_nested():
            db.add(Comment(analysis_id=analysis.id, position=1, text="b", platform="x" * (PLATFORM_MAX + 1)))
            db.flush()


def test_tag_change_updates_analysis_timestamp(db: Session):
    analysis = make_batch(db, make_model(db), [("a", 0.5)])
    past = datetime(2000, 1, 1, tzinfo=UTC)
    analysis.updated_at = past
    db.flush()
    db.refresh(analysis)
    assert analysis.updated_at == past

    analysis.tags.append(Tag(name="yeni-etiket"))
    db.flush()
    db.refresh(analysis)
    assert analysis.updated_at > past + timedelta(days=1)

    # Etiket silmek de tarihi günceller.
    analysis.updated_at = past
    db.flush()
    analysis.tags.clear()
    db.flush()
    db.refresh(analysis)
    assert analysis.updated_at > past + timedelta(days=1)


def test_unknown_enum_value_rejected_before_reaching_database(db: Session):
    with pytest.raises(StatementError):
        with db.begin_nested():
            db.add(Analysis(type="neutral", source=AnalysisSource.TEXT, title="x"))
            db.flush()


def test_posted_at_keeps_timezone(db: Session):
    analysis = make_batch(db, make_model(db), [("a", 0.5)])
    comment = analysis.comments[0]
    comment.posted_at = datetime(2026, 10, 28, 9, 30, tzinfo=UTC)
    comment.posted_at_raw = "2026-10-28 12:30 +03:00"
    db.flush()
    db.refresh(comment)
    assert comment.posted_at == datetime(2026, 10, 28, 9, 30, tzinfo=UTC)
