"""Duygu analizi tahmin servisi.

Eğitilmiş NLP modeli henüz veritabanına ve diske eklenmediğinde, arayüzle
uyumlu çalışan sözlük tabanlı bir temel tahminci (baseline) devreye girer.
Eğitilmiş model eklendiğinde bu katmandan yüklenecektir.
"""

import math
import re
import time
from dataclasses import dataclass

from app.models.enums import SentimentLabel
from app.models.prediction import POSITIVE_THRESHOLD
from app.services.preprocess import POSITIVE_EMOTICONS, decode_entities, normalize, squeeze

_LEXICON: dict[str, float] = {
    # olumlu
    "love": 2.5,
    "loved": 2.5,
    "loving": 2.2,
    "amazing": 2.5,
    "awesome": 2.5,
    "great": 2.0,
    "good": 1.5,
    "nice": 1.5,
    "happy": 2.0,
    "thanks": 1.5,
    "thank": 1.5,
    "best": 2.0,
    "excellent": 2.5,
    "perfect": 2.5,
    "fast": 1.0,
    "beautiful": 2.0,
    "cool": 1.2,
    "fun": 1.5,
    "glad": 1.8,
    "enjoy": 1.8,
    "enjoyed": 1.8,
    "wonderful": 2.5,
    "fantastic": 2.5,
    "recommend": 1.5,
    "like": 0.8,
    "lol": 0.6,
    "yay": 2.0,
    "win": 1.2,
    "excited": 2.0,
    "helpful": 1.6,
    "smooth": 1.0,
    "easy": 1.0,
    "works": 0.8,
    "fixed": 1.0,
    "cute": 1.6,
    "haha": 1.0,
    "sweet": 1.5,
    "proud": 1.8,
    "finally": 0.6,
    "congrats": 2.0,
    # olumsuz
    "hate": -2.5,
    "hated": -2.5,
    "terrible": -2.5,
    "awful": -2.5,
    "bad": -1.8,
    "worst": -2.8,
    "sad": -1.8,
    "angry": -2.0,
    "crash": -1.8,
    "crashes": -1.8,
    "crashing": -1.8,
    "broken": -2.0,
    "breaks": -1.6,
    "bug": -1.4,
    "bugs": -1.4,
    "error": -1.4,
    "slow": -1.2,
    "late": -1.2,
    "fail": -1.8,
    "failed": -1.8,
    "disappointed": -2.2,
    "disappointing": -2.2,
    "frustrating": -2.2,
    "frustrated": -2.2,
    "annoying": -2.0,
    "useless": -2.4,
    "sucks": -2.4,
    "problem": -1.2,
    "issue": -1.0,
    "refund": -1.0,
    "scam": -2.8,
    "waste": -2.0,
    "sick": -1.2,
    "miss": -0.8,
    "sorry": -0.8,
    "ugh": -1.8,
    "rude": -2.2,
    "waiting": -0.8,
    "lost": -1.2,
    "hurt": -1.6,
    "tired": -1.2,
    "boring": -1.8,
    "horrible": -2.6,
    "cry": -1.6,
    "crying": -1.6,
    "ruined": -2.2,
    "never": -0.4,
}

_NEGATORS: frozenset[str] = frozenset(
    {
        "not",
        "no",
        "never",
        "dont",
        "don't",
        "isnt",
        "isn't",
        "wasnt",
        "wasn't",
        "cant",
        "can't",
        "cannot",
        "wont",
        "won't",
        "didnt",
        "didn't",
        "doesnt",
        "doesn't",
        "aint",
        "ain't",
    }
)
_INTENSIFIERS: frozenset[str] = frozenset(
    {"very", "so", "soo", "really", "extremely", "too", "super", "totally", "absolutely"}
)
_IRONY_PHRASES: tuple[str, ...] = (
    "oh great",
    "just what i needed",
    "yeah right",
    "thanks a lot",
    "love it when",
    "so much fun",
)
_POSITIVE_EMOJI: frozenset[str] = frozenset("😀😃😄😁😊😍🥰😘👍💕🎉🙌👏😂🤩😎💯✨🥳❤")
_NEGATIVE_EMOJI: frozenset[str] = frozenset("😡😠😢😭😞😩😤👎💔🤬😒😔😫🙄")

_EMOJI_CHARS = "".join(_POSITIVE_EMOJI | _NEGATIVE_EMOJI)
_TOKEN_RE = re.compile(rf"<3|[:;=][-']?[)(DPp/|\]\[]|[{re.escape(_EMOJI_CHARS)}]|[A-Za-z0-9']+")
_CLAUSE_BREAK_RE = re.compile(r"[.!?,;:]")

BASELINE_MODEL_NAME = "lexicon-baseline"
BASELINE_MODEL_VERSION = "0.1"


@dataclass(frozen=True)
class HighlightSpan:
    start: int
    end: int
    text: str
    weight: float


@dataclass(frozen=True)
class SentimentPrediction:
    label: SentimentLabel
    prob_positive: float
    highlights: list[HighlightSpan]
    normalized_text: str
    latency_ms: int


def _lookup(word: str) -> float:
    return _LEXICON.get(word) or _LEXICON.get(squeeze(word, 2)) or _LEXICON.get(squeeze(word, 1)) or 0.0


def predict_sentiment(raw_text: str) -> SentimentPrediction:
    """Tek bir metin için duygu tahmini üretir."""
    started = time.perf_counter()
    lower = decode_entities(raw_text).lower()
    highlights: list[HighlightSpan] = []
    score = 0.0
    negate_left = 0
    boost = 1.0
    prev_end = 0

    for match in _TOKEN_RE.finditer(raw_text):
        token = match.group(0)
        start, end = match.span()
        word = token.lower()

        if _CLAUSE_BREAK_RE.search(raw_text[prev_end:start]):
            negate_left = 0
            boost = 1.0
        prev_end = end

        weight = 0.0
        if len(token) == 1 and token in (_POSITIVE_EMOJI | _NEGATIVE_EMOJI):
            weight = 1.5 if token in _POSITIVE_EMOJI else -2.0
        elif token.startswith(("<3", ":", ";", "=")):
            weight = 2.0 if token in POSITIVE_EMOTICONS else -2.0
        elif word in _NEGATORS:
            negate_left = 3
            continue
        elif word in _INTENSIFIERS or squeeze(word, 1) in _INTENSIFIERS:
            boost = 1.5
            continue
        else:
            weight = _lookup(word)

        if weight != 0.0:
            if negate_left > 0:
                weight = -weight * 0.8
            weight *= boost
            score += weight
            highlights.append(HighlightSpan(start=start, end=end, text=token, weight=round(weight, 2)))
            boost = 1.0
            negate_left = 0
        elif negate_left > 0:
            negate_left -= 1

    for phrase in _IRONY_PHRASES:
        if phrase in lower:
            score -= 2.2

    exclamations = min(raw_text.count("!"), 3)
    score *= 1.0 + 0.1 * exclamations

    raw_prob = 1.0 / (1.0 + math.exp(-0.7 * score))
    prob_positive = round(min(0.97, max(0.03, raw_prob)), 4)
    label = SentimentLabel.POSITIVE if prob_positive >= POSITIVE_THRESHOLD else SentimentLabel.NEGATIVE
    elapsed_ms = max(1, round((time.perf_counter() - started) * 1000))

    return SentimentPrediction(
        label=label,
        prob_positive=prob_positive,
        highlights=highlights,
        normalized_text=normalize(raw_text),
        latency_ms=elapsed_ms,
    )
