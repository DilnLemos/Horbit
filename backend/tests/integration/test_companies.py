"""companies.spec.md — AC-COMP-01…09."""

from fastapi.testclient import TestClient

from tests.helpers import API, at, create_company, create_entry, create_task, error_code


def test_create_inherits_user_defaults_and_gets_color(
    user_client: TestClient,
) -> None:  # AC-COMP-01
    user_client.patch(f"{API}/me", json={"default_hourly_rate": "65000", "currency": "COP"})
    res = user_client.post(f"{API}/companies", json={"name": "Estudio Polar"})
    assert res.status_code == 201
    body = res.json()
    assert body["default_hourly_rate"] == "65000.00" and body["currency"] == "COP"
    assert body["color"].startswith("#") and body["status"] == "active"
    second = create_company(user_client, "Otra")
    assert second["color"] != body["color"]  # colores distintos mientras queden libres


def test_name_unique_per_user_case_insensitive(
    user_client: TestClient, other_client: TestClient
) -> None:  # AC-COMP-02
    create_company(user_client, "Agencia Nébula")
    dup = user_client.post(f"{API}/companies", json={"name": "agencia nébula"})
    assert dup.status_code == 409 and error_code(dup) == "company_name_taken"
    assert other_client.post(f"{API}/companies", json={"name": "Agencia Nébula"}).status_code == 201


def test_update_company(user_client: TestClient) -> None:  # AC-COMP-03
    company = create_company(user_client)
    res = user_client.patch(
        f"{API}/companies/{company['id']}",
        json={
            "name": "Nébula Studio",
            "tax_id": "900.123.456-7",
            "email": "pagos@nebula.co",
            "color": "#4fd1c5",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["name"] == "Nébula Studio" and body["tax_id"] == "900.123.456-7"
    assert body["color"] == "#4FD1C5" and body["updated_at"] >= company["updated_at"]
    cleared = user_client.patch(f"{API}/companies/{company['id']}", json={"tax_id": ""}).json()
    assert cleared["tax_id"] is None


def test_invalid_company_input(user_client: TestClient) -> None:
    res = user_client.post(
        f"{API}/companies",
        json={
            "name": "",
            "default_hourly_rate": "-1",
            "currency": "BTC",
            "color": "#000000",
            "email": "x",
        },
    )
    assert res.status_code == 422
    fields = {d["field"] for d in res.json()["error"]["details"]}
    assert {"name", "default_hourly_rate", "currency", "color", "email"} <= fields
    too_precise = user_client.post(
        f"{API}/companies", json={"name": "A", "default_hourly_rate": "1.234"}
    )
    assert too_precise.status_code == 422


def test_archive_and_restore(user_client: TestClient) -> None:  # AC-COMP-04
    company = create_company(user_client)
    archived = user_client.post(f"{API}/companies/{company['id']}/archive").json()
    assert archived["status"] == "archived" and archived["archived_at"] is not None
    assert user_client.get(f"{API}/companies").json()["items"] == []
    assert len(user_client.get(f"{API}/companies?status=archived").json()["items"]) == 1
    assert len(user_client.get(f"{API}/companies?status=all").json()["items"]) == 1
    restored = user_client.post(f"{API}/companies/{company['id']}/restore").json()
    assert restored["status"] == "active" and restored["archived_at"] is None


def test_archived_company_blocks_new_work(user_client: TestClient) -> None:  # AC-COMP-05
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    user_client.post(f"{API}/companies/{company['id']}/archive")
    attempts = [
        user_client.post(f"{API}/tasks", json={"company_id": company["id"], "title": "Nueva"}),
        user_client.post(
            f"{API}/time-entries",
            json={
                "task_id": task["id"],
                "started_at": at("2026-03-05", "09:00"),
                "ended_at": at("2026-03-05", "10:00"),
            },
        ),
        user_client.post(f"{API}/timer/start", json={"task_id": task["id"]}),
        user_client.post(
            f"{API}/timer/start", json={"company_id": company["id"], "title": "Nueva"}
        ),
    ]
    for res in attempts:
        assert res.status_code == 422 and error_code(res) == "company_archived", res.text
    # Su historial sigue disponible en reportes
    report = user_client.get(
        f"{API}/reports?company_id={company['id']}&from=2026-03-01&to=2026-03-31"
    )
    assert report.status_code == 200


def test_delete_requires_exact_confirmation(user_client: TestClient) -> None:  # AC-COMP-06
    company = create_company(user_client, "Agencia Nébula")
    task = create_task(user_client, company["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    for confirm in ["", "agencia nébula", "Otra"]:
        res = user_client.delete(f"{API}/companies/{company['id']}", params={"confirm": confirm})
        assert res.status_code == 422 and error_code(res) == "confirmation_mismatch"
    assert (
        user_client.delete(
            f"{API}/companies/{company['id']}", params={"confirm": "Agencia Nébula"}
        ).status_code
        == 204
    )
    assert user_client.get(f"{API}/companies/{company['id']}").status_code == 404
    assert user_client.get(f"{API}/tasks/{task['id']}").status_code == 404
    assert user_client.get(f"{API}/time-entries").json()["items"] == []


def test_company_rate_change_is_not_retroactive(user_client: TestClient) -> None:  # AC-COMP-08
    company = create_company(user_client, default_hourly_rate="50000")
    task = create_task(user_client, company["id"])
    old = create_entry(
        user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "11:00")
    )
    assert old["amount"] == "100000"
    user_client.patch(f"{API}/companies/{company['id']}", json={"default_hourly_rate": "80000"})
    new = create_entry(
        user_client, task["id"], at("2026-03-06", "09:00"), at("2026-03-06", "11:00")
    )
    assert new["hourly_rate"] == "80000.00" and new["amount"] == "160000"
    entries = {e["id"]: e for e in user_client.get(f"{API}/time-entries").json()["items"]}
    assert entries[old["id"]]["amount"] == "100000"
    assert user_client.get(f"{API}/tasks/{task['id']}").json()["amount"] == "260000"


def test_stats_reflect_current_month(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-COMP-09
    from datetime import UTC, datetime

    freeze_now(datetime(2026, 3, 20, 17, 0, tzinfo=UTC))
    company = create_company(user_client)
    t1 = create_task(user_client, company["id"], "Uno")
    create_task(user_client, company["id"], "Dos", status="completed")
    create_entry(user_client, t1["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:30"))
    create_entry(
        user_client, t1["id"], at("2026-02-27", "09:00"), at("2026-02-27", "10:00")
    )  # mes anterior
    stats = user_client.get(f"{API}/companies").json()["items"][0]["stats"]
    assert stats == {
        "tasks_count": 2,
        "open_tasks_count": 1,
        "month_seconds": 5400,
        "month_amount": "75000",
    }
