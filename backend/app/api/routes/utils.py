from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.api.deps import SessionDep
from app.models import MLModel

router = APIRouter(prefix="/utils", tags=["utils"])


class ModelInfo(BaseModel):
    name: str
    version: str


class HealthCheck(BaseModel):
    status: str = "ok"
    # Tahminleri yapan aktif model; henüz eğitilmiş bir model yoksa boş.
    model: ModelInfo | None


@router.get("/health-check/")
def health_check(db: SessionDep) -> HealthCheck:
    """API'nin ve veritabanının çalıştığını, hangi modelin aktif olduğunu bildirir."""
    try:
        active = db.scalars(select(MLModel).where(MLModel.is_active)).one_or_none()
    except SQLAlchemyError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Veritabanına ulaşılamıyor.")
    model = ModelInfo(name=active.name, version=active.version) if active else None
    return HealthCheck(model=model)
