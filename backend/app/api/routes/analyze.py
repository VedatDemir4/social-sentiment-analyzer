"""Tekli ve toplu duygu analizi endpoint'leri."""

from fastapi import APIRouter
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.api.deps import SessionDep
from app.api.routes.utils import ModelInfo
from app.models import MLModel, SentimentLabel
from app.services.sentiment import BASELINE_MODEL_NAME, BASELINE_MODEL_VERSION, SentimentPrediction
from app.services.trained_model import Predictor, predictor_for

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


def _resolve_model(db: SessionDep) -> tuple[ModelInfo, Predictor]:
    """Veritabanında aktif bir model varsa onu, yoksa temel modeli tahmin fonksiyonuyla döndürür."""
    try:
        active = db.scalars(select(MLModel).where(MLModel.is_active)).one_or_none()
    except SQLAlchemyError:
        active = None
    if active is not None:
        return ModelInfo(name=active.name, version=active.version), predictor_for(active)
    return ModelInfo(name=BASELINE_MODEL_NAME, version=BASELINE_MODEL_VERSION), predictor_for(None)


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
    model_info, predict = _resolve_model(db)
    return _to_response(predict(payload.text), model_info)


@router.post("/batch", response_model=BatchAnalyzeResponse)
def analyze_batch(payload: BatchAnalyzeRequest, db: SessionDep) -> BatchAnalyzeResponse:
    """En fazla 50 yorumu aynı sırada analiz eder."""
    model_info, predict = _resolve_model(db)
    results = [_to_response(predict(text), model_info) for text in payload.texts]
    return BatchAnalyzeResponse(results=results)
