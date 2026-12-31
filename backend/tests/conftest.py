"""Infraestructura de pruebas: PostgreSQL real (`horbit_test`) recreado con Alembic (ADR-012)."""

import os
from collections.abc import Callable, Iterator
from datetime import datetime
from pathlib import Path

import pytest

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://horbit:horbit_dev_password@localhost:5433/horbit_test",
)
# Debe fijarse antes de importar la aplicación (el motor se crea al importar app.core.db).
# Se fija toda la configuración de la que dependen las pruebas: la suite no puede depender del
# `.env` local (en CI no existe y `cookie_secure` sería True: TestClient usa http y no
# devolvería la cookie de sesión).
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["ENVIRONMENT"] = "test"
os.environ["COOKIE_SECURE"] = "false"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:4321"
os.environ["FRONTEND_URL"] = "http://localhost:4321"
os.environ["SESSION_TTL_DAYS"] = "30"
os.environ["PASSWORD_RESET_TTL_MINUTES"] = "60"
os.environ["SMTP_HOST"] = ""
os.environ["MAIL_FROM"] = "Horbit <no-reply@horbit.local>"
# Sin proxy ni Sentry: las pruebas que los necesitan los configuran explícitamente.
os.environ["PROXY_SECRET"] = ""
os.environ["SENTRY_DSN"] = ""

from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402

from alembic import command  # noqa: E402
from app.core import clock, rate_limit  # noqa: E402
from app.core.db import engine  # noqa: E402
from app.main import app  # noqa: E402
from tests.helpers import ADMIN_EMAIL, make_admin, register  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parent.parent


@pytest.fixture(scope="session", autouse=True)
def _database() -> Iterator[None]:
    admin = create_engine(TEST_DATABASE_URL)
    with admin.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    admin.dispose()
    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def _clean_state() -> Iterator[None]:
    yield
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE users CASCADE"))
    for limiter in rate_limit.ALL_LIMITERS:
        limiter.reset()


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def user_client() -> TestClient:
    """Cliente con sesión iniciada de la usuaria principal (Laura)."""
    c = TestClient(app)
    register(c, "laura@horbit.co", "Laura Gómez")
    return c


@pytest.fixture
def other_client() -> TestClient:
    """Cliente de un segundo usuario, para pruebas de aislamiento."""
    c = TestClient(app)
    register(c, "mateo@horbit.co", "Mateo Ruiz")
    return c


@pytest.fixture
def admin_client() -> TestClient:
    """Cliente con sesión iniciada de una administradora (Ana), nombrada con la CLI."""
    c = TestClient(app)
    register(c, ADMIN_EMAIL, "Ana Admin")
    make_admin(ADMIN_EMAIL)
    return c


@pytest.fixture
def freeze_now(monkeypatch: pytest.MonkeyPatch) -> Callable[[datetime], None]:
    """Fija el reloj de la aplicación en un instante dado."""

    def _freeze(instant: datetime) -> None:
        monkeypatch.setattr(clock, "now", lambda: instant)

    return _freeze


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, str | None]]:
    sent: list[dict[str, str | None]] = []
    from app.core import mailer

    def _send(to: str, subject: str, body: str, *, reply_to: str | None = None) -> bool:
        sent.append({"to": to, "subject": subject, "body": body, "reply_to": reply_to})
        return True

    monkeypatch.setattr(mailer, "send_email", _send)
    return sent
