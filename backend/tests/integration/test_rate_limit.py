"""Limitador de intentos en PostgreSQL (L-10), middleware del proxy (H-01) y Sentry (L-06)."""

import asyncio
import threading
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import func, select
from starlette.types import Message, Receive, Scope, Send

from app import main
from app.core.config import Settings
from app.core.db import SessionLocal, engine
from app.core.errors import RateLimited
from app.core.middleware import ProxySecretMiddleware
from app.core.rate_limit import RateLimiter, rate_limit_hits

T0 = datetime(2026, 3, 5, 14, 0, tzinfo=UTC)


@pytest.fixture
def limiter() -> Iterator[RateLimiter]:
    lim = RateLimiter("prueba", max_hits=3, window_seconds=60)
    yield lim
    lim.reset()


def stored_hits(name: str = "prueba") -> int:
    with engine.connect() as conn:
        return conn.execute(
            select(func.count()).where(rate_limit_hits.c.limiter == name)
        ).scalar_one()


def test_limit_survives_a_new_limiter_instance(limiter: RateLimiter) -> None:
    for _ in range(3):
        limiter.hit("ip:203.0.113.7")
    # Un proceso nuevo (reinicio de Render) ve los mismos intentos.
    restarted = RateLimiter("prueba", max_hits=3, window_seconds=60)
    with pytest.raises(RateLimited):
        restarted.check("ip:203.0.113.7")
    restarted.check("ip:203.0.113.8")  # otra clave no se ve afectada


def test_window_slides_and_expired_hits_are_pruned(
    limiter: RateLimiter, freeze_now: Callable[[datetime], None]
) -> None:
    freeze_now(T0)
    for _ in range(3):
        limiter.hit("a")
    freeze_now(T0 + timedelta(seconds=60))  # justo en el borde de la ventana: aún cuenta
    with pytest.raises(RateLimited):
        limiter.check("a")
    freeze_now(T0 + timedelta(seconds=61))
    limiter.check("a")
    limiter.hit_and_check("b")  # escribir poda las filas caducadas de cualquier clave
    assert stored_hits() == 1


def test_hit_and_check_rejects_without_counting(limiter: RateLimiter) -> None:
    for _ in range(3):
        limiter.hit_and_check("ip:1", "email:x")
    with pytest.raises(RateLimited):
        limiter.hit_and_check("ip:1", "email:y")  # basta con que una clave esté al máximo
    assert stored_hits() == 6
    limiter.clear("ip:1")
    limiter.hit_and_check("ip:1", "email:y")


def test_reset_only_deletes_its_own_rows(limiter: RateLimiter) -> None:
    other = RateLimiter("otra_prueba", max_hits=3, window_seconds=60)
    try:
        limiter.hit("a")
        other.hit("a")
        limiter.reset()
        assert stored_hits() == 0 and stored_hits("otra_prueba") == 1
    finally:
        other.reset()


def test_hits_persist_when_the_request_session_rolls_back(limiter: RateLimiter) -> None:
    with SessionLocal() as session:
        session.execute(select(1))  # la sesión de la petición tiene una transacción abierta
        limiter.hit("ip:203.0.113.7")
        session.rollback()  # p. ej. un inicio de sesión fallido lanza y se revierte
    assert stored_hits() == 1


def test_hit_and_check_is_atomic_under_concurrency(limiter: RateLimiter) -> None:
    allowed: list[int] = []
    barrier = threading.Barrier(12)

    def attempt(i: int) -> None:
        barrier.wait()
        try:
            limiter.hit_and_check("ip:203.0.113.7")
            allowed.append(i)
        except RateLimited:
            pass

    threads = [threading.Thread(target=attempt, args=(i,)) for i in range(12)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(allowed) == 3 and stored_hits() == 3


def run_proxy_middleware(headers: list[tuple[bytes, bytes]]) -> Scope:
    """Pasa una petición por el middleware y devuelve el scope que ve la aplicación."""
    seen: dict[str, Any] = {}

    async def inner(scope: Scope, receive: Receive, send: Send) -> None:
        seen.update(scope)

    async def receive() -> Message:
        return {"type": "http.request"}

    async def send(_: Message) -> None:
        return None

    scope = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/login",
        "headers": headers,
        "client": ("10.0.0.2", 5000),
    }
    asyncio.run(ProxySecretMiddleware(inner, secret="s" * 40)(scope, receive, send))
    return seen


def test_proxy_middleware_rewrites_client_and_drops_its_headers() -> None:
    scope = run_proxy_middleware(
        [
            (b"x-horbit-proxy-secret", b"s" * 40),
            (b"x-horbit-client-ip", b"2001:DB8::0001"),
            (b"content-type", b"application/json"),
        ]
    )
    assert scope["client"] == ("2001:db8::1", 0)
    # Ni el secreto ni la cabecera de IP siguen hacia la aplicación (registros, Sentry).
    assert scope["headers"] == [(b"content-type", b"application/json")]


def test_sentry_is_off_without_dsn_and_scrubbed_with_dsn(monkeypatch: pytest.MonkeyPatch) -> None:
    assert main.init_sentry(Settings(environment="test")) is False
    calls: list[dict[str, Any]] = []
    monkeypatch.setattr(main.sentry_sdk, "init", lambda **kw: calls.append(kw))
    settings = Settings(environment="test", sentry_dsn="https://clave@o0.ingest.sentry.io/0")
    assert main.init_sentry(settings) is True
    options = calls[0]
    assert options["environment"] == "test" and "traces_sample_rate" not in options
    collected = options["data_collection"]
    assert collected["http_bodies"] == [] and collected["user_info"] is False
    assert collected["cookies"] == {"mode": "off"} and collected["stack_frame_variables"] is False
    assert collected["http_headers"]["request"]["mode"] == "allowlist"
