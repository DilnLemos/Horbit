"""admin.spec.md — panel de administración: solo metadatos, guardas, bitácora y CLI."""

import re
import uuid
import warnings
from collections.abc import Callable, Iterator
from datetime import datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.cli import main as cli_main
from app.core import clock, rate_limit
from app.core.db import SessionLocal
from app.main import app
from app.modules.admin.models import AdminAuditLog
from app.modules.auth.models import AuthSession
from app.modules.users.models import User
from tests.helpers import (
    ADMIN_EMAIL,
    API,
    PASSWORD,
    at,
    create_company,
    create_entry,
    create_task,
    error_code,
    make_admin,
    register,
)

LAURA = "laura@horbit.co"
MATEO = "mateo@horbit.co"

# ---------------------------------------------------------------- utilidades


def user_id(email: str) -> str:
    with SessionLocal() as db:
        found = db.scalar(select(User.id).where(User.email == email))
    assert found is not None
    return str(found)


def db_user(email: str) -> User:
    with SessionLocal() as db:
        found = db.scalar(select(User).where(User.email == email))
    assert found is not None
    return found


def audit_rows() -> list[AdminAuditLog]:
    with SessionLocal() as db:
        return list(db.scalars(select(AdminAuditLog).order_by(AdminAuditLog.created_at)))


def session_count(email: str) -> int:
    with SessionLocal() as db:
        return len(db.scalars(select(AuthSession.id).join(User).where(User.email == email)).all())


def login(email: str, password: str = PASSWORD) -> Any:
    return TestClient(app).post(f"{API}/auth/login", json={"email": email, "password": password})


def logged_in(email: str) -> TestClient:
    c = TestClient(app)
    assert (
        c.post(f"{API}/auth/login", json={"email": email, "password": PASSWORD}).status_code == 200
    )
    return c


def all_keys(value: Any) -> Iterator[str]:
    if isinstance(value, dict):
        for k, v in value.items():
            yield k
            yield from all_keys(v)
    elif isinstance(value, list):
        for item in value:
            yield from all_keys(item)


@pytest.fixture
def laura_data(user_client: TestClient) -> dict[str, Any]:
    """Laura con contenido privado: documento, tarifa, empresa, actividad y dos registros."""
    res = user_client.patch(
        f"{API}/me", json={"document_id": "CC-1020304050", "default_hourly_rate": "85000"}
    )
    assert res.status_code == 200, res.text
    company = create_company(user_client, "Agencia Secreta")
    task = create_task(user_client, company["id"], "Proyecto confidencial")
    create_entry(
        user_client,
        task["id"],
        at("2026-03-05", "09:00"),
        at("2026-03-05", "10:00"),
        notes="Nota privada de Laura",
    )
    create_entry(user_client, task["id"], at("2026-03-05", "11:00"), at("2026-03-05", "11:30"))
    return {"company": company, "task": task}


# ---------------------------------------------------------------- autorización


# Desde el esquema OpenAPI (API pública de FastAPI): incluye toda ruta montada bajo /admin, así
# una ruta nueva entra sola en la prueba de autorización.
def _admin_routes() -> list[tuple[str, str]]:
    # /api/live (GET y HEAD) genera un aviso de operationId duplicado ajeno a estas rutas.
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        paths = app.openapi()["paths"]
    return sorted(
        (method.upper(), path)
        for path, operations in paths.items()
        if path.startswith(f"{API}/admin")
        for method in operations
    )


ADMIN_ROUTES = _admin_routes()


def concrete(path: str) -> str:
    return path.replace("{user_id}", str(uuid.uuid4()))


def test_admin_routes_are_discovered() -> None:
    assert len(ADMIN_ROUTES) == 9


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_every_admin_route_requires_an_admin(
    client: TestClient, user_client: TestClient, method: str, path: str
) -> None:
    anonymous = client.request(method, concrete(path))
    assert anonymous.status_code == 401, anonymous.text
    normal = user_client.request(method, concrete(path))
    assert normal.status_code == 403 and error_code(normal) == "admin_required"


def test_me_includes_role(user_client: TestClient, admin_client: TestClient) -> None:
    assert user_client.get(f"{API}/auth/me").json()["role"] == "user"
    assert admin_client.get(f"{API}/auth/me").json()["role"] == "admin"
    assert admin_client.get(f"{API}/admin/overview").status_code == 200


def test_admin_actions_are_rate_limited(
    admin_client: TestClient, user_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert rate_limit.admin_actions in rate_limit.ALL_LIMITERS
    monkeypatch.setattr(rate_limit.admin_actions, "max_hits", 2)
    url = f"{API}/admin/users/{user_id(LAURA)}/sessions/revoke"
    assert admin_client.post(url).status_code == 200
    assert admin_client.post(url).status_code == 200
    res = admin_client.post(url)
    assert res.status_code == 429 and error_code(res) == "rate_limited"
    # Las lecturas no cuentan.
    assert admin_client.get(f"{API}/admin/users").status_code == 200


# ---------------------------------------------------------------- última actividad


def test_last_seen_at_on_register_login_and_hourly_touch(
    client: TestClient, freeze_now: Callable[[datetime], None]
) -> None:
    start = clock.now()
    register(client, LAURA, "Laura")
    registered = db_user(LAURA).last_seen_at
    assert registered is not None and registered >= start

    later = start + timedelta(hours=2)
    freeze_now(later)
    assert client.get(f"{API}/auth/me").status_code == 200
    assert db_user(LAURA).last_seen_at == later

    # Dentro de la misma hora no se vuelve a escribir.
    freeze_now(later + timedelta(minutes=10))
    client.get(f"{API}/auth/me")
    assert db_user(LAURA).last_seen_at == later

    freeze_now(later + timedelta(hours=1))
    assert login(LAURA).status_code == 200
    assert db_user(LAURA).last_seen_at == later + timedelta(hours=1)


# ---------------------------------------------------------------- métricas


def test_overview_counts(
    admin_client: TestClient,
    other_client: TestClient,
    user_client: TestClient,
    laura_data: dict[str, Any],
) -> None:
    # Un cronómetro en curso no suma horas.
    started = other_client.post(
        f"{API}/timer/start", json={"company_id": create_company(other_client)["id"], "title": "X"}
    )
    assert started.status_code in (200, 201), started.text
    admin_client.post(
        f"{API}/admin/users/{user_id(MATEO)}/suspend", json={"reason": "Pruebas"}
    ).raise_for_status()

    body = admin_client.get(f"{API}/admin/overview").json()
    assert body["users_total"] == 3
    assert body["admins_total"] == 1
    assert body["suspended_total"] == 1
    assert body["active_7d"] == 3 and body["active_30d"] == 3
    assert body["time_entries_total"] == 3  # dos de Laura y el cronómetro de Mateo
    assert body["hours_tracked_total"] == 1.5
    assert body["companies_total"] == 2
    assert body["tasks_total"] == 2

    days = body["signups_last_30d"]
    assert len(days) == 30
    assert sum(d["count"] for d in days) == 3
    assert days[-1]["count"] == 3
    assert all(d["count"] == 0 for d in days[:-1])
    dates = [d["date"] for d in days]
    assert dates == sorted(dates) and len(set(dates)) == 30


# ---------------------------------------------------------------- listado y detalle


ALLOWED_ITEM_KEYS = {
    "id",
    "email",
    "full_name",
    "role",
    "created_at",
    "last_seen_at",
    "suspended_at",
    "terms_version",
    "terms_accepted_at",
    "companies_count",
    "tasks_count",
    "time_entries_count",
    "hours_tracked",
    "active_sessions",
}
FORBIDDEN_KEYS = {
    "password",
    "password_hash",
    "document_id",
    "default_hourly_rate",
    "hourly_rate",
    "currency",
    "amount",
    "amounts",
    "preferences",
    "timezone",
    "name",
    "title",
    "description",
    "notes",
    "company",
    "companies",
    "tasks",
    "token",
    "token_hash",
    "link",
}
PRIVATE_VALUES = (
    "CC-1020304050",
    "85000.00",
    "Agencia Secreta",
    "Proyecto confidencial",
    "Nota privada",
    "$argon2",
    "reset-password",
    "token=",
)


def test_admin_responses_never_expose_user_content(
    admin_client: TestClient, laura_data: dict[str, Any], outbox: list[dict[str, str]]
) -> None:
    laura = user_id(LAURA)
    admin_client.post(f"{API}/admin/users/{laura}/password-reset").raise_for_status()
    responses = [
        admin_client.get(f"{API}/admin/overview"),
        admin_client.get(f"{API}/admin/users"),
        admin_client.get(f"{API}/admin/users?q=laura"),
        admin_client.get(f"{API}/admin/users/{laura}"),
        admin_client.get(f"{API}/admin/audit-log"),
    ]
    for res in responses:
        assert res.status_code == 200, res.text
        keys = set(all_keys(res.json()))
        assert not keys & FORBIDDEN_KEYS, (res.url, keys & FORBIDDEN_KEYS)
        for value in PRIVATE_VALUES:
            assert value not in res.text, (res.url, value)

    item = next(i for i in responses[1].json()["items"] if i["email"] == LAURA)
    assert set(item) == ALLOWED_ITEM_KEYS
    detail = responses[3].json()
    assert set(detail) == ALLOWED_ITEM_KEYS | {"sessions", "audit"}
    assert set(detail["sessions"][0]) == {
        "id",
        "created_at",
        "last_seen_at",
        "expires_at",
        "user_agent",
    }


def test_user_list_item_counts(admin_client: TestClient, laura_data: dict[str, Any]) -> None:
    body = admin_client.get(f"{API}/admin/users?q=laura").json()
    assert body["total"] == 1 and body["page"] == 1 and body["page_size"] == 25
    item = body["items"][0]
    assert item["email"] == LAURA and item["full_name"] == "Laura Gómez"
    assert item["role"] == "user" and item["suspended_at"] is None
    assert item["companies_count"] == 1
    assert item["tasks_count"] == 1
    assert item["time_entries_count"] == 2
    assert item["hours_tracked"] == 1.5
    assert item["active_sessions"] == 1
    assert item["last_seen_at"] is not None and item["terms_version"] is not None


def test_user_list_filters_sort_and_search_escaping(
    admin_client: TestClient, user_client: TestClient, other_client: TestClient
) -> None:
    def emails(query: str) -> list[str]:
        res = admin_client.get(f"{API}/admin/users{query}")
        assert res.status_code == 200, res.text
        return [i["email"] for i in res.json()["items"]]

    assert emails("?sort=email&order=asc") == [ADMIN_EMAIL, LAURA, MATEO]
    assert emails("?sort=email&order=desc") == [MATEO, LAURA, ADMIN_EMAIL]
    assert emails("?q=GÓMEZ") == [LAURA]  # nombre, sin distinguir mayúsculas
    assert emails("?q=mateo@") == [MATEO]
    # Los comodines de LIKE se buscan literalmente.
    assert emails("?q=%25") == []
    assert emails("?q=_") == []
    assert emails("?q=%25horbit") == []
    assert emails("?role=admin") == [ADMIN_EMAIL]
    assert set(emails("?role=user")) == {LAURA, MATEO}

    admin_client.post(
        f"{API}/admin/users/{user_id(MATEO)}/suspend", json={"reason": "Abuso"}
    ).raise_for_status()
    assert emails("?status=suspended") == [MATEO]
    assert set(emails("?status=active")) == {ADMIN_EMAIL, LAURA}
    assert len(emails("?status=all")) == 3

    for bad in ("?status=deleted", "?role=root", "?sort=password_hash", "?order=up"):
        assert admin_client.get(f"{API}/admin/users{bad}").status_code == 422


def test_user_list_pagination_bounds(
    admin_client: TestClient, user_client: TestClient, other_client: TestClient
) -> None:
    first = admin_client.get(f"{API}/admin/users?page_size=2&sort=email&order=asc").json()
    second = admin_client.get(f"{API}/admin/users?page_size=2&page=2&sort=email&order=asc").json()
    assert first["total"] == second["total"] == 3
    assert len(first["items"]) == 2 and len(second["items"]) == 1
    assert second["items"][0]["email"] == MATEO
    beyond = admin_client.get(f"{API}/admin/users?page=9").json()
    assert beyond["items"] == [] and beyond["total"] == 3
    for bad in ("page=0", "page_size=0", "page_size=101", "page=abc"):
        assert admin_client.get(f"{API}/admin/users?{bad}").status_code == 422, bad
    assert admin_client.get(f"{API}/admin/users?page_size=100").status_code == 200


def test_user_detail(admin_client: TestClient, user_client: TestClient) -> None:
    laura = user_id(LAURA)
    admin_client.post(f"{API}/admin/users/{laura}/sessions/revoke").raise_for_status()
    login(LAURA)
    body = admin_client.get(f"{API}/admin/users/{laura}").json()
    assert body["email"] == LAURA and body["active_sessions"] == 1
    assert len(body["sessions"]) == 1
    assert [a["action"] for a in body["audit"]] == ["revoke_sessions"]
    assert body["audit"][0]["target_email"] == LAURA
    assert body["audit"][0]["actor_email"] == ADMIN_EMAIL

    missing = admin_client.get(f"{API}/admin/users/{uuid.uuid4()}")
    assert missing.status_code == 404 and error_code(missing) == "not_found"
    assert admin_client.get(f"{API}/admin/users/no-es-un-id").status_code == 422


# ---------------------------------------------------------------- suspensión


def test_suspension_blocks_sessions_and_login(
    admin_client: TestClient, user_client: TestClient
) -> None:
    laura = user_id(LAURA)
    res = admin_client.post(
        f"{API}/admin/users/{laura}/suspend", json={"reason": "  Correo de spam  "}
    )
    assert res.status_code == 200, res.text
    assert res.json()["suspended_at"] is not None and res.json()["active_sessions"] == 0
    assert session_count(LAURA) == 0

    me = user_client.get(f"{API}/auth/me")
    assert me.status_code == 401

    blocked = login(LAURA)
    assert blocked.status_code == 403 and error_code(blocked) == "account_suspended"
    message = blocked.json()["error"]["message"]
    assert "suspendida" in message
    # AC-FEED-02: la única dirección de contacto publicada.
    assert "horbitdigital.info@gmail.com" in message and "@horbit.digital" not in message
    assert "horbit_session" not in blocked.headers.get("set-cookie", "")
    # Con contraseña incorrecta, la respuesta no revela la suspensión.
    wrong = login(LAURA, "no-es-la-clave")
    assert wrong.status_code == 401 and error_code(wrong) == "invalid_credentials"

    entry = audit_rows()[-1]
    assert entry.action == "suspend" and str(entry.target_user_id) == laura
    assert entry.details == {"reason": "Correo de spam", "sessions_revoked": 1}

    again = admin_client.post(f"{API}/admin/users/{laura}/suspend", json={"reason": "Otra vez"})
    assert again.status_code == 409 and error_code(again) == "already_suspended"

    back = admin_client.post(f"{API}/admin/users/{laura}/reactivate")
    assert back.status_code == 200 and back.json()["suspended_at"] is None
    assert login(LAURA).status_code == 200
    assert audit_rows()[-1].action == "reactivate"

    twice = admin_client.post(f"{API}/admin/users/{laura}/reactivate")
    assert twice.status_code == 409 and error_code(twice) == "not_suspended"


def test_leftover_session_of_suspended_user_is_rejected(user_client: TestClient) -> None:
    # Defensa en profundidad: aunque quedara una sesión, no autentica.
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == LAURA))
        assert user is not None
        user.suspended_at = clock.now()
        db.commit()
    res = user_client.get(f"{API}/auth/me")
    assert res.status_code == 401 and error_code(res) == "account_suspended"


def test_suspend_validation_and_guards(admin_client: TestClient, user_client: TestClient) -> None:
    laura = user_id(LAURA)
    for reason in ("", "  a ", "x" * 501):
        res = admin_client.post(f"{API}/admin/users/{laura}/suspend", json={"reason": reason})
        assert res.status_code == 422, reason
    assert admin_client.post(f"{API}/admin/users/{laura}/suspend", json={}).status_code == 422

    me = user_id(ADMIN_EMAIL)
    self_res = admin_client.post(f"{API}/admin/users/{me}/suspend", json={"reason": "Prueba"})
    assert self_res.status_code == 409 and error_code(self_res) == "cannot_target_self"

    make_admin(LAURA)
    other_admin = admin_client.post(f"{API}/admin/users/{laura}/suspend", json={"reason": "Prueba"})
    assert other_admin.status_code == 409 and error_code(other_admin) == "cannot_suspend_admin"

    missing = admin_client.post(
        f"{API}/admin/users/{uuid.uuid4()}/suspend", json={"reason": "Prueba"}
    )
    assert missing.status_code == 404
    assert db_user(LAURA).suspended_at is None


# ---------------------------------------------------------------- sesiones y contraseña


def test_revoke_sessions(admin_client: TestClient, user_client: TestClient) -> None:
    login(LAURA)
    assert session_count(LAURA) == 2
    res = admin_client.post(f"{API}/admin/users/{user_id(LAURA)}/sessions/revoke")
    assert res.status_code == 200 and res.json()["active_sessions"] == 0
    assert user_client.get(f"{API}/auth/me").status_code == 401
    assert audit_rows()[-1].details == {"sessions_revoked": 2}

    me = user_id(ADMIN_EMAIL)
    self_res = admin_client.post(f"{API}/admin/users/{me}/sessions/revoke")
    assert self_res.status_code == 409 and error_code(self_res) == "cannot_target_self"
    assert admin_client.get(f"{API}/auth/me").status_code == 200


def test_admin_password_reset_emails_link_but_never_returns_it(
    admin_client: TestClient, user_client: TestClient, outbox: list[dict[str, str]]
) -> None:
    laura = user_id(LAURA)
    res = admin_client.post(f"{API}/admin/users/{laura}/password-reset")
    assert res.status_code == 202
    assert set(res.json()) == {"message"}
    assert "token" not in res.text and "reset-password" not in res.text

    assert len(outbox) == 1 and outbox[0]["to"] == LAURA
    assert outbox[0]["subject"] == "Restablece tu contraseña de Horbit"
    found = re.search(r"token=([\w-]+)", outbox[0]["body"])
    assert found is not None

    entry = audit_rows()[-1]
    assert entry.action == "password_reset" and entry.details == {}
    assert found.group(1) not in str(entry.details)

    new_password = "Nueva-clave-segura-2026"
    reset = TestClient(app).post(
        f"{API}/auth/password/reset", json={"token": found.group(1), "password": new_password}
    )
    assert reset.status_code == 204
    assert login(LAURA, new_password).status_code == 200


def test_admin_password_reset_rejects_suspended_user(
    admin_client: TestClient, user_client: TestClient, outbox: list[dict[str, str]]
) -> None:
    laura = user_id(LAURA)
    admin_client.post(
        f"{API}/admin/users/{laura}/suspend", json={"reason": "Prueba"}
    ).raise_for_status()
    res = admin_client.post(f"{API}/admin/users/{laura}/password-reset")
    assert res.status_code == 409 and error_code(res) == "user_suspended"
    assert outbox == []


def test_public_forgot_password_unchanged(
    user_client: TestClient, outbox: list[dict[str, str]]
) -> None:
    res = TestClient(app).post(f"{API}/auth/password/forgot", json={"email": LAURA})
    assert res.status_code == 202 and "token" not in res.text
    assert len(outbox) == 1 and "token=" in outbox[0]["body"]


# ---------------------------------------------------------------- roles


def test_role_change_and_guards(admin_client: TestClient, user_client: TestClient) -> None:
    laura = user_id(LAURA)
    url = f"{API}/admin/users/{laura}/role"

    promoted = admin_client.put(url, json={"role": "admin"})
    assert promoted.status_code == 200 and promoted.json()["role"] == "admin"
    assert user_client.get(f"{API}/admin/overview").status_code == 200
    assert user_client.get(f"{API}/auth/me").json()["role"] == "admin"
    entry = audit_rows()[-1]
    assert entry.action == "role_change" and entry.details == {"from": "user", "to": "admin"}

    same = admin_client.put(url, json={"role": "admin"})
    assert same.status_code == 409 and error_code(same) == "role_unchanged"

    # Nadie cambia su propio rol: así siempre queda al menos un administrador.
    self_res = user_client.put(url, json={"role": "user"})
    assert self_res.status_code == 409 and error_code(self_res) == "cannot_target_self"
    me = user_id(ADMIN_EMAIL)
    own = admin_client.put(f"{API}/admin/users/{me}/role", json={"role": "user"})
    assert own.status_code == 409 and error_code(own) == "cannot_target_self"

    demoted = admin_client.put(url, json={"role": "user"})
    assert demoted.status_code == 200 and demoted.json()["role"] == "user"
    res = user_client.get(f"{API}/admin/overview")
    assert res.status_code == 403 and error_code(res) == "admin_required"

    assert admin_client.put(url, json={"role": "root"}).status_code == 422
    assert admin_client.put(url, json={}).status_code == 422


def test_cannot_promote_suspended_user(admin_client: TestClient, user_client: TestClient) -> None:
    laura = user_id(LAURA)
    admin_client.post(
        f"{API}/admin/users/{laura}/suspend", json={"reason": "Prueba"}
    ).raise_for_status()
    res = admin_client.put(f"{API}/admin/users/{laura}/role", json={"role": "admin"})
    assert res.status_code == 409 and error_code(res) == "user_suspended"
    assert db_user(LAURA).role == "user"


def test_demoted_admin_loses_access_immediately(
    admin_client: TestClient, user_client: TestClient, other_client: TestClient
) -> None:
    make_admin(LAURA)
    # Ana le quita el rol a Laura; la sesión abierta de Laura ya no puede actuar.
    admin_client.put(
        f"{API}/admin/users/{user_id(LAURA)}/role", json={"role": "user"}
    ).raise_for_status()
    res = user_client.post(f"{API}/admin/users/{user_id(MATEO)}/sessions/revoke")
    assert res.status_code == 403 and error_code(res) == "admin_required"
    assert session_count(MATEO) == 1


# ---------------------------------------------------------------- bitácora


def test_audit_log_lists_filters_and_survives_deletions(
    admin_client: TestClient, user_client: TestClient, other_client: TestClient
) -> None:
    laura, mateo = user_id(LAURA), user_id(MATEO)
    admin_client.post(f"{API}/admin/users/{laura}/sessions/revoke").raise_for_status()
    admin_client.post(f"{API}/admin/users/{mateo}/suspend", json={"reason": "Spam"})
    admin_client.post(f"{API}/admin/users/{mateo}/reactivate").raise_for_status()

    body = admin_client.get(f"{API}/admin/audit-log").json()
    # La CLI que nombró a Ana también deja su entrada.
    assert body["total"] == 4 and body["page"] == 1 and body["page_size"] == 25
    actions = [i["action"] for i in body["items"]]
    assert set(actions) == {"role_change", "revoke_sessions", "suspend", "reactivate"}
    stamps = [i["created_at"] for i in body["items"]]
    assert stamps == sorted(stamps, reverse=True)
    cli_entry = next(i for i in body["items"] if i["actor_email"] == "cli")
    assert cli_entry["actor_id"] is None and cli_entry["target_email"] == ADMIN_EMAIL

    by_target = admin_client.get(f"{API}/admin/audit-log?target_user_id={mateo}").json()
    assert [i["action"] for i in by_target["items"]] == ["reactivate", "suspend"]
    assert by_target["total"] == 2
    by_action = admin_client.get(f"{API}/admin/audit-log?action=suspend").json()
    assert by_action["total"] == 1 and by_action["items"][0]["details"]["reason"] == "Spam"
    by_actor = admin_client.get(f"{API}/admin/audit-log?actor_id={user_id(ADMIN_EMAIL)}").json()
    assert by_actor["total"] == 3
    paged = admin_client.get(f"{API}/admin/audit-log?page_size=1&page=2").json()
    assert len(paged["items"]) == 1 and paged["total"] == 4
    assert admin_client.get(f"{API}/admin/audit-log?action=delete_all").status_code == 422
    assert admin_client.get(f"{API}/admin/audit-log?page_size=101").status_code == 422

    # La suspensión y la revocación cerraron sus sesiones: vuelven a entrar.
    mateo_client, laura_client = logged_in(MATEO), logged_in(LAURA)
    # El afectado borra su cuenta: la entrada queda, sin forma de identificarlo.
    mateo_client.request("DELETE", f"{API}/me", json={"password": PASSWORD}).raise_for_status()
    # Un segundo administrador actúa y luego borra su cuenta: su correo se conserva como autor.
    make_admin(LAURA)
    laura_client.post(f"{API}/admin/users/{user_id(ADMIN_EMAIL)}/password-reset").raise_for_status()
    laura_client.request("DELETE", f"{API}/me", json={"password": PASSWORD}).raise_for_status()

    rows = audit_rows()
    mateo_rows = [r for r in rows if r.action in ("suspend", "reactivate")]
    assert len(mateo_rows) == 2 and all(r.target_user_id is None for r in mateo_rows)
    laura_actions = [r for r in rows if r.actor_email == LAURA]
    assert len(laura_actions) == 1 and laura_actions[0].actor_id is None

    listed = admin_client.get(f"{API}/admin/audit-log?action=suspend").json()["items"][0]
    assert listed["target_user_id"] is None and listed["target_email"] is None
    assert MATEO not in admin_client.get(f"{API}/admin/audit-log").text


# ---------------------------------------------------------------- CLI


def test_cli_grant_and_revoke_admin(
    user_client: TestClient, capsys: pytest.CaptureFixture[str]
) -> None:
    assert cli_main(["grant-admin", "  LAURA@horbit.co "]) == 0
    assert "ahora tiene el rol 'admin'" in capsys.readouterr().out
    assert db_user(LAURA).role == "admin"
    entry = audit_rows()[-1]
    assert entry.actor_email == "cli" and entry.actor_id is None
    assert entry.details == {"from": "user", "to": "admin"}

    assert cli_main(["grant-admin", LAURA]) == 0
    assert "Sin cambios" in capsys.readouterr().out
    assert len(audit_rows()) == 1

    assert cli_main(["revoke-admin", LAURA]) == 0
    assert db_user(LAURA).role == "user"

    assert cli_main(["grant-admin", "nadie@horbit.co"]) == 1
    assert "No existe una cuenta" in capsys.readouterr().err
    with pytest.raises(SystemExit):
        cli_main(["borrar-todo", LAURA])
