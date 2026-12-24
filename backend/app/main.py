from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute

from app.api.main import api_router
from app.core.config import settings
from app.services.trained_model import ModelUnavailableError


def custom_generate_unique_id(route: APIRoute) -> str:
    # OpenAPI'deki işlem adları "etiket-fonksiyon" olur (ör. "utils-health_check");
    # ileride arayüz için otomatik istemci üretilirken okunaklı adlar sağlar.
    return f"{route.tags[0]}-{route.name}"


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    generate_unique_id_function=custom_generate_unique_id,
)


@app.exception_handler(ModelUnavailableError)
def model_unavailable(_: Request, exc: ModelUnavailableError) -> JSONResponse:
    # Sessizce sözlük tahmincisine dönmek yerine sorunu arayüzde gösterir.
    return JSONResponse({"detail": str(exc)}, status.HTTP_503_SERVICE_UNAVAILABLE)


if settings.all_cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.all_cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.include_router(api_router, prefix=settings.API_V1_STR)
