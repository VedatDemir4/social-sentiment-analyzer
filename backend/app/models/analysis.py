import uuid
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, Index, String, and_, column, event, func, inspect, or_
from sqlalchemy.orm import Mapped, Session, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.enums import AnalysisSource, AnalysisType
from app.models.limits import ANALYSIS_TITLE_MAX, SOURCE_FILENAME_MAX
from app.models.tag import analysis_tags
from app.models.types import str_enum

if TYPE_CHECKING:
    from app.models.comment import Comment
    from app.models.tag import Tag

_type = column("type", String)
_source = column("source", String)
_filename = column("source_filename", String)


class Analysis(TimestampMixin, Base):
    """Kullanıcının yaptığı bir tekli ya da toplu analiz."""

    __tablename__ = "analyses"
    __table_args__ = (
        # Tekli analiz her zaman elle yazılan metinden gelir; toplu analiz asla.
        CheckConstraint(
            or_(
                and_(_type == AnalysisType.SINGLE.value, _source == AnalysisSource.TEXT.value),
                and_(_type == AnalysisType.BATCH.value, _source != AnalysisSource.TEXT.value),
            ),
            name="type_matches_source",
        ),
        # Dosya adı yalnızca dosyadan gelen analizlerde bulunur.
        CheckConstraint(
            (_source == AnalysisSource.FILE.value) == _filename.is_not(None),
            name="filename_only_for_file",
        ),
        # Başlık boş ya da yalnızca boşluk olamaz.
        CheckConstraint(column("title", String).regexp_match(r"\S"), name="title_not_blank"),
        # Geçmiş ekranı: türe göre filtreleyip en yeniden eskiye sıralar.
        Index("ix_analyses_type_created_at", "type", column("created_at").desc()),
    )

    # Adres çubuğunda görünür (/toplu/<id>); tahmin edilemez olması için UUID.
    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(), sort_order=-100
    )
    type: Mapped[AnalysisType] = mapped_column(str_enum(AnalysisType, "analysis_type"))
    source: Mapped[AnalysisSource] = mapped_column(str_enum(AnalysisSource, "analysis_source"))
    title: Mapped[str] = mapped_column(String(ANALYSIS_TITLE_MAX))
    source_filename: Mapped[str | None] = mapped_column(String(SOURCE_FILENAME_MAX))
    # Toplu analizde hangi CSV sütununun ne olduğu: {"text": "...", "date": "...", "platform": "..."}
    column_mapping: Mapped[dict[str, Any] | None]

    comments: Mapped[list["Comment"]] = relationship(
        back_populates="analysis",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Comment.position",
    )
    tags: Mapped[list["Tag"]] = relationship(
        secondary=analysis_tags, back_populates="analyses", order_by="Tag.name"
    )


@event.listens_for(Session, "before_flush")
def _touch_analysis_on_tag_change(session: Session, _context: object, _instances: object) -> None:
    """Etiketler ara tabloda durduğu için ORM, etiket değişince analizin kendisini
    "değişti" saymaz. updated_at alanını burada elle güncelleriz."""
    for obj in session.dirty:
        if isinstance(obj, Analysis) and inspect(obj).attrs.tags.history.has_changes():
            obj.updated_at = func.now()
