from pathlib import Path

import joblib
import pytest

from app.models import MLModel, SentimentLabel
from app.services.preprocess import normalize
from app.services.sentiment import predict_sentiment
from app.services.trained_model import ModelUnavailableError, TrainedModel, model_input, predictor_for


@pytest.fixture(scope="module")
def model(trained_artifact: Path) -> TrainedModel:
    return TrainedModel(joblib.load(trained_artifact))


def test_predicts_sentiment_and_negation(model: TrainedModel) -> None:
    assert model.predict("I love this!").label is SentimentLabel.POSITIVE
    assert model.predict("I hate this!").label is SentimentLabel.NEGATIVE
    assert model.predict("I don’t love it").label is SentimentLabel.NEGATIVE


def test_highlights_use_javascript_offsets(model: TrainedModel) -> None:
    """Arayüz vurguları `text.slice(start, end)` ile çizer; emojiler orada 2 birim sayılır."""
    text = "😡 @bob I LOOOVE &amp; love this :)"
    highlights = model.predict(text).highlights
    assert {"love", ":)"} <= {h.text for h in highlights}
    units = text.encode("utf-16-le")
    for h in highlights:
        assert units[h.start * 2 : h.end * 2].decode("utf-16-le") == h.text


def test_token_weights_add_up_to_the_decision(model: TrainedModel, trained_artifact: Path) -> None:
    pipeline = joblib.load(trained_artifact)
    normalized = normalize("I don't love this great great job")
    features = pipeline.named_steps["tfidf"].transform([model_input(normalized)])
    total = sum(weight for _, weight in model.token_weights(normalized, features))
    intercept = pipeline.named_steps["logreg"].intercept_[0]
    assert total + intercept == pytest.approx(pipeline.decision_function([model_input(normalized)])[0])


def test_unknown_words_still_get_a_probability(model: TrainedModel) -> None:
    prediction = model.predict("zzz qqq")
    assert 0 <= prediction.prob_positive <= 1
    assert prediction.highlights == []


def test_predictor_for_falls_back_only_without_active_model(tmp_path: Path) -> None:
    assert predictor_for(None) is predict_sentiment
    broken = tmp_path / "broken.pkl"
    broken.write_text("model değil", encoding="utf-8")
    for artifact_path in (None, "data/models/yok.pkl", str(broken)):
        with pytest.raises(ModelUnavailableError):
            predictor_for(MLModel(name="tfidf-logreg", version="1.0", artifact_path=artifact_path))
