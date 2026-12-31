"""Seguridad: rutas protegidas, aislamiento entre usuarios, manipulación de IDs y CSRF.

AC-AUTH-08, AC-AUTH-14, AC-AUTH-20, AC-COMP-07, AC-TASK-02, AC-TIME-11, AC-CAL-07, AC-REP-06,
AC-REP-12.
"""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.db import engine
from tests.helpers import API, at, create_company, create_entry, create_task, error_code

PROTECTED = [
    ("GET", "/auth/me"),
    ("POST", "/auth/password/change"),
    ("POST", "/auth/email/resend"),
    ("PATCH", "/me"),
    ("GET", "/companies"),
    ("POST", "/companies"),
    ("GET", f"/companies/{uuid.uuid4()}"),
    ("PATCH", f"/companies/{uuid.uuid4()}"),
    ("POST", f"/companies/{uuid.uuid4()}/archive"),
    ("POST", f"/companies/{uuid.uuid4()}/restore"),
    ("DELETE", f"/companies/{uuid.uuid4()}"),
    ("GET", "/tasks"),
    ("POST", "/tasks"),
    ("GET", f"/tasks/{uuid.uuid4()}"),
    ("PATCH", f"/tasks/{uuid.uuid4()}"),
    ("DELETE", f"/tasks/{uuid.uuid4()}"),
    ("POST", f"/tasks/{uuid.uuid4()}/move"),  # AC-TASK-13
    ("GET", "/time-entries"),
    ("POST", "/time-entries"),
    ("POST", "/time-entries/quote"),
    ("PATCH", f"/time-entries/{uuid.uuid4()}"),
    ("DELETE", f"/time-entries/{uuid.uuid4()}"),
    ("GET", "/timer"),
    ("POST", "/timer/start"),
    ("POST", "/timer/stop"),
    ("POST", "/timer/discard"),
    ("POST", "/timer/continue"),  # AC-TIME-14
    ("GET", "/planned-events?from=2026-03-01&to=2026-03-31"),
    ("POST", "/planned-events"),
    ("PATCH", f"/planned-events/{uuid.uuid4()}"),
    ("DELETE", f"/planned-events/{uuid.uuid4()}"),
    ("POST", f"/planned-events/{uuid.uuid4()}/convert"),
    ("GET", "/calendar?from=2026-03-01&to=2026-03-31"),
    ("GET", "/dashboard"),
    ("GET", f"/reports?company_id={uuid.uuid4()}&from=2026-03-01&to=2026-03-31"),
    ("GET", f"/reports/pdf?company_id={uuid.uuid4()}&from=2026-03-01&to=2026-03-31"),
    ("POST", "/reports/shares"),  # AC-REP-12
    ("GET", f"/reports/shares?company_id={uuid.uuid4()}"),
    ("DELETE", f"/reports/shares/{uuid.uuid4()}"),
    ("POST", "/feedback"),  # AC-FEED-04
]


@pytest.mark.parametrize(("method", "path"), PROTECTED)
def test_every_endpoint_requires_session(
    client: TestClient, method: str, path: str
) -> None:  # AC-AUTH-08
    res = client.request(method, f"{API}{path}", json={})
    assert res.status_code == 401, f"{method} {path} → {res.status_code}"
    assert error_code(res) == "not_authenticated"


def test_forged_cookie_is_rejected(client: TestClient) -> None:
    client.cookies.set("horbit_session", "token-inventado")
    assert client.get(f"{API}/auth/me").status_code == 401


def test_foreign_origin_is_blocked(user_client: TestClient) -> None:  # AC-AUTH-14
    res = user_client.post(
        f"{API}/companies", json={"name": "CSRF"}, headers={"Origin": "https://evil.example"}
    )
    assert res.status_code == 403 and error_code(res) == "forbidden_origin"
    ok = user_client.post(
        f"{API}/companies", json={"name": "Legítima"}, headers={"Origin": "http://localhost:4321"}
    )
    assert ok.status_code == 201


def test_security_headers(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "DENY"


@pytest.fixture
def victim(user_client: TestClient) -> dict[str, str]:
    """Datos de Laura que Mateo intentará leer o modificar."""
    company = create_company(user_client, "Cliente secreto")
    task = create_task(user_client, company["id"], "Proyecto confidencial")
    entry = create_entry(
        user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "11:00")
    )
    event = user_client.post(
        f"{API}/planned-events",
        json={
            "title": "Reunión",
            "starts_at": at("2026-03-06", "09:00"),
            "ends_at": at("2026-03-06", "10:00"),
        },
    ).json()
    return {
        "company": company["id"],
        "task": task["id"],
        "entry": entry["id"],
        "event": event["id"],
    }


def test_cross_user_access_returns_404(
    user_client: TestClient, other_client: TestClient, victim: dict[str, str]
) -> None:  # AC-COMP-07, AC-TIME-11, AC-CAL-07, AC-REP-06
    c, t, e, ev = victim["company"], victim["task"], victim["entry"], victim["event"]
    share_body = {
        "company_id": c,
        "from": "2026-03-01",
        "to": "2026-03-31",
        "expires_in_minutes": 1440,
    }
    share = user_client.post(f"{API}/reports/shares", json=share_body)  # AC-REP-12
    assert share.status_code == 201, share.text
    attempts = [
        ("GET", f"/companies/{c}", None),
        ("PATCH", f"/companies/{c}", {"name": "Robada"}),
        ("POST", f"/companies/{c}/archive", None),
        ("DELETE", f"/companies/{c}?confirm=Cliente secreto", None),
        ("GET", f"/tasks/{t}", None),
        ("PATCH", f"/tasks/{t}", {"title": "x"}),
        ("DELETE", f"/tasks/{t}", None),
        ("PATCH", f"/time-entries/{e}", {"notes": "x"}),
        ("DELETE", f"/time-entries/{e}", None),
        ("PATCH", f"/planned-events/{ev}", {"title": "x"}),
        ("DELETE", f"/planned-events/{ev}", None),
        ("POST", f"/planned-events/{ev}/convert", {"mode": "log"}),
        ("GET", f"/reports?company_id={c}&from=2026-03-01&to=2026-03-31", None),
        ("GET", f"/reports/pdf?company_id={c}&from=2026-03-01&to=2026-03-31", None),
        ("POST", "/reports/shares", share_body),
        ("GET", f"/reports/shares?company_id={c}", None),
        ("DELETE", f"/reports/shares/{share.json()['id']}", None),
    ]
    for method, path, body in attempts:
        res = other_client.request(method, f"{API}{path}", json=body)
        assert res.status_code == 404, f"{method} {path} → {res.status_code}"

    # Referencias cruzadas dentro de cuerpos válidos
    mine = create_company(other_client, "Mía")
    my_task = create_task(other_client, mine["id"])
    cross = [
        ("POST", "/tasks", {"company_id": c, "title": "Intrusa"}),
        ("PATCH", f"/tasks/{my_task['id']}", {"company_id": c}),
        (
            "POST",
            "/time-entries",
            {
                "task_id": t,
                "started_at": at("2026-03-07", "09:00"),
                "ended_at": at("2026-03-07", "10:00"),
            },
        ),
        (
            "POST",
            "/time-entries/quote",
            {
                "task_id": t,
                "started_at": at("2026-03-07", "09:00"),
                "ended_at": at("2026-03-07", "10:00"),
            },
        ),
        ("POST", "/timer/start", {"task_id": t}),
        ("POST", "/timer/start", {"company_id": c, "title": "Intrusa"}),
        (
            "POST",
            "/planned-events",
            {
                "title": "x",
                "starts_at": at("2026-03-07", "09:00"),
                "ends_at": at("2026-03-07", "10:00"),
                "task_id": t,
            },
        ),
        (
            "POST",
            "/planned-events",
            {
                "title": "x",
                "starts_at": at("2026-03-07", "09:00"),
                "ends_at": at("2026-03-07", "10:00"),
                "company_id": c,
            },
        ),
    ]
    for method, path, body in cross:
        res = other_client.request(method, f"{API}{path}", json=body)
        assert res.status_code == 404, f"{method} {path} → {res.status_code}: {res.text}"

    # Nada de lo de Laura aparece en los listados de Mateo
    assert [x["name"] for x in other_client.get(f"{API}/companies?status=all").json()["items"]] == [
        "Mía"
    ]
    assert other_client.get(f"{API}/time-entries").json()["items"] == []
    cal = other_client.get(f"{API}/calendar?from=2026-03-01&to=2026-03-31").json()
    assert cal == {"planned": [], "entries": []}

    # Y los datos de Laura siguen intactos
    listed = user_client.get(f"{API}/reports/shares?company_id={c}").json()["items"]
    assert [x["id"] for x in listed] == [share.json()["id"]]
    assert user_client.get(f"{API}/companies/{c}").json()["name"] == "Cliente secreto"
    assert user_client.get(f"{API}/tasks/{t}").json()["title"] == "Proyecto confidencial"


def test_user_id_cannot_be_injected(user_client: TestClient) -> None:
    res = user_client.post(f"{API}/companies", json={"name": "X", "user_id": str(uuid.uuid4())})
    assert res.status_code == 422  # campos desconocidos prohibidos


def test_malformed_ids_are_rejected(user_client: TestClient) -> None:
    assert user_client.get(f"{API}/tasks/no-es-un-uuid").status_code == 422


def test_cannot_move_across_users(user_client: TestClient, other_client: TestClient) -> None:
    # AC-TASK-13, E8
    laura = create_company(user_client, "De Laura")["id"]
    a = create_task(user_client, laura, "A")["id"]
    b = create_task(user_client, laura, "B")["id"]
    mine = create_task(other_client, create_company(other_client, "Mía")["id"], "Mía")["id"]
    ok = user_client.post(f"{API}/tasks/{b}/move", json={"target_id": a, "side": "before"})
    assert ok.status_code == 204, ok.text

    for task_id, target_id in ((a, b), (mine, a), (a, mine)):
        res = other_client.post(
            f"{API}/tasks/{task_id}/move", json={"target_id": target_id, "side": "before"}
        )
        assert res.status_code == 404 and error_code(res) == "not_found", res.text
    listed = user_client.get(f"{API}/tasks").json()["items"]
    assert [t["title"] for t in listed] == ["B", "A"]


def test_task_order_is_computed_per_account(
    user_client: TestClient, other_client: TestClient
) -> None:  # AC-TASK-12/13
    # Una sola ajena media en el puesto 1: si contara, las de Laura se colocarían junto a ella.
    theirs = create_company(other_client, "Mía")["id"]
    create_task(other_client, theirs, "Ajena")
    mine = create_company(user_client, "De Laura")["id"]

    def positions() -> list[tuple[str, int]]:
        query = text("SELECT title, position FROM tasks WHERE title = 'Ajena'")
        with engine.connect() as conn:
            return [(row.title, row.position) for row in conn.execute(query)]

    for title in ("A1", "A2", "A3"):
        create_task(user_client, mine, title, priority="high")
    low = create_task(user_client, mine, "B", priority="low")["id"]
    create_task(user_client, mine, "M")
    listed = user_client.get(f"{API}/tasks").json()["items"]
    assert [t["title"] for t in listed] == ["A1", "A2", "A3", "M", "B"]
    top = user_client.post(
        f"{API}/tasks/{low}/move", json={"target_id": listed[0]["id"], "side": "before"}
    )
    assert top.status_code == 204, top.text
    assert positions() == [("Ajena", 1)]  # y no desplaza nada ajeno
