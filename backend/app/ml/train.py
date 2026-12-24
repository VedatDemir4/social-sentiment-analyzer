"""Duygu analizi modelini eğitir, ölçer ve dosyaya kaydeder. Veritabanı gerekmez.

backend/ klasöründe:

    uv run python -m app.ml.train

Çıktılar: data/models/<ad>-<sürüm>.pkl (model) ve aynı adlı .json (ölçümler).
"""

import argparse
import csv
import json
import logging
from collections.abc import Iterator
from datetime import UTC, datetime
from io import StringIO
from pathlib import Path
from typing import Any

import joblib
import sklearn
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline

from app.core.config import ROOT_DIR
from app.models.prediction import POSITIVE_THRESHOLD
from app.services.preprocess import normalize
from app.services.sentiment import predict_sentiment
from app.services.trained_model import TOKEN_PATTERN, model_input

logger = logging.getLogger(__name__)

MODEL_NAME = "tfidf-logreg"
DEFAULT_DATA = ROOT_DIR / "data" / "raw" / "Tweets.csv"
MODELS_DIR = ROOT_DIR / "data" / "models"
SEED = 42
TEST_SIZE = 0.2
# Arayüzün "Kararsız" saydığı aralık (frontend/src/lib/config.ts › UNCERTAIN_BAND).
UNCERTAIN_LOW, UNCERTAIN_HIGH = 0.25, 0.75

TEXT_COLUMNS = ("text", "sentimenttext", "tweet")
LABEL_COLUMNS = ("sentiment", "airline_sentiment", "label", "target")
LABELS = {
    "positive": "positive",
    "1": "positive",
    "4": "positive",  # Sentiment140
    "negative": "negative",
    "0": "negative",
    "neutral": "neutral",
}


def build_pipeline() -> Pipeline:
    """Tek kelimeler ve kelime çiftleri ("not good") üzerinde lojistik regresyon."""
    return Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    lowercase=False,  # normalize() zaten küçük harfe çevirir
                    token_pattern=TOKEN_PATTERN,
                    ngram_range=(1, 2),
                    min_df=2,
                    sublinear_tf=True,
                ),
            ),
            ("logreg", LogisticRegression(C=3.0, max_iter=2000)),
        ]
    )


def to_inputs(texts: list[str]) -> list[str]:
    """Ham metinleri, API'nin tahmin sırasında yaptığı ön işlemeden geçirir."""
    return [model_input(normalize(text)) for text in texts]


def _find_column(headers: list[str], candidates: tuple[str, ...], path: Path) -> int:
    lowered = [h.strip().lower() for h in headers]
    for name in candidates:
        if name in lowered:
            return lowered.index(name)
    raise SystemExit(f"{path.name}: şu sütunlardan biri gerekli: {', '.join(candidates)}")


def read_rows(path: Path) -> Iterator[tuple[str, str]]:
    """CSV'den (metin, etiket) çiftleri okur; tanınmayan etiketler atlanır."""
    raw = path.read_bytes()
    try:
        content = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        content = raw.decode("latin-1")
    reader = csv.reader(StringIO(content, newline=""))
    headers = next(reader)
    text_at = _find_column(headers, TEXT_COLUMNS, path)
    label_at = _find_column(headers, LABEL_COLUMNS, path)
    for row in reader:
        if len(row) > max(text_at, label_at):
            label = LABELS.get(row[label_at].strip().lower())
            if label and row[text_at].strip():
                yield row[text_at], label


def prepare(rows: list[tuple[str, str]]) -> tuple[list[str], list[int], list[str]]:
    """Olumlu/olumsuz örnekleri (ham metin, 0/1) ve nötr metinleri ayırır.

    Normalleştirilince aynı olan tweet'ler teke iner; yoksa aynı tweet hem eğitime hem teste
    düşüp başarıyı olduğundan yüksek gösterebilir. Etiketi çelişenler atılır.
    """
    labels: dict[str, set[str]] = {}
    originals: dict[str, str] = {}
    for text, label in rows:
        key = normalize(text)
        labels.setdefault(key, set()).add(label)
        originals.setdefault(key, text)
    clean = [(originals[key], next(iter(found))) for key, found in labels.items() if len(found) == 1]
    texts = [text for text, label in clean if label != "neutral"]
    targets = [int(label == "positive") for _, label in clean if label != "neutral"]
    neutral = [text for text, label in clean if label == "neutral"]
    return texts, targets, neutral


def train(rows: list[tuple[str, str]]) -> tuple[Pipeline, dict[str, Any]]:
    """Modeli verinin %80'iyle eğitir, ayrılan %20'siyle ölçer."""
    texts, targets, neutral = prepare(rows)
    train_x, test_x, train_y, test_y = train_test_split(
        texts, targets, test_size=TEST_SIZE, stratify=targets, random_state=SEED
    )
    train_inputs = to_inputs(train_x)
    folds = StratifiedKFold(5, shuffle=True, random_state=SEED)
    cv = cross_val_score(build_pipeline(), train_inputs, train_y, cv=folds, scoring="accuracy")

    pipeline = build_pipeline().fit(train_inputs, train_y)
    probabilities = pipeline.predict_proba(to_inputs(test_x))[:, 1]
    predicted = (probabilities >= POSITIVE_THRESHOLD).astype(int)
    uncertain = (probabilities >= UNCERTAIN_LOW) & (probabilities <= UNCERTAIN_HIGH)
    correct = predicted == test_y
    lexicon = [int(predict_sentiment(t).prob_positive >= POSITIVE_THRESHOLD) for t in test_x]

    metrics: dict[str, Any] = {
        "accuracy": round(float(accuracy_score(test_y, predicted)), 4),
        "f1_macro": round(float(f1_score(test_y, predicted, average="macro")), 4),
        "confusion_matrix": {
            "labels": ["negative", "positive"],  # satır: gerçek, sütun: tahmin
            "matrix": confusion_matrix(test_y, predicted).tolist(),
        },
        "cv_accuracy_mean": round(float(cv.mean()), 4),
        "cv_accuracy_std": round(float(cv.std()), 4),
        "uncertain_ratio": round(float(uncertain.mean()), 4),
        "accuracy_outside_uncertain": round(float(correct[~uncertain].mean()), 4),
        "lexicon_baseline_accuracy": round(float(accuracy_score(test_y, lexicon)), 4),
        "train_rows": len(train_x),
        "test_rows": len(test_x),
        "vocabulary_size": len(pipeline.named_steps["tfidf"].vocabulary_),
    }
    if neutral:
        p = pipeline.predict_proba(to_inputs(neutral))[:, 1]
        in_band = (p >= UNCERTAIN_LOW) & (p <= UNCERTAIN_HIGH)
        metrics["neutral_uncertain_ratio"] = round(float(in_band.mean()), 4)
    return pipeline, metrics


def save(pipeline: Pipeline, metrics: dict[str, Any], version: str, sources: list[Path], rows: int) -> Path:
    """Modeli ve ölçümleri yan yana iki dosyaya yazar."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    artifact = MODELS_DIR / f"{MODEL_NAME}-{version}.pkl"
    joblib.dump(pipeline, artifact, compress=3)
    info = {
        "name": MODEL_NAME,
        "version": version,
        "algorithm": "tfidf+logreg",
        "artifact": artifact.name,
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "sources": [source.name for source in sources],
        "row_count": rows,
        "scikit_learn": sklearn.__version__,
        "metrics": metrics,
    }
    artifact.with_suffix(".json").write_text(
        json.dumps(info, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    return artifact


def main() -> None:
    parser = argparse.ArgumentParser(description="Duygu analizi modelini eğitir.")
    parser.add_argument("--data", type=Path, nargs="+", default=[DEFAULT_DATA], help="bir ya da daha çok CSV")
    parser.add_argument("--version", default="1.0", help="model sürümü (ör. 1.1)")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    missing = [str(path) for path in args.data if not path.is_file()]
    if missing:
        raise SystemExit(f"Veri dosyası bulunamadı: {', '.join(missing)}")
    rows = [row for path in args.data for row in read_rows(path)]
    pipeline, metrics = train(rows)
    artifact = save(pipeline, metrics, args.version, args.data, len(rows))

    logger.info("Doğruluk: %.1f%%  ·  F1: %.3f", metrics["accuracy"] * 100, metrics["f1_macro"])
    logger.info("Karşılaştırma, sözlük tahmincisi: %.1f%%", metrics["lexicon_baseline_accuracy"] * 100)
    logger.info("Eğitim / test: %d / %d tweet", metrics["train_rows"], metrics["test_rows"])
    logger.info("Kaydedildi: %s", artifact)


if __name__ == "__main__":
    main()
