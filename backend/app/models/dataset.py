from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, String, Text, column
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, CreatedAtMixin, IntPKMixin

if TYPE_CHECKING:
    from app.models.ml_model import MLModel


class Dataset(IntPKMixin, CreatedAtMixin, Base):
    """Model eğitiminde kullanılan veri seti (ör. Kaggle Twitter sentiment)."""

    __tablename__ = "datasets"
    __table_args__ = (
        CheckConstraint(column("row_count") >= 0, name="row_count_non_negative"),
    )

    name: Mapped[str] = mapped_column(String(200), unique=True)
    source_url: Mapped[str | None] = mapped_column(String(500))
    description: Mapped[str | None] = mapped_column(Text)
    row_count: Mapped[int | None]

    models: Mapped[list["MLModel"]] = relationship(back_populates="dataset", passive_deletes="all")
