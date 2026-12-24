"""Tekli ve toplu duygu analizi endpoint'leri."""

from fastapi import APIRouter
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.api.deps import SessionDep
from app.api.routes.utils import ModelInfo
from app.models import MLModel, SentimentLabel
from app.services.sentiment import (
    BASELINE_MODEL_NAME,
    BASELINE_MODEL_VERSION,
    SentimentPrediction,
    predict_sentiment,
)

MAX_TEXT_LENGTH = 10_000
MAX_BATCH_SIZE = 50

router = APIRouter(prefix="/analyze", tags=["analyze"])


def _require_non_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("Metin boş ya da yalnızca boşluklardan oluşamaz.")
    return value


class HighlightOut(BaseModel):
    start: int
    end: int
    text: str
    weight: float


class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=MAX_TEXT_LENGTH)

    @field_validator("text")
    @classmethod
    def _validate_text(cls, value: str) -> str:
        return _require_non_blank(value)


class AnalyzeResponse(BaseModel):
    label: SentimentLabel
    prob_positive: float = Field(..., ge=0.0, le=1.0)
    highlights: list[HighlightOut]
    normalized_text: str
    model: ModelInfo
    latency_ms: int


class BatchAnalyzeRequest(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=MAX_BATCH_SIZE)

    @field_validator("texts")
    @classmethod
    def _validate_texts(cls, values: list[str]) -> list[str]:
        for item in values:
            if len(item) > MAX_TEXT_LENGTH:
                raise ValueError(f"Her yorum en fazla {MAX_TEXT_LENGTH} karakter olabilir.")
            _require_non_blank(item)
        return values


class BatchAnalyzeResponse(BaseModel):
    results: list[AnalyzeResponse]


def _resolve_model_info(db: SessionDep) -> ModelInfo:
    """Veritabanında aktif bir model varsa onu, yoksa temel modeli döndürür."""
    try:
        active = db.scalars(select(MLModel).where(MLModel.is_active)).one_or_none()
    except SQLAlchemyError:
        active = None
    if active is not None:
        return ModelInfo(name=active.name, version=active.version)
    return ModelInfo(name=BASELINE_MODEL_NAME, version=BASELINE_MODEL_VERSION)


def _to_response(pred: SentimentPrediction, model: ModelInfo) -> AnalyzeResponse:
    return AnalyzeResponse(
        label=pred.label,
        prob_positive=pred.prob_positive,
        highlights=[
            HighlightOut(start=h.start, end=h.end, text=h.text, weight=h.weight) for h in pred.highlights
        ],
        normalized_text=pred.normalized_text,
        model=model,
        latency_ms=pred.latency_ms,
    )


@router.post("", response_model=AnalyzeResponse)
def analyze_single(payload: AnalyzeRequest, db: SessionDep) -> AnalyzeResponse:
    """Tek bir yorumun duygu analizini yapar."""
    model_info = _resolve_model_info(db)
    prediction = predict_sentiment(payload.text)
    return _to_response(prediction, model_info)


@router.post("/batch", response_model=BatchAnalyzeResponse)
def analyze_batch(payload: BatchAnalyzeRequest, db: SessionDep) -> BatchAnalyzeResponse:
    """En fazla 50 yorumu aynı sırada analiz eder."""
    model_info = _resolve_model_info(db)
    results = [_to_response(predict_sentiment(text), model_info) for text in payload.texts]
    return BatchAnalyzeResponse(results=results)
