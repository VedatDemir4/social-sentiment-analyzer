from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, Column, ForeignKey, Index, String, Table, column, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, IntPKMixin
from app.models.limits import TAG_MAX

if TYPE_CHECKING:
    from app.models.analysis import Analysis

# Analiz <-> etiket çoka-çok ara tablosu.
analysis_tags = Table(
    "analysis_tags",
    Base.metadata,
    Column("analysis_id", ForeignKey("analyses.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
    # Birincil anahtar (analysis_id, tag_id) analize göre aramayı karşılar;
    # "bu etiketli analizler" filtresi için tag_id'ye ayrı indeks gerekir.
    Index("ix_analysis_tags_tag_id", "tag_id"),
)

_name = column("name", String)


class Tag(IntPKMixin, CreatedAtMixin, Base):
    __tablename__ = "tags"
    __table_args__ = (
        # Arayüz etiketleri küçük harfe çevirir; veritabanı da bunu garanti eder,
        # böylece "Kampanya" ile "kampanya" iki ayrı etiket olamaz.
        CheckConstraint(_name == func.lower(_name), name="name_lowercase"),
        CheckConstraint(func.char_length(_name).between(1, TAG_MAX), name="name_length"),
        CheckConstraint(_name.regexp_match(r"\S"), name="name_not_blank"),
    )

    name: Mapped[str] = mapped_column(String(TAG_MAX), unique=True)

    analyses: Mapped[list["Analysis"]] = relationship(secondary=analysis_tags, back_populates="tags")
