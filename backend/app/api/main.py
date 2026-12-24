from fastapi import APIRouter

from app.api.routes import analyses, analyze, utils

api_router = APIRouter()
api_router.include_router(utils.router)
api_router.include_router(analyze.router)
api_router.include_router(analyses.router)
