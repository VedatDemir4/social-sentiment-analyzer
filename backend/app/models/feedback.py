from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, IntPKMixin, TimestampMixin
from app.db.types import str_enum
from app.models.enums import SentimentLabel

if TYPE_CHECKING:
    from app.models.prediction import Prediction


class Feedback(IntPKMixin, TimestampMixin, Base):
    """Kullanıcının "Sonuç yanlış mı?" düzeltmesi.

    Her tahmin için en fazla bir geri bildirim tutulur; kullanıcı fikrini
    değiştirirse aynı kayıt güncellenir. Bu kayıtlar ileride modeli yeniden
    eğitmek için etiketli veri olarak kullanılabilir.
    """

    __tablename__ = "feedback"

    prediction_id: Mapped[int] = mapped_column(
        ForeignKey("predictions.id", ondelete="CASCADE"), unique=True
    )
    corrected_label: Mapped[SentimentLabel] = mapped_column(str_enum(SentimentLabel, "corrected_label"))
    note: Mapped[str | None] = mapped_column(Text)

    prediction: Mapped["Prediction"] = relationship(back_populates="feedback")
