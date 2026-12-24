"""reports.spec.md — AC-REP-08…12: enlace temporal de solo lectura (F1-21, entrega 2)."""

import uuid
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core import clock
from app.core.db import engine
from app.core.security import hash_token
from app.main import app
from app.modules.reports import shares
from app.modules.reports.schemas import SharedReportOut
from app.modules.reports.shares import purge_expired
from tests.helpers import API, PASSWORD, at, create_company, create_entry, create_task, error_code

URL_PREFIX = "http://localhost:4321/reporte#"  # FRONTEND_URL de conftest
MARCH = {"from": "2026-03-01", "to": "2026-03-31"}

# Lista cerrada de «Contenido visible» (reports.spec.md): rutas de todas las claves de la respuesta.
PUBLIC_PATHS = {
    "professional_name",
    "company_name",
    "period",
    "period.from",
    "period.to",
    "currency",
    "timezone",
    "time_format",
    "generated_at",
    "expires_at",
    "entries",
    "entries[].date",
    "entries[].task_title",
    "entries[].task_description",
    "entries[].started_at",
    "entries[].ended_at",
    "entries[].duration_seconds",
    "entries[].hourly_rate",
    "entries[].amount",
    "tasks",
    "tasks[].title",
    "tasks[].entries_count",
    "tasks[].duration_seconds",
    "tasks[].rates",
    "tasks[].amount",
    "totals",
    "totals.tasks_count",
    "totals.entries_count",
    "totals.duration_seconds",
    "totals.amount",
}


def key_paths(value: Any, prefix: str = "") -> set[str]:
    paths: set[str] = set()
    if isinstance(value, dict):
        for key, child in value.items():
            path = f"{prefix}.{key}" if prefix else key
            paths |= {path} | key_paths(child, path)
    elif isinstance(value, list):
        for child in value:
            paths |= key_paths(child, f"{prefix}[]")
    return paths


def seed(client: TestClient) -> dict[str, str]:
    """Dos registros a $ 50.000/h: 2 h ($ 100.000) y 1 h 30 min ($ 75.000) → $ 175.000."""
    company = create_company(client, "Estudio Norte")
    task = create_task(client, company["id"], "Rediseño", description="Página de reservas")
    first = create_entry(client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "11:00"))
    second = create_entry(client, task["id"], at("2026-03-06", "14:00"), at("2026-03-06", "15:30"))
    return {
        "company": company["id"],
        "task": task["id"],
        "first": first["id"],
        "second": second["id"],
    }


def post_share(client: TestClient, company_id: str, minutes: Any = 1440, **period: str) -> Any:
    body = {"company_id": company_id, **MARCH, "expires_in_minutes": minutes, **period}
    return client.post(f"{API}/reports/shares", json=body)


def create_share(client: TestClient, company_id: str, minutes: int = 1440) -> dict[str, Any]:
    res = post_share(client, company_id, minutes)
    assert res.status_code == 201, res.text
    return res.json()


def token_of(share: dict[str, Any]) -> str:
    assert share["url"].startswith(URL_PREFIX), share["url"]
    return share["url"].removeprefix(URL_PREFIX)


def open_share(token: str, client: TestClient | None = None) -> Any:
    return (client or TestClient(app)).post(f"{API}/shared-reports/open", json={"token": token})


def list_shares(client: TestClient, company_id: str) -> list[dict[str, Any]]:
    res = client.get(f"{API}/reports/shares", params={"company_id": company_id})
    assert res.status_code == 200, res.text
    return res.json()["items"]


def stored_shares() -> int:
    with engine.connect() as conn:
        return conn.execute(text("SELECT count(*) FROM report_shares")).scalar_one()


def assert_unavailable(res: Any) -> None:
    assert res.status_code == 404, res.text
    assert error_code(res) == "share_unavailable"


Freeze = Callable[[datetime], None]


@pytest.fixture
def start(freeze_now: Freeze) -> datetime:
    """Reloj fijado en el instante real de la prueba: las sesiones ya creadas siguen vigentes."""
    instant = clock.now()
    freeze_now(instant)
    return instant


# ---------- AC-REP-08: vencimiento, validación y límite ----------


@pytest.mark.parametrize("minutes", [30, 60, 720, 1440])
def test_share_opens_until_the_exact_expiry_instant(
    user_client: TestClient, freeze_now: Freeze, start: datetime, minutes: int
) -> None:  # AC-REP-08
    company = seed(user_client)["company"]
    share = create_share(user_client, company, minutes)
    expires = start + timedelta(minutes=minutes)

    assert set(share) == {"id", "period", "created_at", "expires_at", "url"}
    assert share["period"] == MARCH
    assert datetime.fromisoformat(share["expires_at"]) == expires
    token = token_of(share)
    assert len(token) == 43  # 256 bits en base64url

    freeze_now(expires - timedelta(seconds=1))
    opened = open_share(token)
    assert opened.status_code == 200, opened.text
    assert datetime.fromisoformat(opened.json()["expires_at"]) == expires

    freeze_now(expires)
    assert_unavailable(open_share(token))


@pytest.mark.parametrize("minutes", [None, 0, -30, 29, 31, 120, 10080])
def test_other_expirations_are_rejected(user_client: TestClient, minutes: int | None) -> None:
    company = seed(user_client)["company"]
    res = post_share(user_client, company, minutes)  # AC-REP-08
    assert res.status_code == 422, res.text
    assert error_code(res) == "validation_error"
    assert list_shares(user_client, company) == []


@pytest.mark.parametrize(
    "period",
    [
        {"from": "2026-03-31", "to": "2026-03-01"},
        {"from": "2025-01-01", "to": "2026-03-31"},
        {"from": "marzo"},
    ],
)
def test_invalid_period_is_rejected(user_client: TestClient, period: dict[str, str]) -> None:
    company = seed(user_client)["company"]
    res = post_share(user_client, company, **period)  # AC-REP-08
    assert res.status_code == 422, res.text
    assert error_code(res) == "validation_error"
    assert stored_shares() == 0


def test_ten_shares_per_day_and_account(
    user_client: TestClient, other_client: TestClient, freeze_now: Freeze, start: datetime
) -> None:  # AC-REP-08
    company = seed(user_client)["company"]
    theirs = create_company(other_client, "Otra")["id"]
    # Lo que no crea nada (422, empresa ajena) no gasta cupo.
    for _ in range(11):
        assert post_share(user_client, company, 120).status_code == 422
        assert post_share(user_client, theirs).status_code == 404
    for _ in range(10):
        create_share(user_client, company)

    blocked = post_share(user_client, company)
    assert blocked.status_code == 429 and error_code(blocked) == "rate_limited"
    assert stored_shares() == 10
    create_share(other_client, theirs)  # el cupo es por cuenta

    freeze_now(start + timedelta(hours=23, minutes=59))
    assert post_share(user_client, company).status_code == 429
    freeze_now(start + timedelta(hours=24, seconds=1))
    create_share(user_client, company)


# ---------- AC-REP-09: copia fija ----------


def test_share_is_a_fixed_copy_of_the_report(
    user_client: TestClient, freeze_now: Freeze, start: datetime
) -> None:  # AC-REP-09
    ids = seed(user_client)
    report = user_client.get(
        f"{API}/reports", params={"company_id": ids["company"], **MARCH}
    ).json()
    token = token_of(create_share(user_client, ids["company"]))
    before = open_share(token).json()

    assert before["professional_name"] == "Laura Gómez"
    assert before["company_name"] == "Estudio Norte"
    assert before["period"] == MARCH
    assert (before["currency"], before["timezone"], before["time_format"]) == (
        "COP",
        "America/Bogota",
        "24h",
    )
    assert datetime.fromisoformat(before["generated_at"]) == start
    assert before["totals"] == report["totals"]
    assert before["totals"]["amount"] == "175000"
    assert [(e["date"], e["duration_seconds"], e["amount"]) for e in before["entries"]] == [
        ("2026-03-05", 7200, "100000"),
        ("2026-03-06", 5400, "75000"),
    ]
    for field in ("entries", "tasks"):
        assert before[field] == [
            {key: row[key] for key in before[field][0]} for row in report[field]
        ]

    for method, path, body in (
        (
            "PATCH",
            f"/time-entries/{ids['first']}",
            {"ended_at": at("2026-03-05", "10:00")},
        ),
        ("DELETE", f"/time-entries/{ids['second']}", None),
        ("PATCH", f"/tasks/{ids['task']}", {"title": "Otro título", "description": "Otra"}),
        ("PATCH", f"/companies/{ids['company']}", {"name": "Estudio Sur"}),
        ("PATCH", "/me", {"full_name": "Laura G."}),
    ):
        res = user_client.request(method, f"{API}{path}", json=body)
        assert res.status_code in (200, 204), res.text
    freeze_now(start + timedelta(hours=2))

    assert open_share(token).json() == before

    fresh = open_share(token_of(create_share(user_client, ids["company"]))).json()
    assert fresh["company_name"] == "Estudio Sur"
    assert [e["duration_seconds"] for e in fresh["entries"]] == [3600]
    assert fresh["totals"]["amount"] == "50000"


# ---------- AC-REP-10: un solo «no disponible» ----------


def test_every_unavailable_share_answers_the_same(
    user_client: TestClient,
    other_client: TestClient,
    admin_client: TestClient,
    freeze_now: Freeze,
    start: datetime,
) -> None:  # AC-REP-10
    company = seed(user_client)["company"]
    live = token_of(create_share(user_client, company))
    expired = token_of(create_share(user_client, company, 30))
    revoked_share = create_share(user_client, company)
    revoked = token_of(revoked_share)
    doomed = create_company(user_client, "Se va")["id"]
    of_deleted_company = token_of(create_share(user_client, doomed))
    theirs = create_company(other_client, "De Mateo")["id"]
    of_deleted_account = token_of(create_share(other_client, theirs))
    for token in (live, expired, revoked, of_deleted_company, of_deleted_account):
        assert open_share(token).status_code == 200

    assert user_client.delete(f"{API}/reports/shares/{revoked_share['id']}").status_code == 204
    deleted = user_client.delete(f"{API}/companies/{doomed}", params={"confirm": "Se va"})
    assert deleted.status_code == 204, deleted.text
    gone = other_client.request("DELETE", f"{API}/me", json={"password": PASSWORD})
    assert gone.status_code == 204, gone.text
    freeze_now(start + timedelta(minutes=31))

    responses = [
        open_share(token)
        for token in ("x" * 43, expired, revoked, of_deleted_company, of_deleted_account)
    ]
    laura = user_client.get(f"{API}/auth/me").json()["id"]
    suspended = admin_client.post(f"{API}/admin/users/{laura}/suspend", json={"reason": "Pruebas"})
    assert suspended.status_code == 200, suspended.text
    responses.append(open_share(live))

    for res in responses:
        assert_unavailable(res)
    assert len(responses) == 6
    assert len({res.content for res in responses}) == 1

    # S6: reactivada antes del vencimiento, el enlace vuelve a abrir.
    assert admin_client.post(f"{API}/admin/users/{laura}/reactivate").status_code == 200
    assert open_share(live).status_code == 200


def test_live_share_opens_without_session_and_with_another_one(
    client: TestClient, user_client: TestClient, other_client: TestClient
) -> None:  # AC-REP-10
    company = seed(user_client)["company"]
    archived = user_client.post(f"{API}/companies/{company}/archive")
    assert archived.status_code == 200, archived.text
    token = token_of(create_share(user_client, company))  # S5: empresa archivada

    anonymous = open_share(token, client)
    foreign = open_share(token, other_client)

    assert anonymous.status_code == 200, anonymous.text
    assert foreign.status_code == 200
    assert anonymous.json() == foreign.json()


def test_oversized_token_is_rejected(client: TestClient) -> None:  # AC-REP-10
    res = open_share("x" * 201, client)
    assert res.status_code == 422 and error_code(res) == "validation_error"


# ---------- AC-REP-11: nada más que lo visible ----------


def test_public_response_has_only_the_visible_fields(
    user_client: TestClient,
) -> None:  # AC-REP-11
    user_client.patch(f"{API}/me", json={"document_id": "52.123.456"})
    company = create_company(
        user_client,
        "Estudio Norte",
        tax_id="900.482.117-3",
        email="pagos@estudionorte.co",
        description="Cliente difícil con la cartera",
    )
    task = create_task(user_client, company["id"], "Rediseño", description="D" * 400)
    entry = create_entry(
        user_client,
        task["id"],
        at("2026-03-05", "09:00"),
        at("2026-03-05", "11:00"),
        notes="Nota privada sobre el jefe",
    )
    share = create_share(user_client, company["id"])

    res = open_share(token_of(share))

    assert res.status_code == 200, res.text
    body = res.json()
    assert key_paths(body) == PUBLIC_PATHS
    assert body["tasks"][0]["rates"] == ["50000.00"]
    assert body["entries"][0]["task_description"] == "D" * 400  # S2: completa en el enlace
    me = user_client.get(f"{API}/auth/me").json()
    for private in (
        "52.123.456",
        "laura@horbit.co",
        "900.482.117-3",
        "pagos@estudionorte.co",
        "Cliente difícil",
        "Nota privada",
        me["id"],
        company["id"],
        task["id"],
        entry["id"],
        share["id"],
    ):
        assert private not in res.text, private


def test_token_is_never_stored_nor_listed(user_client: TestClient) -> None:  # AC-REP-11
    company = seed(user_client)["company"]
    share = create_share(user_client, company)
    token = token_of(share)

    with engine.connect() as conn:
        columns = conn.execute(
            text(
                "SELECT table_name, column_name FROM information_schema.columns "
                "WHERE table_schema = 'public'"
            )
        ).all()
        assert ("report_shares", "token_hash") in {tuple(c) for c in columns}
        leaks = [
            (table, column)
            for table, column in columns
            if conn.execute(
                text(
                    f'SELECT count(*) FROM "{table}" '  # noqa: S608
                    f'WHERE position(:t in "{column}"::text) > 0'
                ),
                {"t": token},
            ).scalar_one()
        ]
        stored = conn.execute(text("SELECT token_hash FROM report_shares")).scalar_one()
    assert leaks == []
    assert stored == hash_token(token)

    listed = user_client.get(f"{API}/reports/shares", params={"company_id": company})
    assert token not in listed.text and stored not in listed.text


# ---------- AC-REP-12: cada cuenta, solo sus enlaces ----------


def test_list_brings_only_live_shares_of_that_company(
    user_client: TestClient, other_client: TestClient, freeze_now: Freeze, start: datetime
) -> None:  # AC-REP-12
    company = seed(user_client)["company"]
    elsewhere = create_company(user_client, "Otra mía")["id"]
    create_share(user_client, company, 30)  # vencerá
    create_share(user_client, elsewhere)
    revoked = create_share(user_client, company)
    kept = create_share(user_client, company, 720)
    assert user_client.delete(f"{API}/reports/shares/{revoked['id']}").status_code == 204
    # Estado imposible por API: un enlace de otra cuenta sobre mi empresa no debe salir.
    foreign = create_share(user_client, company)
    mateo = other_client.get(f"{API}/auth/me").json()["id"]
    with engine.begin() as conn:
        conn.execute(
            text("UPDATE report_shares SET user_id = :u WHERE id = :id"),
            {"u": mateo, "id": foreign["id"]},
        )
    freeze_now(start + timedelta(minutes=30))

    [item] = list_shares(user_client, company)

    assert item == {
        "id": kept["id"],
        "period": MARCH,
        "created_at": kept["created_at"],
        "expires_at": kept["expires_at"],
    }


def test_revoking_and_expired_shares_are_removed_from_the_database(
    user_client: TestClient, other_client: TestClient, freeze_now: Freeze, start: datetime
) -> None:  # AC-REP-12 y retención (reports.spec.md)
    company = seed(user_client)["company"]
    share = create_share(user_client, company)
    assert user_client.delete(f"{API}/reports/shares/{share['id']}").status_code == 204
    assert stored_shares() == 0
    again = user_client.delete(f"{API}/reports/shares/{share['id']}")
    assert again.status_code == 404 and error_code(again) == "not_found"

    # Lo vencido se borra solo, de cualquier cuenta y en el instante exacto; lo vigente queda.
    create_share(user_client, company, 30)
    create_share(other_client, create_company(other_client, "De Mateo")["id"], 30)
    kept = create_share(user_client, company, 60)
    expiry = start + timedelta(minutes=30)
    freeze_now(expiry - timedelta(seconds=1))
    assert purge_expired() == expiry
    assert stored_shares() == 3
    freeze_now(expiry)
    assert purge_expired() == start + timedelta(hours=1)
    assert [s["id"] for s in list_shares(user_client, company)] == [kept["id"]]
    assert stored_shares() == 1
    freeze_now(start + timedelta(hours=1))
    assert purge_expired() is None
    assert stored_shares() == 0


def test_other_account_cannot_reach_my_shares(
    user_client: TestClient, other_client: TestClient
) -> None:  # AC-REP-12
    company = seed(user_client)["company"]
    share = create_share(user_client, company)

    for res in (
        post_share(other_client, company),
        other_client.get(f"{API}/reports/shares", params={"company_id": company}),
        other_client.delete(f"{API}/reports/shares/{share['id']}"),
        other_client.delete(f"{API}/reports/shares/{uuid.uuid4()}"),
    ):
        assert res.status_code == 404, f"{res.request.method} → {res.status_code}"
        assert error_code(res) == "not_found"

    assert stored_shares() == 1
    assert [s["id"] for s in list_shares(user_client, company)] == [share["id"]]
    assert open_share(token_of(share)).status_code == 200


def test_deleting_company_removes_its_shares(user_client: TestClient) -> None:  # AC-REP-12
    company = seed(user_client)["company"]
    keep = create_company(user_client, "Se queda")["id"]
    create_share(user_client, company)
    create_share(user_client, keep)

    res = user_client.delete(f"{API}/companies/{company}", params={"confirm": "Estudio Norte"})

    assert res.status_code == 204, res.text
    assert stored_shares() == 1


# ---------- Regresiones de la revisión ----------


def test_database_failure_does_not_leak_parameters(
    user_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:  # AC-REP-11
    company = seed(user_client)["company"]
    token = "t" * 43
    monkeypatch.setattr(shares, "new_token", lambda: token)
    with engine.begin() as conn:
        conn.execute(
            text(
                "CREATE FUNCTION fail_share() RETURNS trigger LANGUAGE plpgsql AS "
                "$$ BEGIN RAISE EXCEPTION 'fallo forzado'; END $$"
            )
        )
        conn.execute(
            text(
                "CREATE TRIGGER fail_share BEFORE INSERT ON report_shares "
                "FOR EACH ROW EXECUTE FUNCTION fail_share()"
            )
        )
    try:
        with pytest.raises(DBAPIError) as failure:
            post_share(user_client, company)
    finally:
        with engine.begin() as conn:
            conn.execute(text("DROP FUNCTION fail_share() CASCADE"))

    message = str(failure.value)
    assert "fallo forzado" in message
    assert "Laura" not in message
    assert hash_token(token) not in message


def test_company_deleted_while_creating_gives_not_found(
    user_client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:  # AC-REP-12
    company = seed(user_client)["company"]
    new_token = shares.new_token

    def delete_company_then_token() -> str:  # corre entre build_report y el guardado
        with engine.begin() as conn:
            conn.execute(text("DELETE FROM companies WHERE id = :id"), {"id": company})
        return new_token()

    monkeypatch.setattr(shares, "new_token", delete_company_then_token)

    res = post_share(user_client, company)

    assert res.status_code == 404, res.text
    assert error_code(res) == "not_found"
    assert stored_shares() == 0


def test_invalid_snapshot_error_hides_its_content() -> None:  # AC-REP-11
    with pytest.raises(ValidationError) as failure:
        SharedReportOut.model_validate(
            {"professional_name": "Laura Gómez", "entries": [{"task_title": ["Rediseño"]}]}
        )

    message = str(failure.value)
    assert "Laura" not in message and "Rediseño" not in message
