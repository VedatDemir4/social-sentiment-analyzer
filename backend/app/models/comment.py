import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, String, Text, UniqueConstraint, column, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, IntPKMixin

if TYPE_CHECKING:
    from app.models.analysis import Analysis
    from app.models.prediction import Prediction


class Comment(IntPKMixin, CreatedAtMixin, Base):
    """Bir analizdeki tek bir yorum."""

    __tablename__ = "comments"
    __table_args__ = (
        # Her yorumun analiz içinde benzersiz bir sırası var ("Dosya sırası" sıralaması).
        # Bu kısıtın indeksi analysis_id ile yapılan aramaları da karşılar.
        UniqueConstraint("analysis_id", "position"),
        CheckConstraint(column("position") >= 0, name="position_non_negative"),
        CheckConstraint(func.char_length(column("text")) > 0, name="text_not_empty"),
    )

    analysis_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("analyses.id", ondelete="CASCADE"))
    position: Mapped[int]
    text: Mapped[str] = mapped_column(Text)
    platform: Mapped[str | None] = mapped_column(String(50))
    # Yorumun paylaşıldığı an. Dosyadaki tarih okunamazsa boş kalır, ham değer posted_at_raw'da durur.
    posted_at: Mapped[datetime | None]
    posted_at_raw: Mapped[str | None] = mapped_column(String(100))

    analysis: Mapped["Analysis"] = relationship(back_populates="comments")
    predictions: Mapped[list["Prediction"]] = relationship(
        back_populates="comment", cascade="all, delete-orphan", passive_deletes=True
    )
