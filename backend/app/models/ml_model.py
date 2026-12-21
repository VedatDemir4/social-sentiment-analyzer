from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, UniqueConstraint, column, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedAtMixin, IntPKMixin
from app.models.limits import ARTIFACT_PATH_MAX, MODEL_ALGORITHM_MAX, MODEL_NAME_MAX, MODEL_VERSION_MAX

if TYPE_CHECKING:
    from app.models.dataset import Dataset
    from app.models.prediction import Prediction


class MLModel(IntPKMixin, CreatedAtMixin, Base):
    """Eğitilmiş bir duygu analizi modelinin bir sürümü.

    Python'daki `models` paketiyle karışmaması için tablo adı `ml_models`.
    """

    __tablename__ = "ml_models"
    __table_args__ = (
        UniqueConstraint("name", "version"),
        CheckConstraint(column("accuracy").between(0, 1), name="accuracy_range"),
        CheckConstraint(column("f1_score").between(0, 1), name="f1_score_range"),
        # Aynı anda en fazla bir model "aktif" olabilir: API tahminleri bu modelle yapar.
        Index("uq_ml_models_one_active", "is_active", unique=True, postgresql_where=column("is_active")),
    )

    # Demo modeli gibi bir veri setiyle eğitilmemiş modeller için boş kalabilir.
    # Kullanılan bir veri seti silinemez (RESTRICT).
    dataset_id: Mapped[int | None] = mapped_column(ForeignKey("datasets.id", ondelete="RESTRICT"), index=True)
    name: Mapped[str] = mapped_column(String(MODEL_NAME_MAX))
    version: Mapped[str] = mapped_column(String(MODEL_VERSION_MAX))
    algorithm: Mapped[str | None] = mapped_column(String(MODEL_ALGORITHM_MAX))  # ör. "tfidf+logreg"
    accuracy: Mapped[float | None]
    f1_score: Mapped[float | None]
    # Karmaşıklık matrisi, hiperparametreler vb. serbest biçimli eğitim bilgileri.
    metrics: Mapped[dict[str, Any] | None]
    # Model dosyasının (.pkl) diskteki yolu.
    artifact_path: Mapped[str | None] = mapped_column(String(ARTIFACT_PATH_MAX))
    is_active: Mapped[bool] = mapped_column(default=False, server_default=false())
    trained_at: Mapped[datetime | None]

    dataset: Mapped["Dataset | None"] = relationship(back_populates="models")
    # Tahmin üretmiş bir model silinemez (RESTRICT); ORM de alt kayıtlara dokunmaz.
    predictions: Mapped[list["Prediction"]] = relationship(back_populates="model", passive_deletes="all")
