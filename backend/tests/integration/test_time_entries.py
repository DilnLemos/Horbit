"""time-tracking.spec.md — registros manuales: AC-TIME-02…04, 09, 10."""

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.core.db import SessionLocal
from app.modules.time_entries import service as entry_service
from tests.helpers import API, at, create_company, create_entry, create_task, error_code


@pytest.fixture
def task(user_client: TestClient) -> dict[str, str]:
    return create_task(user_client, create_company(user_client, default_hourly_rate="50000")["id"])


def post_entry(client: TestClient, task_id: str, start: str, end: str, **extra: object):  # type: ignore[no-untyped-def]
    return client.post(
        f"{API}/time-entries",
        json={"task_id": task_id, "started_at": start, "ended_at": end, **extra},
    )


def test_midnight_crossing_entry(
    user_client: TestClient, task: dict[str, str]
) -> None:  # AC-TIME-02
    entry = create_entry(
        user_client, task["id"], at("2026-03-05", "22:00"), at("2026-03-06", "02:00")
    )
    assert entry["duration_seconds"] == 4 * 3600 and entry["amount"] == "200000"
    on_start_day = user_client.get(f"{API}/time-entries?from=2026-03-05&to=2026-03-05").json()[
        "items"
    ]
    on_next_day = user_client.get(f"{API}/time-entries?from=2026-03-06&to=2026-03-06").json()[
        "items"
    ]
    assert [e["id"] for e in on_start_day] == [entry["id"]] and on_next_day == []


def test_seconds_are_preserved(user_client: TestClient, task: dict[str, str]) -> None:
    res = post_entry(
        user_client, task["id"], "2026-03-05T09:00:00.900-05:00", "2026-03-05T09:59:59-05:00"
    )
    assert res.json()["duration_seconds"] == 3599  # microsegundos truncados, segundos intactos
    assert res.json()["amount"] == "49986"  # 50.000 × 3599/3600 = 49.986,11


@pytest.mark.parametrize(
    ("start", "end", "code"),
    [
        (at("2026-03-05", "10:00"), at("2026-03-05", "10:00"), "invalid_time_range"),
        (at("2026-03-05", "10:00"), at("2026-03-05", "09:00"), "invalid_time_range"),
        (at("2026-03-05", "08:00"), at("2026-03-06", "08:01"), "entry_too_long"),
        (at("2030-01-01", "08:00"), at("2030-01-01", "09:00"), "entry_in_future"),
    ],
)
def test_invalid_intervals(
    user_client: TestClient, task: dict[str, str], start: str, end: str, code: str
) -> None:  # AC-TIME-03
    res = post_entry(user_client, task["id"], start, end)
    assert res.status_code == 422 and error_code(res) == code


def test_naive_datetime_rejected(user_client: TestClient, task: dict[str, str]) -> None:
    res = post_entry(user_client, task["id"], "2026-03-05T09:00:00", "2026-03-05T10:00:00")
    assert res.status_code == 422


def test_overlap_is_rejected_but_touching_is_allowed(
    user_client: TestClient, task: dict[str, str]
) -> None:  # AC-TIME-04
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "11:00"))
    overlap = post_entry(
        user_client, task["id"], at("2026-03-05", "10:30"), at("2026-03-05", "12:00")
    )
    assert overlap.status_code == 409 and error_code(overlap) == "time_overlap"
    inside = post_entry(
        user_client, task["id"], at("2026-03-05", "09:30"), at("2026-03-05", "10:00")
    )
    assert inside.status_code == 409
    touching = post_entry(
        user_client, task["id"], at("2026-03-05", "11:00"), at("2026-03-05", "12:00")
    )
    assert touching.status_code == 201


def test_overlap_check_applies_across_tasks(user_client: TestClient, task: dict[str, str]) -> None:
    other = create_task(user_client, task["company"]["id"], "Otra")
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "11:00"))
    res = post_entry(user_client, other["id"], at("2026-03-05", "10:00"), at("2026-03-05", "10:30"))
    assert res.status_code == 409


def test_database_constraint_blocks_overlap_even_if_service_check_is_bypassed(
    user_client: TestClient, task: dict[str, str], monkeypatch: pytest.MonkeyPatch
) -> None:  # AC-TIME-04 (concurrencia)
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "11:00"))
    monkeypatch.setattr(entry_service, "_assert_no_overlap", lambda *a, **k: None)
    res = post_entry(user_client, task["id"], at("2026-03-05", "10:00"), at("2026-03-05", "12:00"))
    assert res.status_code == 409 and error_code(res) == "time_overlap"


def test_database_rejects_two_running_timers() -> None:
    with SessionLocal() as db:
        user_id = db.execute(
            text(
                "INSERT INTO users (id, email, password_hash, full_name, default_hourly_rate, currency,"
                " timezone, preferences) VALUES (gen_random_uuid(), 'x@x.co', 'h', 'X', 0, 'COP',"
                " 'America/Bogota', '{}') RETURNING id"
            )
        ).scalar_one()
        company_id = db.execute(
            text(
                "INSERT INTO companies (id, user_id, name, default_hourly_rate, currency, color, status)"
                " VALUES (gen_random_uuid(), :u, 'C', 0, 'COP', '#7C9CFF', 'active') RETURNING id"
            ),
            {"u": user_id},
        ).scalar_one()
        task_id = db.execute(
            text(
                "INSERT INTO tasks (id, user_id, company_id, title, status) VALUES"
                " (gen_random_uuid(), :u, :c, 'T', 'pending') RETURNING id"
            ),
            {"u": user_id, "c": company_id},
        ).scalar_one()
        insert = text(
            "INSERT INTO time_entries (id, user_id, task_id, started_at, hourly_rate, billable, source)"
            " VALUES (gen_random_uuid(), :u, :t, :s, 0, true, 'timer')"
        )
        db.execute(insert, {"u": user_id, "t": task_id, "s": datetime(2026, 3, 5, 14, tzinfo=UTC)})
        with pytest.raises(IntegrityError):
            db.execute(
                insert, {"u": user_id, "t": task_id, "s": datetime(2026, 3, 6, 14, tzinfo=UTC)}
            )
        db.rollback()


def test_update_entry(user_client: TestClient, task: dict[str, str]) -> None:
    entry = create_entry(
        user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00")
    )
    res = user_client.patch(
        f"{API}/time-entries/{entry['id']}",
        json={"ended_at": at("2026-03-05", "10:30"), "notes": "Ajuste", "hourly_rate": "60000"},
    )
    assert res.status_code == 200
    body = res.json()
    assert (
        body["duration_seconds"] == 5400 and body["amount"] == "90000" and body["notes"] == "Ajuste"
    )
    bad = user_client.patch(
        f"{API}/time-entries/{entry['id']}", json={"ended_at": at("2026-03-05", "08:00")}
    )
    assert bad.status_code == 422
    cleared = user_client.patch(f"{API}/time-entries/{entry['id']}", json={"notes": None}).json()
    assert cleared["notes"] is None


def test_update_cannot_create_overlap(user_client: TestClient, task: dict[str, str]) -> None:
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    second = create_entry(
        user_client, task["id"], at("2026-03-05", "11:00"), at("2026-03-05", "12:00")
    )
    res = user_client.patch(
        f"{API}/time-entries/{second['id']}", json={"started_at": at("2026-03-05", "09:30")}
    )
    assert res.status_code == 409


def test_delete_entry(user_client: TestClient, task: dict[str, str]) -> None:
    entry = create_entry(
        user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00")
    )
    assert user_client.delete(f"{API}/time-entries/{entry['id']}").status_code == 204
    assert user_client.get(f"{API}/time-entries").json()["items"] == []


def test_rate_frozen_per_entry(user_client: TestClient, task: dict[str, str]) -> None:  # AC-TIME-09
    first = create_entry(
        user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00")
    )
    user_client.patch(f"{API}/tasks/{task['id']}", json={"hourly_rate": "90000"})
    user_client.patch(
        f"{API}/companies/{task['company']['id']}", json={"default_hourly_rate": "10000"}
    )
    listed = {e["id"]: e for e in user_client.get(f"{API}/time-entries").json()["items"]}
    assert (
        listed[first["id"]]["hourly_rate"] == "50000.00"
        and listed[first["id"]]["amount"] == "50000"
    )


def test_quote_matches_saved_entry(user_client: TestClient, task: dict[str, str]) -> None:
    payload = {
        "task_id": task["id"],
        "started_at": at("2026-03-05", "09:00"),
        "ended_at": at("2026-03-05", "09:20"),
    }
    quote = user_client.post(f"{API}/time-entries/quote", json=payload).json()
    assert quote == {
        "duration_seconds": 1200,
        "hourly_rate": "50000.00",
        "amount": "16667",
        "currency": "COP",
    }
    saved = create_entry(user_client, task["id"], payload["started_at"], payload["ended_at"])
    assert saved["amount"] == quote["amount"]


def test_usd_company_rounds_to_cents(user_client: TestClient) -> None:
    company = create_company(user_client, "Remote LLC", currency="USD", default_hourly_rate="33.33")
    task = create_task(user_client, company["id"])
    entry = create_entry(
        user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:07")
    )
    assert entry["amount"] == "37.22"
