"""reports.spec.md — AC-REP-01…06."""

from fastapi.testclient import TestClient

from tests.helpers import API, at, create_company, create_entry, create_task


def report(
    client: TestClient, company_id: str, start: str = "2026-03-01", end: str = "2026-03-31"
) -> dict:  # type: ignore[type-arg]
    res = client.get(f"{API}/reports", params={"company_id": company_id, "from": start, "to": end})
    assert res.status_code == 200, res.text
    return res.json()


def test_report_scope_and_exclusions(
    user_client: TestClient, other_client: TestClient
) -> None:  # AC-REP-01/02
    a = create_company(user_client, "Alfa")
    b = create_company(user_client, "Beta")
    video = create_task(user_client, a["id"], "Video", description="Pieza para redes")
    other_company_task = create_task(user_client, b["id"], "Otra empresa")
    cancelled = create_task(user_client, a["id"], "Cancelada")
    included = create_entry(
        user_client, video["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00")
    )
    create_entry(
        user_client,
        video["id"],
        at("2026-03-05", "11:00"),
        at("2026-03-05", "12:00"),
        billable=False,
    )
    create_entry(
        user_client, video["id"], at("2026-04-01", "09:00"), at("2026-04-01", "10:00")
    )  # fuera del período
    create_entry(
        user_client, other_company_task["id"], at("2026-03-06", "09:00"), at("2026-03-06", "10:00")
    )
    create_entry(user_client, cancelled["id"], at("2026-03-07", "09:00"), at("2026-03-07", "10:00"))
    user_client.patch(f"{API}/tasks/{cancelled['id']}", json={"status": "cancelled"})
    user_client.post(
        f"{API}/planned-events",
        json={
            "title": "Plan",
            "starts_at": at("2026-03-08", "09:00"),
            "ends_at": at("2026-03-08", "10:00"),
            "company_id": a["id"],
        },
    )
    data = report(user_client, a["id"])
    assert [e["id"] for e in data["entries"]] == [included["id"]]
    entry = data["entries"][0]
    assert entry["task_title"] == "Video" and entry["task_description"] == "Pieza para redes"
    assert entry["date"] == "2026-03-05" and entry["duration_seconds"] == 3600
    assert data["professional"]["full_name"] == "Laura Gómez"
    assert data["currency"] == "COP" and data["period"] == {
        "from": "2026-03-01",
        "to": "2026-03-31",
    }


def test_totals_are_exact_sums(user_client: TestClient) -> None:  # AC-REP-03/04
    company = create_company(user_client, default_hourly_rate="50000")
    t1 = create_task(user_client, company["id"], "Uno")
    t2 = create_task(user_client, company["id"], "Dos")
    create_entry(user_client, t1["id"], at("2026-03-02", "09:00"), at("2026-03-02", "09:20"))
    create_entry(user_client, t1["id"], at("2026-03-03", "09:00"), at("2026-03-03", "09:20"))
    user_client.patch(f"{API}/tasks/{t1['id']}", json={"hourly_rate": "65000.50"})
    create_entry(user_client, t1["id"], at("2026-03-04", "09:00"), at("2026-03-04", "09:20"))
    create_entry(user_client, t2["id"], at("2026-03-04", "10:00"), at("2026-03-04", "12:07"))
    data = report(user_client, company["id"])
    entry_sum = sum(int(e["amount"]) for e in data["entries"])
    task_sum = sum(int(t["amount"]) for t in data["tasks"])
    assert int(data["totals"]["amount"]) == entry_sum == task_sum
    # Hecho a mano: 16.667 + 16.667 + (65.000,50 × 1/3 = 21.666,83 → 21.667) + (2 h 7 min × 50.000 = 105.833,33 → 105.833)
    assert data["totals"]["amount"] == str(16667 + 16667 + 21667 + 105833)
    uno = next(t for t in data["tasks"] if t["title"] == "Uno")
    assert uno["rates"] == ["50000.00", "65000.50"] and uno["entries_count"] == 3
    assert data["totals"]["tasks_count"] == 2 and data["totals"]["entries_count"] == 4
    assert data["totals"]["duration_seconds"] == 3 * 1200 + 7620


def test_entry_crossing_month_end_belongs_to_start_month(
    user_client: TestClient,
) -> None:  # AC-REP-05
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    create_entry(user_client, task["id"], at("2026-01-31", "23:00"), at("2026-02-01", "01:00"))
    assert (
        report(user_client, company["id"], "2026-01-01", "2026-01-31")["totals"]["duration_seconds"]
        == 7200
    )
    assert (
        report(user_client, company["id"], "2026-02-01", "2026-02-28")["totals"]["entries_count"]
        == 0
    )


def test_invalid_report_requests(user_client: TestClient) -> None:  # AC-REP-06
    company = create_company(user_client)
    bad_range = user_client.get(
        f"{API}/reports",
        params={"company_id": company["id"], "from": "2026-03-31", "to": "2026-03-01"},
    )
    assert bad_range.status_code == 422
    too_long = user_client.get(
        f"{API}/reports",
        params={"company_id": company["id"], "from": "2025-01-01", "to": "2026-03-01"},
    )
    assert too_long.status_code == 422
    missing = user_client.get(f"{API}/reports", params={"company_id": company["id"]})
    assert missing.status_code == 422


def test_empty_report(user_client: TestClient) -> None:
    data = report(user_client, create_company(user_client)["id"])
    assert data["entries"] == [] and data["tasks"] == []
    assert data["totals"] == {
        "tasks_count": 0,
        "entries_count": 0,
        "duration_seconds": 0,
        "amount": "0",
    }
