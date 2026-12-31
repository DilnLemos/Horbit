"""Punto de entrada de la API de Horbit."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import sentry_sdk
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import Settings, get_settings
from app.core.db import DbSession
from app.core.errors import register_error_handlers
from app.core.mailer import configuration_problems
from app.core.middleware import LIVENESS_PATH, ProxySecretMiddleware, SecurityMiddleware
from app.modules.admin.router import router as admin_router
from app.modules.auth.router import router as auth_router
from app.modules.companies.router import router as companies_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.feedback.router import router as feedback_router
from app.modules.planning.router import router as planning_router
from app.modules.reminders.scheduler import ReminderScheduler
from app.modules.reports.router import public_router as shared_reports_router
from app.modules.reports.router import router as reports_router
from app.modules.tasks.router import router as tasks_router
from app.modules.time_entries.router import router as time_entries_router
from app.modules.users.router import router as users_router

API_PREFIX = "/api/v1"
# Cabeceras de la petición que sí se envían a Sentry; las demás llegan como "[Filtered]".
SENTRY_ALLOWED_HEADERS = ["content-type", "user-agent", "accept"]


def init_sentry(settings: Settings) -> bool:
    """Activa Sentry solo si hay DSN. Errores sin datos personales y sin trazas de rendimiento.

    En sentry-sdk 3 `data_collection` sustituye a `send_default_pii`, y sus valores por defecto
    recogen más que antes: se desactiva explícitamente todo lo que podría llevar correos,
    contraseñas, cookies, IPs o el secreto del proxy (cuerpos, cookies, variables locales de las
    trazas, cabeceras salvo las de la lista). `traces_sample_rate` se omite (None): sin tracing.
    """
    if not settings.sentry_dsn:
        return False
    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.environment,
        data_collection={
            "user_info": False,
            "cookies": {"mode": "off"},
            "http_headers": {"request": {"mode": "allowlist", "terms": SENTRY_ALLOWED_HEADERS}},
            "http_bodies": [],
            "url_query_params": {"mode": "denylist", "terms": ["email", "token"]},
            "database_query_data": False,
            "queues": False,
            "stack_frame_variables": False,
        },
    )
    return True


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    scheduler = ReminderScheduler()
    scheduler.start()
    try:
        yield
    finally:
        scheduler.stop()


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    init_sentry(settings)
    for problem in configuration_problems(settings):
        logging.getLogger("horbit.mail").warning("Configuración de correo: %s", problem)

    docs = not settings.is_production
    app = FastAPI(
        title="Horbit API",
        version="1.0.0",
        description="Seguimiento de tiempo, actividades e ingresos por hora. Every hour has value.",
        docs_url="/api/docs" if docs else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if docs else None,
        lifespan=lifespan,
    )
    register_error_handlers(app)

    origins = settings.allowed_origin_list
    app.add_middleware(SecurityMiddleware, allowed_origins=origins, hsts=settings.is_production)
    # CORS solo hace falta si el frontend se sirve desde otro origen (ADR-005).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )
    # El último añadido es el más externo: el secreto del proxy se comprueba antes que nada
    # (CORS y Origin incluidos) y fija la IP del cliente para todo lo que viene después.
    app.add_middleware(
        ProxySecretMiddleware, secret=settings.proxy_secret, hsts=settings.is_production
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
        shared_reports_router,
        admin_router,
        feedback_router,
    ):
        api.include_router(router)
    app.include_router(api)

    @app.api_route(LIVENESS_PATH, methods=["GET", "HEAD"], tags=["health"])
    def live() -> dict[str, str]:
        """Sonda de vida: no toca la base de datos (Neon puede quedar en reposo)."""
        return {"status": "ok"}

    @app.get("/api/health", tags=["health"])
    def health(db: DbSession) -> dict[str, str]:
        db.execute(text("SELECT 1"))
        return {"status": "ok"}

    return app


app = create_app()
