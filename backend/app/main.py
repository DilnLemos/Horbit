"""Punto de entrada de la API de Horbit."""

import logging

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import get_settings
from app.core.db import DbSession
from app.core.errors import register_error_handlers
from app.core.middleware import SecurityMiddleware
from app.modules.auth.router import router as auth_router
from app.modules.companies.router import router as companies_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.planning.router import router as planning_router
from app.modules.reports.router import router as reports_router
from app.modules.tasks.router import router as tasks_router
from app.modules.time_entries.router import router as time_entries_router
from app.modules.users.router import router as users_router

API_PREFIX = "/api/v1"


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )

    docs = not settings.is_production
    app = FastAPI(
        title="Horbit API",
        version="1.0.0",
        description="Seguimiento de tiempo, actividades e ingresos por hora. Every hour has value.",
        docs_url="/api/docs" if docs else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if docs else None,
    )
    register_error_handlers(app)

    origins = settings.allowed_origin_list
    app.add_middleware(SecurityMiddleware, allowed_origins=origins, hsts=settings.is_production)
    # CORS solo hace falta si el frontend se sirve desde otro origen (ADR-005).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )

    api = APIRouter(prefix=API_PREFIX)
    for router in (
        auth_router,
        users_router,
        companies_router,
        tasks_router,
        time_entries_router,
        planning_router,
        dashboard_router,
        reports_router,
    ):
        api.include_router(router)
    app.include_router(api)

    @app.get("/api/health", tags=["health"])
    def health(db: DbSession) -> dict[str, str]:
        db.execute(text("SELECT 1"))
        return {"status": "ok"}

    return app


app = create_app()
