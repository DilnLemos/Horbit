"""tasks.spec.md — AC-TASK-01…09."""

from fastapi.testclient import TestClient

from tests.helpers import API, at, create_company, create_entry, create_task, error_code


def test_create_task_defaults(user_client: TestClient) -> None:  # AC-TASK-01
    company = create_company(user_client, default_hourly_rate="45000")
    task = create_task(user_client, company["id"], "Identidad visual", description="Logo y manual")
    assert task["status"] == "pending" and task["hourly_rate"] is None
    assert task["effective_hourly_rate"] == "45000.00"
    assert task["tracked_seconds"] == 0 and task["amount"] == "0" and task["entries_count"] == 0
    assert task["company"]["id"] == company["id"]


def test_create_with_initial_entry_is_atomic(user_client: TestClient) -> None:  # AC-TASK-03
    company = create_company(user_client)
    ok = user_client.post(
        f"{API}/tasks",
        json={
            "company_id": company["id"],
            "title": "Landing page",
            "initial_entry": {
                "started_at": at("2026-03-05", "14:00"),
                "ended_at": at("2026-03-05", "15:30"),
            },
        },
    )
    assert ok.status_code == 201
    assert ok.json()["tracked_seconds"] == 5400 and ok.json()["amount"] == "75000"

    bad = user_client.post(
        f"{API}/tasks",
        json={
            "company_id": company["id"],
            "title": "No debe existir",
            "initial_entry": {
                "started_at": at("2026-03-05", "15:00"),
                "ended_at": at("2026-03-05", "16:00"),
            },
        },
    )
    assert bad.status_code == 409 and error_code(bad) == "time_overlap"
    titles = [t["title"] for t in user_client.get(f"{API}/tasks").json()["items"]]
    assert titles == ["Landing page"]


def test_status_lifecycle_timestamps(user_client: TestClient) -> None:  # AC-TASK-04
    task = create_task(user_client, create_company(user_client)["id"])
    delivered = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "delivered"}).json()
    assert delivered["status"] == "delivered"
    assert delivered["delivered_at"] is not None and delivered["completed_at"] is not None
    reopened = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "in_progress"}).json()
    assert reopened["delivered_at"] is None and reopened["completed_at"] is None
    bad = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "archivada"})
    assert bad.status_code == 422


def test_totals_count_only_finished_billable_entries(
    user_client: TestClient,
) -> None:  # AC-TASK-05, AC-TIME-10
    task = create_task(user_client, create_company(user_client)["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    create_entry(user_client, task["id"], at("2026-03-05", "11:00"), at("2026-03-05", "11:20"))
    create_entry(
        user_client,
        task["id"],
        at("2026-03-05", "12:00"),
        at("2026-03-05", "13:00"),
        billable=False,
    )
    body = user_client.get(f"{API}/tasks/{task['id']}").json()
    assert body["tracked_seconds"] == 4800  # 1 h + 20 min (sin la no facturable)
    assert body["amount"] == str(50000 + 16667)
    assert body["entries_count"] == 3
    assert body["first_started_at"].startswith("2026-03-05T14:00")
    assert body["last_ended_at"].startswith("2026-03-05T18:00")


def test_task_rate_override_and_explicit_rerate(user_client: TestClient) -> None:  # AC-TASK-06
    task = create_task(user_client, create_company(user_client, default_hourly_rate="50000")["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    changed = user_client.patch(f"{API}/tasks/{task['id']}", json={"hourly_rate": "70000"}).json()
    assert changed["effective_hourly_rate"] == "70000.00"
    assert changed["amount"] == "50000"  # sin re-tarificar
    rerated = user_client.patch(
        f"{API}/tasks/{task['id']}", json={"hourly_rate": "70000", "apply_rate_to_entries": True}
    ).json()
    assert rerated["amount"] == "70000"
    inherited = user_client.patch(f"{API}/tasks/{task['id']}", json={"hourly_rate": None}).json()
    assert inherited["hourly_rate"] is None and inherited["effective_hourly_rate"] == "50000.00"
    assert inherited["amount"] == "70000"


def test_filters(user_client: TestClient) -> None:  # AC-TASK-07
    a = create_company(user_client, "A")
    b = create_company(user_client, "B")
    create_task(user_client, a["id"], "Edición de video promocional")
    create_task(user_client, a["id"], "Reunión con cliente", status="completed")
    create_task(user_client, b["id"], "Corrección de piezas 100%", status="in_progress")

    def titles(query: str) -> set[str]:
        return {t["title"] for t in user_client.get(f"{API}/tasks?{query}").json()["items"]}

    assert titles(f"company_id={a['id']}") == {
        "Edición de video promocional",
        "Reunión con cliente",
    }
    assert titles("status=completed&status=in_progress") == {
        "Reunión con cliente",
        "Corrección de piezas 100%",
    }
    assert titles("q=VIDEO") == {"Edición de video promocional"}
    assert titles("q=100%25") == {"Corrección de piezas 100%"}  # % se escapa
    assert titles("q=%25") == {"Corrección de piezas 100%"}
    page = user_client.get(f"{API}/tasks?limit=2").json()
    assert page["total"] == 3 and len(page["items"]) == 2


def test_delete_task_cascades_entries(user_client: TestClient) -> None:  # AC-TASK-08
    task = create_task(user_client, create_company(user_client)["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    assert user_client.delete(f"{API}/tasks/{task['id']}").status_code == 204
    assert user_client.get(f"{API}/time-entries").json()["items"] == []


def test_cancelled_task_rejects_time(user_client: TestClient) -> None:  # AC-TASK-09
    task = create_task(user_client, create_company(user_client)["id"], status="cancelled")
    res = user_client.post(
        f"{API}/time-entries",
        json={
            "task_id": task["id"],
            "started_at": at("2026-03-05", "09:00"),
            "ended_at": at("2026-03-05", "10:00"),
        },
    )
    assert res.status_code == 422 and error_code(res) == "task_cancelled"


def test_cannot_cancel_task_with_running_timer(user_client: TestClient) -> None:
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    res = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "cancelled"})
    assert res.status_code == 409


def test_move_task_to_other_company(user_client: TestClient) -> None:
    a = create_company(user_client, "A")
    b = create_company(user_client, "B")
    task = create_task(user_client, a["id"])
    moved = user_client.patch(f"{API}/tasks/{task['id']}", json={"company_id": b["id"]}).json()
    assert moved["company"]["id"] == b["id"]
