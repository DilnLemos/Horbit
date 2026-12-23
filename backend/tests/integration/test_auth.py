"""auth.spec.md — AC-AUTH-01…14, 16…23."""

import hashlib
import smtplib
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app import main
from app.core import clock
from app.core.config import Settings
from app.core.db import SessionLocal, engine
from app.core.rate_limit import rate_limit_hits
from app.main import app
from app.modules.auth import service
from app.modules.auth.legal import TERMS_VERSION
from app.modules.auth.models import AuthSession
from app.modules.users.models import User
from tests.helpers import API, PASSWORD, create_company, error_code, register


def test_register_returns_user_and_httponly_cookie(client: TestClient) -> None:  # AC-AUTH-01
    res = client.post(
        f"{API}/auth/register",
        json={
            "email": "Laura@Horbit.co",
            "password": PASSWORD,
            "full_name": "Laura",
            "accept_terms": True,
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["email"] == "laura@horbit.co"
    assert body["currency"] == "COP" and body["timezone"] == "America/Bogota"
    cookie = res.headers["set-cookie"]
    assert "horbit_session=" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie
    assert "password" not in body and "password_hash" not in body


def test_register_duplicate_email_case_insensitive(client: TestClient) -> None:  # AC-AUTH-02
    register(client, "laura@horbit.co", "Laura")
    res = TestClient(app).post(
        f"{API}/auth/register",
        json={
            "email": "LAURA@horbit.co",
            "password": PASSWORD,
            "full_name": "Otra",
            "accept_terms": True,
        },
    )
    assert res.status_code == 409 and error_code(res) == "email_taken"


def test_password_is_hashed_with_argon2id(client: TestClient) -> None:  # AC-AUTH-03
    register(client, "laura@horbit.co", "Laura")
    with SessionLocal() as db:
        stored = db.scalar(select(User.password_hash))
    assert stored is not None and stored.startswith("$argon2id$") and PASSWORD not in stored


def test_register_validation(client: TestClient) -> None:
    res = client.post(
        f"{API}/auth/register",
        json={"email": "no-es-correo", "password": "corta", "full_name": "", "accept_terms": True},
    )
    assert res.status_code == 422
    fields = {d["field"] for d in res.json()["error"]["details"]}
    assert fields == {"email", "password", "full_name"}


TERMS_DETAIL = {
    "field": "accept_terms",
    "message": "Debes aceptar la política de tratamiento de datos y los términos para crear tu cuenta.",
}


def test_register_without_terms_acceptance_is_rejected(client: TestClient) -> None:  # AC-AUTH-16
    base = {"email": "laura@horbit.co", "password": PASSWORD, "full_name": "Laura"}
    for extra in ({}, {"accept_terms": False}, {"accept_terms": None}, {"accept_terms": "true"}):
        res = client.post(f"{API}/auth/register", json={**base, **extra})
        assert res.status_code == 422, extra
        body = res.json()["error"]
        assert body["code"] == "validation_error"
        assert body["details"] == [TERMS_DETAIL], extra
        assert "set-cookie" not in res.headers
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(User)) == 0


def test_register_stores_terms_acceptance_evidence(  # AC-AUTH-17
    client: TestClient, freeze_now: Callable[[datetime], None]
) -> None:
    instant = datetime(2026, 12, 3, 15, 30, tzinfo=UTC)
    freeze_now(instant)
    register(client, "laura@horbit.co", "Laura")
    with SessionLocal() as db:
        user = db.scalars(select(User)).one()
    assert user.terms_accepted_at == instant
    assert user.terms_version == TERMS_VERSION == "2026-12-28"


def test_login_success_and_generic_failure(client: TestClient) -> None:  # AC-AUTH-04
    register(client, "laura@horbit.co", "Laura")
    fresh = TestClient(app)
    ok = fresh.post(f"{API}/auth/login", json={"email": "LAURA@horbit.co", "password": PASSWORD})
    assert ok.status_code == 200 and "horbit_session=" in ok.headers["set-cookie"]

    wrong_password = fresh.post(
        f"{API}/auth/login", json={"email": "laura@horbit.co", "password": "otra-clave-123"}
    )
    unknown_email = fresh.post(
        f"{API}/auth/login", json={"email": "nadie@horbit.co", "password": "otra-clave-123"}
    )
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_me_requires_session(client: TestClient) -> None:  # AC-AUTH-05
    assert client.get(f"{API}/auth/me").status_code == 401
    register(client, "laura@horbit.co", "Laura")
    assert client.get(f"{API}/auth/me").json()["full_name"] == "Laura"


def test_logout_revokes_session(user_client: TestClient) -> None:  # AC-AUTH-06
    token = user_client.cookies.get("horbit_session")
    assert user_client.post(f"{API}/auth/logout").status_code == 204
    replay = TestClient(app, cookies={"horbit_session": token})
    assert replay.get(f"{API}/auth/me").status_code == 401


def test_expired_session_is_rejected(user_client: TestClient) -> None:  # AC-AUTH-07
    with SessionLocal() as db:
        db.execute(text("UPDATE sessions SET expires_at = now() - interval '1 minute'"))
        db.commit()
    assert user_client.get(f"{API}/auth/me").status_code == 401


def test_session_last_seen_is_refreshed(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]
    freeze_now(clock.now() + timedelta(hours=2))
    assert user_client.get(f"{API}/auth/me").status_code == 200
    with SessionLocal() as db:
        session = db.scalar(select(AuthSession))
        assert session is not None and session.last_seen_at == clock.now()


def test_forgot_password_does_not_reveal_accounts(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-09
    register(client, "laura@horbit.co", "Laura")
    known = client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    unknown = client.post(f"{API}/auth/password/forgot", json={"email": "nadie@horbit.co"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    # Al registrarse llegó también el correo de verificación (AC-AUTH-18).
    assert [m["to"] for m in outbox] == ["laura@horbit.co", "laura@horbit.co"]
    assert "/verify-email?token=" in outbox[0]["body"]
    assert "/reset-password?token=" in outbox[1]["body"]


def _reset_token(outbox: list[dict[str, str]]) -> str:
    return outbox[-1]["body"].split("token=")[1].split()[0]


def test_reset_password_flow(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-10
    register(client, "laura@horbit.co", "Laura")
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    token = _reset_token(outbox)

    res = client.post(
        f"{API}/auth/password/reset", json={"token": token, "password": "Nueva-clave-2026"}
    )
    assert res.status_code == 204
    assert client.get(f"{API}/auth/me").status_code == 401  # sesiones revocadas
    again = client.post(
        f"{API}/auth/password/reset", json={"token": token, "password": "Otra-clave-2026"}
    )
    assert again.status_code == 422 and error_code(again) == "invalid_reset_token"

    fresh = TestClient(app)
    assert (
        fresh.post(
            f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD}
        ).status_code
        == 401
    )
    assert (
        fresh.post(
            f"{API}/auth/login", json={"email": "laura@horbit.co", "password": "Nueva-clave-2026"}
        ).status_code
        == 200
    )


def test_reset_with_invalid_or_expired_token(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-11
    res = client.post(
        f"{API}/auth/password/reset",
        json={"token": "inventado-1234567890", "password": "Nueva-clave-2026"},
    )
    assert res.status_code == 422
    register(client, "laura@horbit.co", "Laura")
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    with SessionLocal() as db:
        db.execute(
            text("UPDATE password_reset_tokens SET expires_at = now() - interval '1 second'")
        )
        db.commit()
    res = client.post(
        f"{API}/auth/password/reset",
        json={"token": _reset_token(outbox), "password": "Nueva-clave-2026"},
    )
    assert res.status_code == 422 and error_code(res) == "invalid_reset_token"


def test_only_latest_reset_token_is_valid(client: TestClient, outbox: list[dict[str, str]]) -> None:
    register(client, "laura@horbit.co", "Laura")
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    first = _reset_token(outbox)
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    res = client.post(
        f"{API}/auth/password/reset", json={"token": first, "password": "Nueva-clave-2026"}
    )
    assert res.status_code == 422


def test_change_password(user_client: TestClient) -> None:  # AC-AUTH-12
    other_device = TestClient(app)
    other_device.post(f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD})
    wrong = user_client.post(
        f"{API}/auth/password/change",
        json={"current_password": "equivocada-1", "new_password": "Nueva-clave-2026"},
    )
    assert wrong.status_code == 422 and error_code(wrong) == "invalid_current_password"
    ok = user_client.post(
        f"{API}/auth/password/change",
        json={"current_password": PASSWORD, "new_password": "Nueva-clave-2026"},
    )
    assert ok.status_code == 204
    assert user_client.get(f"{API}/auth/me").status_code == 200  # la sesión actual sigue
    assert other_device.get(f"{API}/auth/me").status_code == 401  # las demás se revocan


def test_login_rate_limited_after_10_failures(client: TestClient) -> None:  # AC-AUTH-13
    register(client, "laura@horbit.co", "Laura")
    attacker = TestClient(app)
    for _ in range(10):
        res = attacker.post(
            f"{API}/auth/login", json={"email": "laura@horbit.co", "password": "adivinanza-1"}
        )
        assert res.status_code == 401
    blocked = attacker.post(
        f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD}
    )
    assert blocked.status_code == 429 and error_code(blocked) == "rate_limited"


PROXY_SECRET = "s" * 40
BAD_LOGIN = {"email": "laura@horbit.co", "password": "adivinanza-1"}


@pytest.fixture
def proxied_app(monkeypatch: pytest.MonkeyPatch) -> FastAPI:
    """App como en producción: solo atiende peticiones con el secreto del proxy (H-01)."""
    settings = Settings(environment="test", proxy_secret=PROXY_SECRET)
    monkeypatch.setattr(main, "get_settings", lambda: settings)
    return main.create_app()


def via_proxy(client_ip: str, **extra: str) -> dict[str, str]:
    return {"X-Horbit-Proxy-Secret": PROXY_SECRET, "X-Horbit-Client-IP": client_ip, **extra}


def test_backend_rejects_requests_without_the_proxy_secret(proxied_app: FastAPI) -> None:  # H-01
    direct = TestClient(proxied_app)
    for headers in ({}, {"X-Horbit-Proxy-Secret": "otro-secreto"}):
        res = direct.post(f"{API}/auth/login", json=BAD_LOGIN, headers=headers)
        assert res.status_code == 403 and error_code(res) == "forbidden_proxy"
        assert res.headers["x-content-type-options"] == "nosniff"
    assert direct.get("/api/health").status_code == 403
    # La sonda de vida no lleva secreto ni toca la base de datos.
    live = direct.get("/api/live")
    assert live.status_code == 200 and live.json() == {"status": "ok"}
    assert direct.post("/api/live").status_code == 403


def test_proxy_client_ip_header_picks_the_rate_limited_ip(  # H-01
    client: TestClient, proxied_app: FastAPI
) -> None:
    register(client, "laura@horbit.co", "Laura")
    proxy = TestClient(proxied_app)
    for i in range(10):
        res = proxy.post(
            f"{API}/auth/login",
            json=BAD_LOGIN,
            # Inventar X-Forwarded-For no cambia nada: solo cuenta la cabecera del proxy.
            headers=via_proxy("203.0.113.7", **{"X-Forwarded-For": f"198.51.100.{i}"}),
        )
        assert res.status_code == 401
    blocked = proxy.post(f"{API}/auth/login", json=BAD_LOGIN, headers=via_proxy("203.0.113.7"))
    assert blocked.status_code == 429 and error_code(blocked) == "rate_limited"
    # Otra IP real (otro navegador detrás del proxy) no hereda el bloqueo.
    other = proxy.post(f"{API}/auth/login", json=BAD_LOGIN, headers=via_proxy("2001:db8::1"))
    assert other.status_code == 401


def test_spoofed_ip_headers_without_the_secret_are_useless(  # H-01
    client: TestClient, proxied_app: FastAPI
) -> None:
    register(client, "laura@horbit.co", "Laura")
    spoofed = {"X-Horbit-Client-IP": "198.51.100.1", "X-Forwarded-For": "198.51.100.1"}
    res = TestClient(proxied_app).post(f"{API}/auth/login", json=BAD_LOGIN, headers=spoofed)
    assert res.status_code == 403
    # Sin secreto configurado (desarrollo) esas cabeceras se ignoran: cuenta la conexión.
    for i in range(10):
        res = client.post(
            f"{API}/auth/login",
            json=BAD_LOGIN,
            headers={"X-Horbit-Client-IP": f"198.51.100.{i}", "X-Forwarded-For": f"198.51.100.{i}"},
        )
        assert res.status_code == 401
    assert client.post(f"{API}/auth/login", json=BAD_LOGIN).status_code == 429


def test_invalid_proxy_client_ip_is_ignored(  # H-01
    client: TestClient, proxied_app: FastAPI
) -> None:
    register(client, "laura@horbit.co", "Laura")
    proxy = TestClient(proxied_app)
    for value in ("no-es-una-ip", "999.1.1.1", "203.0.113.7, 198.51.100.1", ""):
        res = proxy.post(f"{API}/auth/login", json=BAD_LOGIN, headers=via_proxy(value))
        assert res.status_code == 401
    with engine.connect() as conn:
        keys = conn.execute(
            select(rate_limit_hits.c.key).where(rate_limit_hits.c.limiter == "login_ip_failures")
        ).scalars()
        # Se cuenta con la IP de la conexión (la de TestClient), no con el valor inválido.
        assert set(keys) == {"ip:testclient"}


def test_production_requires_a_long_proxy_secret() -> None:  # H-01
    for secret in (None, "", "corto"):
        with pytest.raises(ValidationError, match="PROXY_SECRET"):
            Settings(environment="production", proxy_secret=secret)
    assert Settings(environment="production", proxy_secret=PROXY_SECRET).is_production


# --- Política de contraseñas nuevas ------------------------------------------------------------
WEAK_CASES = [
    ("orbita-segura-2026", "La contraseña debe incluir una mayúscula."),
    ("ORBITA-SEGURA-2026", "La contraseña debe incluir una minúscula."),
    ("Orbita-segura-dos", "La contraseña debe incluir un número."),
    ("Orbita segura 2026", "La contraseña debe incluir un símbolo."),
    ("orbita-segura-dos", "La contraseña debe incluir una mayúscula y un número."),
    ("orbitasegura", "La contraseña debe incluir una mayúscula, un número y un símbolo."),
    ("12345678", "La contraseña debe incluir una mayúscula, una minúscula y un símbolo."),
]


def _password_detail(res: object, field: str) -> str:
    details = res.json()["error"]["details"]  # type: ignore[attr-defined]
    return next(d["message"] for d in details if d["field"] == field)


@pytest.mark.parametrize(("password", "message"), WEAK_CASES)
def test_register_rejects_weak_passwords(client: TestClient, password: str, message: str) -> None:
    res = client.post(
        f"{API}/auth/register",
        json={
            "email": "laura@horbit.co",
            "password": password,
            "full_name": "Laura",
            "accept_terms": True,
        },
    )
    assert res.status_code == 422
    assert _password_detail(res, "password") == message


def test_short_password_keeps_length_message(client: TestClient) -> None:
    res = client.post(
        f"{API}/auth/register",
        json={"email": "a@horbit.co", "password": "Ab1-", "full_name": "A", "accept_terms": True},
    )
    assert res.status_code == 422
    assert _password_detail(res, "password") == "Debe tener al menos 8 caracteres."


def test_register_accepts_unicode_compliant_password(client: TestClient) -> None:
    assert register(client, "nandu@horbit.co", "Ñandú", password="Ñandú-2026")["email"]


def test_reset_and_change_enforce_password_policy(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:
    register(client, "laura@horbit.co", "Laura")
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    res = client.post(
        f"{API}/auth/password/reset",
        json={"token": _reset_token(outbox), "password": "sin-mayuscula-1"},
    )
    assert res.status_code == 422
    assert _password_detail(res, "password") == "La contraseña debe incluir una mayúscula."

    change = client.post(
        f"{API}/auth/password/change",
        json={"current_password": PASSWORD, "new_password": "SinNumero-aqui"},
    )
    assert change.status_code == 422
    assert _password_detail(change, "new_password") == "La contraseña debe incluir un número."


def test_login_still_accepts_old_weak_password(client: TestClient) -> None:
    from app.core.security import hash_password
    from app.modules.auth.schemas import LoginIn

    weak = "clave-vieja"
    with SessionLocal() as db:
        db.execute(
            text(
                "INSERT INTO users (id, email, password_hash, full_name, default_hourly_rate,"
                " currency, timezone, preferences) VALUES (gen_random_uuid(), 'vieja@horbit.co',"
                " :h, 'Vieja', 0, 'COP', 'America/Bogota', '{}')"
            ),
            {"h": hash_password(weak)},
        )
        db.commit()
    assert LoginIn(email="vieja@horbit.co", password=weak).password == weak
    res = client.post(f"{API}/auth/login", json={"email": "vieja@horbit.co", "password": weak})
    assert res.status_code == 200, res.text


# --- Verificación del correo (F1-04, AC-AUTH-18…22) ---------------------------------------------

VERIFY = f"{API}/auth/email/verify"
RESEND = f"{API}/auth/email/resend"


def _verify_token(outbox: list[dict[str, str]]) -> str:
    body = outbox[-1]["body"]
    assert "/verify-email?token=" in body
    return body.split("/verify-email?token=")[1].split()[0]


def _register_raw(client: TestClient, email: str = "laura@horbit.co"):  # type: ignore[no-untyped-def]
    return client.post(
        f"{API}/auth/register",
        json={"email": email, "password": PASSWORD, "full_name": "Laura", "accept_terms": True},
    )


def test_register_sends_verification_email(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-18
    res = _register_raw(client)
    assert res.status_code == 201
    assert res.json()["email_verified_at"] is None
    assert [m["to"] for m in outbox] == ["laura@horbit.co"]
    assert len(_verify_token(outbox)) >= 10
    assert client.get(f"{API}/auth/me").json()["email_verified_at"] is None


def test_register_survives_a_failing_smtp(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:  # AC-AUTH-18
    from app.core import mailer

    real = mailer.get_settings()
    monkeypatch.setattr(
        mailer, "get_settings", lambda: real.model_copy(update={"smtp_host": "smtp.invalido"})
    )

    def boom(*args: object, **kwargs: object) -> None:
        raise OSError("sin conexión")

    monkeypatch.setattr(smtplib, "SMTP", boom)
    res = _register_raw(client)
    assert res.status_code == 201
    assert client.get(f"{API}/auth/me").status_code == 200


def test_verification_email_is_sent_after_the_response(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:  # AC-AUTH-18
    def boom(*args: object, **kwargs: object) -> None:
        raise RuntimeError("fallo inesperado al enviar")  # el mailer solo traga OSError/SMTP

    monkeypatch.setattr(service.mailer, "send_email", boom)
    lenient = TestClient(app, raise_server_exceptions=False)
    res = _register_raw(lenient)
    assert res.status_code == 201  # un envío dentro de la petición daría 500
    assert lenient.get(f"{API}/auth/me").status_code == 200


def test_confirm_email_with_and_without_session(
    client: TestClient, outbox: list[dict[str, str]], freeze_now: Callable[[datetime], None]
) -> None:  # AC-AUTH-19
    instant = datetime(2026, 3, 5, 15, 0, tzinfo=UTC)
    freeze_now(instant)
    _register_raw(client)
    token = _verify_token(outbox)

    anonymous = TestClient(app)  # otro navegador, sin sesión
    res = anonymous.post(VERIFY, json={"token": token})
    assert res.status_code == 204
    me = client.get(f"{API}/auth/me").json()
    assert datetime.fromisoformat(me["email_verified_at"]) == instant

    # Con sesión también se acepta (otra cuenta, otro token).
    other = TestClient(app)
    register(other, "mateo@horbit.co", "Mateo")
    assert other.post(VERIFY, json={"token": _verify_token(outbox)}).status_code == 204


def test_confirm_email_rejects_reused_expired_and_invented_tokens(
    client: TestClient, outbox: list[dict[str, str]], freeze_now: Callable[[datetime], None]
) -> None:  # AC-AUTH-19
    start = datetime(2026, 3, 5, 15, 0, tzinfo=UTC)
    freeze_now(start)
    _register_raw(client)
    expired = _verify_token(outbox)
    invented = client.post(VERIFY, json={"token": "inventado-1234567890"})
    assert invented.status_code == 422 and error_code(invented) == "invalid_verification_token"

    freeze_now(start + timedelta(hours=24, seconds=1))
    late = client.post(VERIFY, json={"token": expired})
    assert late.status_code == 422 and error_code(late) == "invalid_verification_token"
    assert client.get(f"{API}/auth/me").json()["email_verified_at"] is None

    # Un token usado no sirve una segunda vez y no mueve la fecha.
    freeze_now(start)
    assert client.post(VERIFY, json={"token": expired}).status_code == 204
    freeze_now(start + timedelta(hours=1))
    again = client.post(VERIFY, json={"token": expired})
    assert again.status_code == 422 and error_code(again) == "invalid_verification_token"
    me = client.get(f"{API}/auth/me").json()
    assert datetime.fromisoformat(me["email_verified_at"]) == start


def test_confirm_email_verifies_the_token_owner_not_the_session(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-19 (E14)
    _register_raw(client, "laura@horbit.co")
    token_a = _verify_token(outbox)
    session_b = TestClient(app)
    register(session_b, "mateo@horbit.co", "Mateo")
    assert session_b.post(VERIFY, json={"token": token_a}).status_code == 204
    assert client.get(f"{API}/auth/me").json()["email_verified_at"] is not None
    assert session_b.get(f"{API}/auth/me").json()["email_verified_at"] is None


def test_resend_issues_new_link_and_invalidates_previous(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-20
    _register_raw(client)
    first = _verify_token(outbox)
    res = client.post(RESEND)
    assert res.status_code == 202
    assert len(outbox) == 2 and outbox[-1]["to"] == "laura@horbit.co"
    second = _verify_token(outbox)
    assert second != first
    old = client.post(VERIFY, json={"token": first})
    assert old.status_code == 422 and error_code(old) == "invalid_verification_token"
    assert client.post(VERIFY, json={"token": second}).status_code == 204


def test_resend_requires_a_session(client: TestClient) -> None:  # AC-AUTH-20
    res = client.post(RESEND)
    assert res.status_code == 401 and error_code(res) == "not_authenticated"


def test_resend_on_a_verified_account_is_a_conflict(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-20
    _register_raw(client)
    assert client.post(VERIFY, json={"token": _verify_token(outbox)}).status_code == 204
    sent = len(outbox)
    # El 409 se decide antes de contar el intento: más de 3 reintentos nunca dan 429.
    for _ in range(4):
        res = client.post(RESEND)
        assert res.status_code == 409 and error_code(res) == "email_already_verified"
    assert len(outbox) == sent


def test_resend_is_limited_to_three_per_hour(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-20
    _register_raw(client)
    assert [client.post(RESEND).status_code for _ in range(3)] == [202, 202, 202]
    res = client.post(RESEND)
    assert res.status_code == 429 and error_code(res) == "rate_limited"


def test_unverified_account_uses_the_app_normally(client: TestClient) -> None:  # AC-AUTH-21
    _register_raw(client)
    client.post(f"{API}/auth/logout")
    login = client.post(
        f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD}
    )
    assert login.status_code == 200 and login.json()["email_verified_at"] is None
    assert client.get(f"{API}/auth/me").status_code == 200
    create_company(client)


def test_verification_token_is_only_stored_as_a_hash(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-22
    reg = _register_raw(client)
    resend = client.post(RESEND)
    token = _verify_token(outbox)
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT t::text FROM email_verification_tokens t")).scalars().all()
        users = conn.execute(text("SELECT u::text FROM users u")).scalars().all()
        stored = (
            conn.execute(text("SELECT token_hash FROM email_verification_tokens")).scalars().all()
        )
    assert len(rows) == 1  # el reenvío borra los previos
    assert all(token not in row for row in [*rows, *users])
    assert stored == [hashlib.sha256(token.encode()).hexdigest()]
    for res in (reg, resend, client.get(f"{API}/auth/me")):
        assert token not in res.text


def test_confirm_email_token_is_single_use_under_concurrency(
    client: TestClient, outbox: list[dict[str, str]], monkeypatch: pytest.MonkeyPatch
) -> None:  # AC-AUTH-19 (FOR UPDATE)
    _register_raw(client)
    token = _verify_token(outbox)
    real_get = Session.get

    def slow_get(self: Session, *args: Any, **kwargs: Any) -> Any:
        time.sleep(0.3)  # ensancha la ventana entre leer el token y confirmar
        return real_get(self, *args, **kwargs)

    monkeypatch.setattr(Session, "get", slow_get)
    workers = 8
    start = threading.Barrier(workers)

    def attempt(_: int) -> int:
        other = TestClient(app)  # una petición real por hilo, sin sesión
        start.wait()
        return other.post(VERIFY, json={"token": token}).status_code

    with ThreadPoolExecutor(max_workers=workers) as pool:
        codes = list(pool.map(attempt, range(workers)))
    assert sorted(codes) == [204] + [422] * (workers - 1)
