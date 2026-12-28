"""calendar.spec.md — AC-CAL-01…06."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from tests.helpers import API, at, create_company, create_entry, create_task, error_code

NOW = datetime(2026, 3, 10, 15, 0, tzinfo=UTC)  # 10:00 en Bogotá


def plan(client: TestClient, title: str, start: str, end: str, **extra: object) -> dict:  # type: ignore[type-arg]
    res = client.post(
        f"{API}/planned-events", json={"title": title, "starts_at": start, "ends_at": end, **extra}
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_crud_planned_events(user_client: TestClient) -> None:  # AC-CAL-01
    company = create_company(user_client)
    event = plan(
        user_client,
        "Edición de video",
        at("2026-03-12", "09:00"),
        at("2026-03-12", "11:00"),
        company_id=company["id"],
    )
    assert event["company"]["id"] == company["id"] and event["task"] is None
    edited = user_client.patch(
        f"{API}/planned-events/{event['id']}",
        json={"title": "Edición v2", "ends_at": at("2026-03-12", "12:00")},
    ).json()
    assert edited["title"] == "Edición v2" and edited["ends_at"].startswith("2026-03-12T17:00")
    invalid = user_client.patch(
        f"{API}/planned-events/{event['id']}", json={"ends_at": at("2026-03-12", "08:00")}
    )
    assert invalid.status_code == 422
    listed = user_client.get(f"{API}/planned-events?from=2026-03-12&to=2026-03-12").json()["items"]
    assert [e["id"] for e in listed] == [event["id"]]
    assert user_client.delete(f"{API}/planned-events/{event['id']}").status_code == 204
    assert (
        user_client.get(f"{API}/planned-events?from=2026-03-12&to=2026-03-12").json()["items"] == []
    )


def test_task_must_belong_to_company(user_client: TestClient) -> None:
    a = create_company(user_client, "A")
    b = create_company(user_client, "B")
    task = create_task(user_client, a["id"])
    res = user_client.post(
        f"{API}/planned-events",
        json={
            "title": "x",
            "starts_at": at("2026-03-12", "09:00"),
            "ends_at": at("2026-03-12", "10:00"),
            "company_id": b["id"],
            "task_id": task["id"],
        },
    )
    assert res.status_code == 422


def test_calendar_returns_both_kinds(user_client: TestClient) -> None:  # AC-CAL-02
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    plan(user_client, "Planificado", at("2026-03-05", "08:00"), at("2026-03-05", "09:00"))
    entry = create_entry(
        user_client, task["id"], at("2026-03-04", "23:00"), at("2026-03-05", "01:00")
    )
    create_entry(
        user_client, task["id"], at("2026-03-07", "09:00"), at("2026-03-07", "10:00")
    )  # fuera
    cal = user_client.get(f"{API}/calendar?from=2026-03-05&to=2026-03-05").json()
    assert [p["title"] for p in cal["planned"]] == ["Planificado"]
    assert [e["id"] for e in cal["entries"]] == [
        entry["id"]
    ]  # se solapa con el día aunque empezó antes
    too_long = user_client.get(f"{API}/calendar?from=2026-01-01&to=2026-06-30")
    assert too_long.status_code == 422


def test_planned_events_never_count(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-CAL-03
    freeze_now(NOW)
    company = create_company(user_client)
    plan(
        user_client,
        "Bloque",
        at("2026-03-09", "09:00"),
        at("2026-03-09", "12:00"),
        company_id=company["id"],
    )
    dash = user_client.get(f"{API}/dashboard").json()
    assert dash["kpis"]["month_seconds"] == 0 and dash["totals"]["amounts"] == []
    report = user_client.get(
        f"{API}/reports?company_id={company['id']}&from=2026-03-01&to=2026-03-31"
    ).json()
    assert report["totals"]["entries_count"] == 0


def test_convert_log_creates_real_entry(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-CAL-04
    freeze_now(NOW)
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    event = plan(
        user_client,
        "Diseño",
        at("2026-03-09", "14:00"),
        at("2026-03-09", "15:30"),
        task_id=task["id"],
    )
    res = user_client.post(f"{API}/planned-events/{event['id']}/convert", json={"mode": "log"})
    assert res.status_code == 201
    body = res.json()
    assert body["entry"]["duration_seconds"] == 5400 and body["entry"]["source"] == "planned"
    assert body["event"]["converted_entry_id"] == body["entry"]["id"]
    again = user_client.post(f"{API}/planned-events/{event['id']}/convert", json={"mode": "log"})
    assert again.status_code == 409

    future = plan(
        user_client,
        "Mañana",
        at("2026-03-11", "09:00"),
        at("2026-03-11", "10:00"),
        task_id=task["id"],
    )
    res = user_client.post(f"{API}/planned-events/{future['id']}/convert", json={"mode": "log"})
    assert res.status_code == 422 and error_code(res) == "entry_in_future"


def test_convert_start_timer_creates_task_from_title(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-CAL-05
    freeze_now(NOW)
    company = create_company(user_client)
    event = plan(
        user_client,
        "Reunión con cliente",
        at("2026-03-10", "10:00"),
        at("2026-03-10", "11:00"),
        company_id=company["id"],
    )
    res = user_client.post(
        f"{API}/planned-events/{event['id']}/convert", json={"mode": "start_timer"}
    )
    assert res.status_code == 201
    body = res.json()
    assert (
        body["entry"]["ended_at"] is None
        and body["entry"]["task"]["title"] == "Reunión con cliente"
    )
    assert body["event"]["task"]["id"] == body["entry"]["task"]["id"]
    assert user_client.get(f"{API}/timer").json()["entry"]["id"] == body["entry"]["id"]
    freeze_now(NOW + timedelta(minutes=50))
    assert user_client.post(f"{API}/timer/stop").json()["duration_seconds"] == 3000


def test_convert_without_task_or_company(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-CAL-06
    freeze_now(NOW)
    event = plan(user_client, "Libre", at("2026-03-09", "09:00"), at("2026-03-09", "10:00"))
    res = user_client.post(f"{API}/planned-events/{event['id']}/convert", json={"mode": "log"})
    assert res.status_code == 422 and error_code(res) == "task_required"
    company = create_company(user_client)
    ok = user_client.post(
        f"{API}/planned-events/{event['id']}/convert",
        json={"mode": "log", "company_id": company["id"]},
    )
    assert ok.status_code == 201 and ok.json()["event"]["company"]["id"] == company["id"]


@pytest.mark.parametrize("mode", ["log", "start_timer"])
def test_task_created_from_planned_block_is_placed_as_medium(  # AC-TASK-11/12
    user_client: TestClient,
    freeze_now,
    mode: str,  # type: ignore[no-untyped-def]
) -> None:
    freeze_now(NOW)
    company = create_company(user_client)
    create_task(user_client, company["id"], "Alta", priority="high")
    create_task(user_client, company["id"], "Baja", priority="low")
    event = plan(
        user_client,
        "Del bloque",
        at("2026-03-09", "09:00"),
        at("2026-03-09", "10:00"),
        company_id=company["id"],
    )
    res = user_client.post(f"{API}/planned-events/{event['id']}/convert", json={"mode": mode})
    assert res.status_code == 201, res.text
    items = user_client.get(f"{API}/tasks").json()["items"]
    assert [t["title"] for t in items] == ["Alta", "Del bloque", "Baja"]
    assert items[1]["priority"] == "medium"
