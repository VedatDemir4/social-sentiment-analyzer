"""Veritabanı destekli analiz geçmişi, etiket ve geri bildirim endpoint'leri."""

import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.api.deps import SessionDep
from app.api.routes.analyze import MAX_TEXT_LENGTH, HighlightOut
from app.api.routes.utils import ModelInfo
from app.models import (
    Analysis,
    AnalysisSource,
    AnalysisType,
    Comment,
    Feedback,
    MLModel,
    Prediction,
    SentimentLabel,
    Tag,
)
from app.models.limits import (
    ANALYSIS_TITLE_MAX,
    PLATFORM_MAX,
    POSTED_AT_RAW_MAX,
    SOURCE_FILENAME_MAX,
    TAG_MAX,
)
from app.services.sentiment import BASELINE_MODEL_NAME, BASELINE_MODEL_VERSION
from app.services.trained_model import predictor_for

router = APIRouter(prefix="/analyses", tags=["analyses"])


def _normalize_tags(raw_tags: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in raw_tags:
        tag = raw.strip().lower()
        if not tag:
            raise ValueError("Etiket boş olamaz.")
        if len(tag) > TAG_MAX:
            raise ValueError(f"Etiket en fazla {TAG_MAX} karakter olabilir.")
        if tag not in seen:
            seen.add(tag)
            cleaned.append(tag)
    return cleaned


class CommentIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=MAX_TEXT_LENGTH)
    platform: str | None = Field(default=None, max_length=PLATFORM_MAX)
    posted_at: datetime | None = None
    posted_at_raw: str | None = Field(default=None, max_length=POSTED_AT_RAW_MAX)
    prob_positive: float | None = Field(default=None, ge=0.0, le=1.0)
    highlights: list[HighlightOut] | None = None
    latency_ms: int | None = Field(default=None, ge=0)

    @field_validator("text")
    @classmethod
    def _validate_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Yorum metni boş olamaz.")
        return value


class AnalysisCreate(BaseModel):
    type: AnalysisType
    source: AnalysisSource
    title: str = Field(..., min_length=1, max_length=ANALYSIS_TITLE_MAX)
    source_filename: str | None = Field(default=None, max_length=SOURCE_FILENAME_MAX)
    column_mapping: dict[str, Any] | None = None
    comments: list[CommentIn] = Field(..., min_length=1)
    tags: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Analiz başlığı boş olamaz.")
        return value.strip()

    @field_validator("tags")
    @classmethod
    def _validate_tags(cls, values: list[str]) -> list[str]:
        return _normalize_tags(values)

    @model_validator(mode="after")
    def _validate_consistency(self) -> "AnalysisCreate":
        if self.type is AnalysisType.SINGLE:
            if self.source is not AnalysisSource.TEXT:
                raise ValueError("Tekli analiz yalnızca 'text' kaynağından gelebilir.")
            if len(self.comments) != 1:
                raise ValueError("Tekli analiz tam olarak 1 yorum içermelidir.")
        elif self.source is AnalysisSource.TEXT:
            raise ValueError("Toplu analiz 'paste' veya 'file' kaynağından gelmelidir.")

        if self.source is AnalysisSource.FILE and not self.source_filename:
            raise ValueError("Dosya analizlerinde source_filename zorunludur.")
        if self.source is not AnalysisSource.FILE and self.source_filename is not None:
            raise ValueError("source_filename yalnızca dosya analizlerinde belirtilebilir.")
        return self


class AnalysisUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=ANALYSIS_TITLE_MAX)
    tags: list[str] | None = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Analiz başlığı boş olamaz.")
        return value.strip() if value is not None else None

    @field_validator("tags")
    @classmethod
    def _validate_tags(cls, values: list[str] | None) -> list[str] | None:
        return _normalize_tags(values) if values is not None else None


class FeedbackIn(BaseModel):
    corrected_label: SentimentLabel
    note: str | None = Field(default=None, max_length=2000)


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    prediction_id: int
    corrected_label: SentimentLabel
    note: str | None
    created_at: datetime
    updated_at: datetime


class PredictionOut(BaseModel):
    id: int
    model: ModelInfo
    prob_positive: float
    label: SentimentLabel
    highlights: list[dict[str, Any]] | None
    latency_ms: int | None
    created_at: datetime
    feedback: FeedbackOut | None


class CommentOut(BaseModel):
    id: int
    position: int
    text: str
    platform: str | None
    posted_at: datetime | None
    posted_at_raw: str | None
    predictions: list[PredictionOut]


class AnalysisSummary(BaseModel):
    id: uuid.UUID
    type: AnalysisType
    source: AnalysisSource
    title: str
    source_filename: str | None
    comment_count: int
    tags: list[str]
    created_at: datetime
    updated_at: datetime


class AnalysisListResponse(BaseModel):
    items: list[AnalysisSummary]
    total: int


class AnalysisDetail(BaseModel):
    id: uuid.UUID
    type: AnalysisType
    source: AnalysisSource
    title: str
    source_filename: str | None
    column_mapping: dict[str, Any] | None
    tags: list[str]
    comments: list[CommentOut]
    created_at: datetime
    updated_at: datetime


def _get_or_create_prediction_model(db: SessionDep) -> MLModel:
    """Aktif modeli döndürür; yoksa temel sözlük modelini oluşturup kullanır."""
    active = db.scalars(select(MLModel).where(MLModel.is_active)).one_or_none()
    if active is not None:
        return active
    baseline = db.scalars(
        select(MLModel).where(
            MLModel.name == BASELINE_MODEL_NAME,
            MLModel.version == BASELINE_MODEL_VERSION,
        )
    ).one_or_none()
    if baseline is not None:
        return baseline
    baseline = MLModel(
        name=BASELINE_MODEL_NAME,
        version=BASELINE_MODEL_VERSION,
        algorithm="lexicon",
        is_active=False,
    )
    db.add(baseline)
    db.flush()
    return baseline


def _resolve_tags(db: SessionDep, tag_names: list[str]) -> list[Tag]:
    if not tag_names:
        return []
    existing = {tag.name: tag for tag in db.scalars(select(Tag).where(Tag.name.in_(tag_names))).all()}
    tags: list[Tag] = []
    for name in tag_names:
        tag = existing.get(name)
        if tag is None:
            tag = Tag(name=name)
            db.add(tag)
            existing[name] = tag
        tags.append(tag)
    return tags


def _load_analysis_detail(db: SessionDep, analysis_id: uuid.UUID) -> Analysis | None:
    stmt = (
        select(Analysis)
        .where(Analysis.id == analysis_id)
        .options(
            selectinload(Analysis.tags),
            selectinload(Analysis.comments).selectinload(Comment.predictions).selectinload(Prediction.model),
            selectinload(Analysis.comments)
            .selectinload(Comment.predictions)
            .selectinload(Prediction.feedback),
        )
    )
    return db.scalars(stmt).one_or_none()


def _serialize_detail(analysis: Analysis) -> AnalysisDetail:
    return AnalysisDetail(
        id=analysis.id,
        type=analysis.type,
        source=analysis.source,
        title=analysis.title,
        source_filename=analysis.source_filename,
        column_mapping=analysis.column_mapping,
        tags=[t.name for t in analysis.tags],
        comments=[
            CommentOut(
                id=c.id,
                position=c.position,
                text=c.text,
                platform=c.platform,
                posted_at=c.posted_at,
                posted_at_raw=c.posted_at_raw,
                predictions=[
                    PredictionOut(
                        id=p.id,
                        model=ModelInfo(name=p.model.name, version=p.model.version),
                        prob_positive=p.prob_positive,
                        label=p.label,
                        highlights=p.highlights,
                        latency_ms=p.latency_ms,
                        created_at=p.created_at,
                        feedback=FeedbackOut.model_validate(p.feedback) if p.feedback else None,
                    )
                    for p in c.predictions
                ],
            )
            for c in analysis.comments
        ],
        created_at=analysis.created_at,
        updated_at=analysis.updated_at,
    )


@router.get("/", response_model=AnalysisListResponse)
def list_analyses(
    db: SessionDep,
    type: AnalysisType | None = None,
    tag: str | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> AnalysisListResponse:
    """Kayıtlı analizleri en yeniden eskiye doğru listeler."""
    base_stmt = select(Analysis)
    if type is not None:
        base_stmt = base_stmt.where(Analysis.type == type)
    if tag is not None:
        normalized_tag = tag.strip().lower()
        base_stmt = base_stmt.join(Analysis.tags).where(Tag.name == normalized_tag)

    total = db.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0
    rows = db.scalars(
        base_stmt.options(selectinload(Analysis.tags))
        .order_by(Analysis.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    analysis_ids = [row.id for row in rows]
    counts: dict[uuid.UUID, int] = {}
    if analysis_ids:
        count_rows = db.execute(
            select(Comment.analysis_id, func.count(Comment.id))
            .where(Comment.analysis_id.in_(analysis_ids))
            .group_by(Comment.analysis_id)
        ).all()
        counts = {analysis_id: int(cnt) for analysis_id, cnt in count_rows}

    items = [
        AnalysisSummary(
            id=row.id,
            type=row.type,
            source=row.source,
            title=row.title,
            source_filename=row.source_filename,
            comment_count=counts.get(row.id, 0),
            tags=[t.name for t in row.tags],
            created_at=row.created_at,
            updated_at=row.updated_at,
        )
        for row in rows
    ]
    return AnalysisListResponse(items=items, total=total)


@router.post("/", response_model=AnalysisDetail, status_code=status.HTTP_201_CREATED)
def create_analysis(payload: AnalysisCreate, db: SessionDep) -> AnalysisDetail:
    """Yeni bir tekli veya toplu analizi yorumları ve tahminleriyle birlikte kaydeder."""
    model = _get_or_create_prediction_model(db)
    analysis = Analysis(
        type=payload.type,
        source=payload.source,
        title=payload.title,
        source_filename=payload.source_filename,
        column_mapping=payload.column_mapping,
        tags=_resolve_tags(db, payload.tags),
    )

    for idx, item in enumerate(payload.comments):
        comment = Comment(
            position=idx,
            text=item.text,
            platform=item.platform,
            posted_at=item.posted_at,
            posted_at_raw=item.posted_at_raw,
        )
        highlights: list[dict[str, Any]] | None
        latency_ms: int | None
        if item.prob_positive is None:
            pred = predictor_for(model)(item.text)
            prob_positive = pred.prob_positive
            highlights = [
                {"start": h.start, "end": h.end, "text": h.text, "weight": h.weight} for h in pred.highlights
            ]
            latency_ms = pred.latency_ms
        else:
            prob_positive = item.prob_positive
            highlights = [h.model_dump() for h in item.highlights] if item.highlights is not None else None
            latency_ms = item.latency_ms

        comment.predictions.append(
            Prediction(
                model=model,
                prob_positive=prob_positive,
                highlights=highlights,
                latency_ms=latency_ms,
            )
        )
        analysis.comments.append(comment)

    db.add(analysis)
    db.commit()

    loaded = _load_analysis_detail(db, analysis.id)
    assert loaded is not None
    return _serialize_detail(loaded)


@router.get("/{analysis_id}", response_model=AnalysisDetail)
def get_analysis(analysis_id: uuid.UUID, db: SessionDep) -> AnalysisDetail:
    """Tek bir analizin tüm yorumlarını, tahminlerini ve etiketlerini döndürür."""
    analysis = _load_analysis_detail(db, analysis_id)
    if analysis is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Analiz bulunamadı.")
    return _serialize_detail(analysis)


@router.patch("/{analysis_id}", response_model=AnalysisDetail)
def update_analysis(analysis_id: uuid.UUID, payload: AnalysisUpdate, db: SessionDep) -> AnalysisDetail:
    """Analizin başlığını ve/veya etiketlerini günceller."""
    analysis = _load_analysis_detail(db, analysis_id)
    if analysis is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Analiz bulunamadı.")

    if payload.title is not None:
        analysis.title = payload.title
    if payload.tags is not None:
        analysis.tags = _resolve_tags(db, payload.tags)

    db.commit()
    loaded = _load_analysis_detail(db, analysis_id)
    assert loaded is not None
    return _serialize_detail(loaded)


@router.delete("/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_analysis(analysis_id: uuid.UUID, db: SessionDep) -> Response:
    """Analizi ve bağlı yorum/tahmin/geri bildirim kayıtlarını siler."""
    analysis = db.get(Analysis, analysis_id)
    if analysis is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Analiz bulunamadı.")
    db.delete(analysis)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{analysis_id}/predictions/{prediction_id}/feedback", response_model=FeedbackOut)
def upsert_feedback(
    analysis_id: uuid.UUID,
    prediction_id: int,
    payload: FeedbackIn,
    db: SessionDep,
) -> FeedbackOut:
    """Bir tahmin için kullanıcı geri bildirimini oluşturur veya günceller."""
    prediction = db.scalars(
        select(Prediction)
        .join(Prediction.comment)
        .where(Prediction.id == prediction_id, Comment.analysis_id == analysis_id)
        .options(selectinload(Prediction.feedback))
    ).one_or_none()
    if prediction is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Tahmin bulunamadı.")

    if prediction.feedback is None:
        prediction.feedback = Feedback(corrected_label=payload.corrected_label, note=payload.note)
    else:
        prediction.feedback.corrected_label = payload.corrected_label
        prediction.feedback.note = payload.note

    db.commit()
    db.refresh(prediction.feedback)
    return FeedbackOut.model_validate(prediction.feedback)
