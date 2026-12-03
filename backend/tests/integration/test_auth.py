"""auth.spec.md — AC-AUTH-01…14, 16, 17."""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import func, select, text
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.core import clock
from app.core.db import SessionLocal
from app.main import app
from app.modules.auth.legal import TERMS_VERSION
from app.modules.auth.models import AuthSession
from app.modules.users.models import User
from tests.helpers import API, PASSWORD, error_code, register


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
    assert user.terms_version == TERMS_VERSION == "2026-12-03"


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
    assert [m["to"] for m in outbox] == ["laura@horbit.co"]
    assert "/reset-password?token=" in outbox[0]["body"]


def _reset_token(outbox: list[dict[str, str]]) -> str:
    return outbox[-1]["body"].split("token=")[1].split()[0]


def test_reset_password_flow(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-10
    register(client, "laura@horbit.co", "Laura")
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    token = _reset_token(outbox)

    res = client.post(
        f"{API}/auth/password/reset", json={"token": token, "password": "nueva-clave-2026"}
    )
    assert res.status_code == 204
    assert client.get(f"{API}/auth/me").status_code == 401  # sesiones revocadas
    again = client.post(
        f"{API}/auth/password/reset", json={"token": token, "password": "otra-clave-2026"}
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
            f"{API}/auth/login", json={"email": "laura@horbit.co", "password": "nueva-clave-2026"}
        ).status_code
        == 200
    )


def test_reset_with_invalid_or_expired_token(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-AUTH-11
    res = client.post(
        f"{API}/auth/password/reset",
        json={"token": "inventado-1234567890", "password": "nueva-clave-2026"},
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
        json={"token": _reset_token(outbox), "password": "nueva-clave-2026"},
    )
    assert res.status_code == 422 and error_code(res) == "invalid_reset_token"


def test_only_latest_reset_token_is_valid(client: TestClient, outbox: list[dict[str, str]]) -> None:
    register(client, "laura@horbit.co", "Laura")
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    first = _reset_token(outbox)
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    res = client.post(
        f"{API}/auth/password/reset", json={"token": first, "password": "nueva-clave-2026"}
    )
    assert res.status_code == 422


def test_change_password(user_client: TestClient) -> None:  # AC-AUTH-12
    other_device = TestClient(app)
    other_device.post(f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD})
    wrong = user_client.post(
        f"{API}/auth/password/change",
        json={"current_password": "equivocada-1", "new_password": "nueva-clave-2026"},
    )
    assert wrong.status_code == 422 and error_code(wrong) == "invalid_current_password"
    ok = user_client.post(
        f"{API}/auth/password/change",
        json={"current_password": PASSWORD, "new_password": "nueva-clave-2026"},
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


def test_forwarded_for_cannot_pick_the_rate_limited_ip(client: TestClient) -> None:  # H-01
    """Despliegue documentado: uvicorn --forwarded-allow-ips=<IP del proxy>.

    Inventar `X-Forwarded-For` no cambia la IP con la que se cuenta el límite, ni a través del
    proxy (que añade la IP real al final) ni conectando directamente.
    """
    register(client, "laura@horbit.co", "Laura")
    deployed = ProxyHeadersMiddleware(app, trusted_hosts="10.0.0.2")
    bad = {"email": "laura@horbit.co", "password": "adivinanza-1"}
    clients = {
        "proxy": (TestClient(deployed, client=("10.0.0.2", 443)), "{fake}, 203.0.113.7"),
        "directo": (TestClient(deployed, client=("203.0.113.8", 5000)), "{fake}"),
    }
    for name, (attacker, header) in clients.items():
        for i in range(10):
            res = attacker.post(
                f"{API}/auth/login",
                json=bad,
                headers={"X-Forwarded-For": header.format(fake=f"198.51.100.{i}")},
            )
            assert res.status_code == 401, name
        spoofed = attacker.post(
            f"{API}/auth/login",
            json=bad,
            headers={"X-Forwarded-For": header.format(fake="198.51.100.99")},
        )
        assert spoofed.status_code == 429, name
