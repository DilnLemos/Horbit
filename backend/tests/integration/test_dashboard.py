"""dashboard.spec.md — AC-DASH-01…06."""

from datetime import UTC, datetime

from fastapi.testclient import TestClient

from tests.helpers import API, at, create_company, create_entry, create_task

# Jueves 19 de marzo de 2026, 12:00 en Bogotá. Semana (lunes) = 16–22 de marzo.
NOW = datetime(2026, 3, 19, 17, 0, tzinfo=UTC)


def seed(client: TestClient) -> tuple[dict, dict]:  # type: ignore[type-arg]
    a = create_company(client, "Alfa", default_hourly_rate="50000")
    b = create_company(client, "Beta", default_hourly_rate="30000")
    ta = create_task(client, a["id"], "Video")
    tb = create_task(client, b["id"], "Logo")
    create_entry(client, ta["id"], at("2026-03-19", "08:00"), at("2026-03-19", "10:00"))  # hoy 2 h
    create_entry(
        client, tb["id"], at("2026-03-17", "09:00"), at("2026-03-17", "10:30")
    )  # semana 1,5 h
    create_entry(
        client, ta["id"], at("2026-03-02", "09:00"), at("2026-03-02", "09:20")
    )  # mes 20 min
    create_entry(
        client, ta["id"], at("2026-02-27", "09:00"), at("2026-02-27", "12:00")
    )  # mes anterior
    create_entry(
        client, tb["id"], at("2026-03-18", "09:00"), at("2026-03-18", "10:00"), billable=False
    )
    cancelled = create_task(client, b["id"], "Cancelada")
    create_entry(client, cancelled["id"], at("2026-03-18", "11:00"), at("2026-03-18", "12:00"))
    client.patch(f"{API}/tasks/{cancelled['id']}", json={"status": "cancelled"})
    return a, b


def test_kpis_and_period_totals(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-DASH-01/03
    freeze_now(NOW)
    seed(user_client)
    dash = user_client.get(f"{API}/dashboard").json()
    assert dash["period"] == {"from": "2026-03-01", "to": "2026-03-31"}
    assert dash["kpis"] == {
        "today_seconds": 7200,
        "week_seconds": 7200 + 5400,
        "month_seconds": 7200 + 5400 + 1200,
    }
    assert dash["totals"]["entries_count"] == 3
    # Alfa: 2 h × 50.000 + 20 min (16.667) ; Beta: 1,5 h × 30.000
    assert dash["totals"]["amounts"] == [{"currency": "COP", "amount": str(100000 + 16667 + 45000)}]
    # Registrar horas en una actividad pendiente la pasa a «En curso».
    assert dash["tasks_by_status"] == {
        "pending": 0,
        "in_progress": 2,
        "completed": 0,
        "delivered": 0,
        "cancelled": 1,
    }
    by_company = {
        s["company"]["name"]: (s["duration_seconds"], s["amount"]) for s in dash["by_company"]
    }
    assert by_company == {"Alfa": (8400, "116667"), "Beta": (5400, "45000")}
    assert [s["company"]["name"] for s in dash["by_company"]] == ["Alfa", "Beta"]


def test_income_matches_reports(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-DASH-02
    freeze_now(NOW)
    a, b = seed(user_client)
    dash = user_client.get(f"{API}/dashboard?from=2026-03-01&to=2026-03-31").json()
    total = sum(
        int(
            user_client.get(
                f"{API}/reports?company_id={c['id']}&from=2026-03-01&to=2026-03-31"
            ).json()["totals"]["amount"]
        )
        for c in (a, b)
    )
    assert int(dash["totals"]["amounts"][0]["amount"]) == total


def test_daily_series_has_every_day(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-DASH-04
    freeze_now(NOW)
    seed(user_client)
    dash = user_client.get(f"{API}/dashboard?from=2026-03-16&to=2026-03-22").json()
    assert [d["date"] for d in dash["daily"]] == [f"2026-03-{d}" for d in range(16, 23)]
    assert {d["date"]: d["duration_seconds"] for d in dash["daily"]}["2026-03-19"] == 7200
    assert {d["date"]: d["duration_seconds"] for d in dash["daily"]}["2026-03-20"] == 0


def test_invalid_periods(user_client: TestClient) -> None:  # AC-DASH-05
    assert user_client.get(f"{API}/dashboard?from=2026-03-10&to=2026-03-01").status_code == 422
    assert user_client.get(f"{API}/dashboard?from=2025-01-01&to=2026-03-01").status_code == 422
    assert user_client.get(f"{API}/dashboard?from=2026-03-01").status_code == 422


def test_empty_user_gets_zeros(user_client: TestClient) -> None:  # AC-DASH-06
    dash = user_client.get(f"{API}/dashboard").json()
    assert dash["kpis"] == {"today_seconds": 0, "week_seconds": 0, "month_seconds": 0}
    assert dash["totals"] == {"duration_seconds": 0, "entries_count": 0, "amounts": []}
    assert dash["by_company"] == [] and dash["upcoming"] == [] and dash["running"] is None


def test_timezone_changes_day_grouping(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-SET-04
    freeze_now(NOW)
    task = create_task(user_client, create_company(user_client)["id"])
    create_entry(
        user_client, task["id"], at("2026-03-18", "22:00"), at("2026-03-18", "23:00")
    )  # 03:00Z del 19
    bogota = user_client.get(f"{API}/dashboard?from=2026-03-18&to=2026-03-19").json()["daily"]
    assert bogota[0]["duration_seconds"] == 3600
    user_client.patch(f"{API}/me", json={"timezone": "Europe/Madrid"})
    madrid = user_client.get(f"{API}/dashboard?from=2026-03-18&to=2026-03-19").json()["daily"]
    assert madrid[1]["duration_seconds"] == 3600


def test_upcoming_planned_events(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]
    freeze_now(NOW)
    for day in ("20", "21", "18"):
        user_client.post(
            f"{API}/planned-events",
            json={
                "title": f"Plan {day}",
                "starts_at": at(f"2026-03-{day}", "09:00"),
                "ends_at": at(f"2026-03-{day}", "10:00"),
            },
        )
    titles = [e["title"] for e in user_client.get(f"{API}/dashboard").json()["upcoming"]]
    assert titles == ["Plan 20", "Plan 21"]
