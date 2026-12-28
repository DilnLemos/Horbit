"""Cronómetro: AC-TIME-05…08 y AC-TIME-14."""

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.main import app
from tests.helpers import API, PASSWORD, create_company, create_task, error_code

T0 = datetime(2026, 3, 5, 14, 0, tzinfo=UTC)  # 09:00 en Bogotá


def test_start_persist_and_stop(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-TIME-05/06
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client, default_hourly_rate="60000")["id"])
    started = user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    assert started.status_code == 201
    assert started.json()["ended_at"] is None and started.json()["amount"] is None
    assert user_client.get(f"{API}/tasks/{task['id']}").json()["status"] == "in_progress"

    # "Recargar la página" o abrir otra pestaña/dispositivo: el cronómetro vive en el servidor.
    another_tab = TestClient(app)
    another_tab.post(f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD})
    state = another_tab.get(f"{API}/timer").json()
    assert state["entry"]["id"] == started.json()["id"]
    assert state["server_time"].startswith("2026-03-05T14:00:00")

    again = user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    assert again.status_code == 409 and error_code(again) == "timer_already_running"

    freeze_now(T0 + timedelta(minutes=45, seconds=30))
    stopped = user_client.post(f"{API}/timer/stop").json()
    assert stopped["duration_seconds"] == 2730 and stopped["amount"] == "45500"  # 60.000 × 0,7583
    assert user_client.get(f"{API}/timer").json()["entry"] is None


def test_stop_with_manual_correction(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-TIME-06
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    freeze_now(T0 + timedelta(hours=3))
    before_start = user_client.post(
        f"{API}/timer/stop", json={"ended_at": "2026-03-05T08:00:00-05:00"}
    )
    assert before_start.status_code == 422
    corrected = user_client.post(
        f"{API}/timer/stop", json={"ended_at": "2026-03-05T10:00:00-05:00"}
    ).json()
    assert corrected["duration_seconds"] == 3600


def test_timer_over_24h_requires_correction(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    freeze_now(T0 + timedelta(hours=30))
    res = user_client.post(f"{API}/timer/stop")
    assert res.status_code == 422 and error_code(res) == "entry_too_long"
    ok = user_client.post(f"{API}/timer/stop", json={"ended_at": "2026-03-05T18:00:00-05:00"})
    assert ok.status_code == 200 and ok.json()["duration_seconds"] == 9 * 3600


def test_stop_in_same_second_is_explained(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    res = user_client.post(f"{API}/timer/stop")
    assert res.status_code == 422 and error_code(res) == "invalid_time_range"


def test_discard(user_client: TestClient) -> None:  # AC-TIME-07
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    assert user_client.post(f"{API}/timer/discard").status_code == 204
    assert user_client.get(f"{API}/time-entries").json()["items"] == []
    assert user_client.post(f"{API}/timer/discard").status_code == 404
    assert user_client.post(f"{API}/timer/stop").status_code == 404


def test_start_creating_a_new_task(user_client: TestClient) -> None:
    company = create_company(user_client)
    res = user_client.post(
        f"{API}/timer/start", json={"company_id": company["id"], "title": "Reunión con cliente"}
    )
    assert res.status_code == 201 and res.json()["task"]["title"] == "Reunión con cliente"
    assert res.json()["task"]["status"] == "in_progress"
    missing = user_client.post(f"{API}/timer/start", json={"company_id": company["id"]})
    assert missing.status_code == 422


def test_running_entry_not_counted(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-TIME-08
    freeze_now(T0)
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    freeze_now(T0 + timedelta(hours=2))
    report = user_client.get(
        f"{API}/reports?company_id={company['id']}&from=2026-03-01&to=2026-03-31"
    ).json()
    assert report["totals"]["entries_count"] == 0 and report["totals"]["amount"] == "0"
    assert user_client.get(f"{API}/tasks/{task['id']}").json()["is_running"] is True
    dash = user_client.get(f"{API}/dashboard").json()
    assert dash["kpis"]["today_seconds"] == 0 and dash["running"]["task"]["id"] == task["id"]


def test_manual_entry_cannot_overlap_running_timer(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    freeze_now(T0 + timedelta(hours=2))
    res = user_client.post(
        f"{API}/time-entries",
        json={
            "task_id": task["id"],
            "started_at": "2026-03-05T09:30:00-05:00",
            "ended_at": "2026-03-05T10:00:00-05:00",
        },
    )
    assert res.status_code == 409 and error_code(res) == "time_overlap"


def reminder_at(client: TestClient) -> datetime | None:
    value = client.get(f"{API}/timer").json()["reminder_at"]
    return None if value is None else datetime.fromisoformat(value)


def test_timer_state_exposes_reminder_at(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-TIME-14
    freeze_now(T0)
    assert reminder_at(user_client) is None
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    assert reminder_at(user_client) == T0 + timedelta(hours=2)
    user_client.patch(f"{API}/me", json={"preferences": {"timer_reminder_minutes": 90}})
    assert reminder_at(user_client) == T0 + timedelta(minutes=90)
    user_client.patch(f"{API}/me", json={"preferences": {"timer_reminder_enabled": False}})
    assert reminder_at(user_client) is None


def test_keep_working_restarts_the_reminder(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-TIME-14
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client)["id"])
    started = user_client.post(f"{API}/timer/start", json={"task_id": task["id"]}).json()
    freeze_now(T0 + timedelta(minutes=125))
    res = user_client.post(f"{API}/timer/continue")
    assert res.status_code == 200, res.text
    state = res.json()
    assert datetime.fromisoformat(state["reminder_at"]) == T0 + timedelta(minutes=245)
    assert state["entry"]["id"] == started["id"]
    assert state["entry"]["started_at"] == started["started_at"]
    assert state["entry"]["ended_at"] is None
    assert reminder_at(user_client) == T0 + timedelta(minutes=245)


def test_keep_working_only_touches_own_running_timer(  # type: ignore[no-untyped-def]  # AC-TIME-14
    user_client: TestClient, other_client: TestClient, freeze_now
) -> None:
    freeze_now(T0)
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    freeze_now(T0 + timedelta(hours=1))
    res = other_client.post(f"{API}/timer/continue")
    assert res.status_code == 404 and error_code(res) == "no_running_timer"
    assert reminder_at(user_client) == T0 + timedelta(hours=2)
    user_client.post(f"{API}/timer/stop")
    res = user_client.post(f"{API}/timer/continue")
    assert res.status_code == 404 and error_code(res) == "no_running_timer"


def test_task_created_from_timer_is_medium_priority(user_client: TestClient) -> None:
    # AC-TASK-11/12
    company = create_company(user_client)["id"]
    create_task(user_client, company, "Alta", priority="high")
    create_task(user_client, company, "Baja", priority="low")
    started = user_client.post(
        f"{API}/timer/start", json={"company_id": company, "title": "Desde el cronómetro"}
    )
    assert started.status_code == 201, started.text
    task = user_client.get(f"{API}/tasks/{started.json()['task']['id']}").json()
    assert task.get("priority") == "medium"
    listed = user_client.get(f"{API}/tasks").json()["items"]
    assert [t["title"] for t in listed] == ["Alta", "Desde el cronómetro", "Baja"]
