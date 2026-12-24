"""Eğitilmiş modelin (.pkl) yüklenmesi ve tahmin üretmesi.

Dosyayı `app/ml/train.py` üretir. İçinde scikit-learn Pipeline'ı vardır:
TF-IDF + lojistik regresyon. Model ham metni değil `model_input()` çıktısını görür.
"""

import re
import time
from collections import Counter
from collections.abc import Callable
from functools import lru_cache
from pathlib import Path
from typing import Any

import joblib

from app.core.config import ROOT_DIR
from app.models.enums import SentimentLabel
from app.models.ml_model import MLModel
from app.models.prediction import POSITIVE_THRESHOLD
from app.services.preprocess import NEGATIVE_EMOJI, POSITIVE_EMOJI, mark_negation, normalize
from app.services.sentiment import (
    BASELINE_MODEL_NAME,
    HighlightSpan,
    SentimentPrediction,
    predict_sentiment,
)

# Normalleştirilmiş metni parçalara ayırır: <smile> gibi işaretler, kelimeler (can't dahil), ! ve ?
TOKEN_PATTERN = r"<\w+>|[a-z0-9_]+(?:'[a-z]+)*|!+|\?+"
_TOKEN_RE = re.compile(TOKEN_PATTERN)

# Aynı parçaları ham metinde bulur; vurguların ekrandaki yeri buradan gelir.
_RAW_TOKEN_RE = re.compile(
    r"&(?:amp|lt|gt|quot|apos|#39);"
    r"|\bhttps?://\S+|\bwww\.\S+"
    r"|(?<!\w)@\w{1,15}"
    r"|(?<!\S)(?:<3|[:;=][-']?[)(DPp/|\]\[])(?=\s|$|[.,!?])"
    rf"|[{''.join(sorted(POSITIVE_EMOJI | NEGATIVE_EMOJI))}]"
    r"|[a-z0-9_]+(?:['`´‘’][a-z]+)*"
    r"|!+|\?+",
    re.IGNORECASE,
)

# Link, kullanıcı adı ve noktalama karara katılır ama ekranda vurgulanmaz.
_NOT_HIGHLIGHTED = re.compile(r"<url>|<user>|!+|\?+")
_MIN_HIGHLIGHT_WEIGHT = 0.4
_MAX_HIGHLIGHTS = 12

Predictor = Callable[[str], SentimentPrediction]


class ModelUnavailableError(RuntimeError):
    """Veritabanındaki aktif modelin dosyası yok ya da açılamıyor."""


def model_input(normalized: str) -> str:
    """Modelin eğitimde ve tahminde gördüğü metin."""
    return mark_negation(normalized)


def _utf16_length(text: str) -> int:
    """JavaScript metin konumlarını UTF-16 birimiyle sayar; çoğu emoji orada 2 birimdir."""
    return len(text.encode("utf-16-le")) // 2


class TrainedModel:
    def __init__(self, pipeline: Any) -> None:
        self._vectorizer = pipeline.named_steps["tfidf"]
        self._classifier = pipeline.named_steps["logreg"]
        self._vocabulary: dict[str, int] = self._vectorizer.vocabulary_
        self._coef = self._classifier.coef_[0]

    def predict(self, raw_text: str) -> SentimentPrediction:
        started = time.perf_counter()
        normalized = normalize(raw_text)
        features = self._vectorizer.transform([model_input(normalized)])
        prob_positive = round(float(self._classifier.predict_proba(features)[0, 1]), 4)
        highlights = self._highlights(raw_text, normalized, features)
        return SentimentPrediction(
            label=SentimentLabel.POSITIVE if prob_positive >= POSITIVE_THRESHOLD else SentimentLabel.NEGATIVE,
            prob_positive=prob_positive,
            highlights=highlights,
            normalized_text=normalized,
            latency_ms=max(1, round((time.perf_counter() - started) * 1000)),
        )

    def token_weights(self, normalized: str, features: Any) -> list[tuple[str, float]]:
        """Normalleştirilmiş metindeki her parçanın karara etkisi: artı olumluya, eksi olumsuza iter.

        Model doğrusaldır: her özelliğin etkisi katsayı × TF-IDF değeridir. İki kelimelik
        özelliklerin ("not good") etkisi kelimeler arasında eşit paylaştırılır. Etkilerin
        toplamı artı modelin sabiti, olasılığın logit değerini verir.
        """
        tokens = _TOKEN_RE.findall(model_input(normalized))
        effect = {
            int(i): float(v) * float(self._coef[i])
            for i, v in zip(features.indices, features.data, strict=True)
        }
        spans = [(i, i + n) for n in (1, 2) for i in range(len(tokens) - n + 1)]
        indexes = [self._vocabulary.get(" ".join(tokens[a:b])) for a, b in spans]
        occurrences = Counter(indexes)
        weights = [0.0] * len(tokens)
        for (a, b), index in zip(spans, indexes, strict=True):
            if index is not None and index in effect:
                share = effect[index] / occurrences[index] / (b - a)
                for i in range(a, b):
                    weights[i] += share
        return list(zip(_TOKEN_RE.findall(normalized), weights, strict=True))

    def _highlights(self, raw_text: str, normalized: str, features: Any) -> list[HighlightSpan]:
        weighted = self.token_weights(normalized, features)
        found: list[HighlightSpan] = []
        position = 0
        for match in _RAW_TOKEN_RE.finditer(raw_text):
            token = normalize(match.group(0))
            # Ham ve normalleştirilmiş parçalar aynı sıradadır; küçük kaymalara izin verilir.
            ahead = [t for t, _ in weighted[position : position + 4]]
            if token not in ahead:
                continue
            position += ahead.index(token) + 1
            weight = weighted[position - 1][1]
            if abs(weight) < _MIN_HIGHLIGHT_WEIGHT or _NOT_HIGHLIGHTED.fullmatch(token):
                continue
            start = _utf16_length(raw_text[: match.start()])
            found.append(
                HighlightSpan(
                    start=start,
                    end=start + _utf16_length(match.group(0)),
                    text=match.group(0),
                    weight=round(weight, 2),
                )
            )
        strongest = sorted(found, key=lambda h: abs(h.weight), reverse=True)[:_MAX_HIGHLIGHTS]
        return sorted(strongest, key=lambda h: h.start)


@lru_cache(maxsize=2)
def _load(path: Path, _mtime_ns: int) -> TrainedModel:
    # Dosya değişince _mtime_ns de değişir ve yeni model sunucu yeniden başlamadan yüklenir.
    return TrainedModel(joblib.load(path))


def predictor_for(model: MLModel | None) -> Predictor:
    """Aktif modelin tahmin fonksiyonunu döndürür; aktif model yoksa sözlük tahmincisini."""
    if model is None or model.name == BASELINE_MODEL_NAME:
        return predict_sentiment
    label = f"{model.name} {model.version}"
    if not model.artifact_path:
        raise ModelUnavailableError(f"Aktif modelin ({label}) dosya yolu kayıtlı değil.")
    path = ROOT_DIR / model.artifact_path
    try:
        return _load(path, path.stat().st_mtime_ns).predict
    except FileNotFoundError as exc:
        raise ModelUnavailableError(
            f"Aktif modelin ({label}) dosyası bulunamadı: {model.artifact_path}. "
            "backend klasöründe 'uv run python -m app.ml.train' ile üretin."
        ) from exc
    except Exception as exc:
        raise ModelUnavailableError(f"Aktif modelin ({label}) dosyası açılamadı.") from exc
