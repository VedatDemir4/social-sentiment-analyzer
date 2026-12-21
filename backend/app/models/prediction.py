from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, Computed, Double, ForeignKey, UniqueConstraint, case, column, literal
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, IntPKMixin
from app.models.enums import SentimentLabel
from app.models.types import str_enum

if TYPE_CHECKING:
    from app.models.comment import Comment
    from app.models.feedback import Feedback
    from app.models.ml_model import MLModel

POSITIVE_THRESHOLD = 0.5

_prob = column("prob_positive", Double)


class Prediction(IntPKMixin, CreatedAtMixin, Base):
    """Bir modelin bir yorum için yaptığı tahmin.

    Aynı yorum farklı model sürümleriyle yeniden tahmin edilebilir; bu yüzden
    tahmin, analize değil yoruma ve modele bağlıdır.
    """

    __tablename__ = "predictions"
    __table_args__ = (
        UniqueConstraint("comment_id", "model_id"),
        CheckConstraint(_prob.between(0, 1), name="prob_positive_range"),
        CheckConstraint(column("latency_ms") >= 0, name="latency_non_negative"),
    )

    comment_id: Mapped[int] = mapped_column(ForeignKey("comments.id", ondelete="CASCADE"))
    model_id: Mapped[int] = mapped_column(ForeignKey("ml_models.id", ondelete="RESTRICT"), index=True)
    prob_positive: Mapped[float]
    # Etiket olasılıktan PostgreSQL tarafından hesaplanır (GENERATED ... STORED);
    # elle yazılamaz, bu yüzden olasılıkla çelişemez. "Kararsız" ise hiç saklanmaz,
    # arayüzde olasılıktan türetilir.
    label: Mapped[SentimentLabel] = mapped_column(
        str_enum(SentimentLabel, "sentiment_label", constraint=False),
        Computed(
            case(
                (_prob >= POSITIVE_THRESHOLD, literal(SentimentLabel.POSITIVE.value)),
                else_=literal(SentimentLabel.NEGATIVE.value),
            ),
            persisted=True,
        ),
    )
    # Kararı etkileyen ifadeler: [{"start": 0, "end": 4, "text": "love", "weight": 2.5}, ...]
    highlights: Mapped[list[dict[str, Any]] | None]
    latency_ms: Mapped[int | None]

    comment: Mapped["Comment"] = relationship(back_populates="predictions")
    model: Mapped["MLModel"] = relationship(back_populates="predictions")
    feedback: Mapped["Feedback | None"] = relationship(
        back_populates="prediction", cascade="all, delete-orphan", passive_deletes=True
    )
