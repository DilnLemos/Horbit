"""settings.spec.md — AC-SET-01…03."""

from fastapi.testclient import TestClient

from tests.helpers import API, create_company


def test_update_profile_and_preferences(user_client: TestClient) -> None:  # AC-SET-01
    res = user_client.patch(
        f"{API}/me",
        json={
            "full_name": "Laura G.",
            "document_id": "52.123.456",
            "default_hourly_rate": "70000",
            "currency": "USD",
            "timezone": "America/Mexico_City",
            "preferences": {"time_format": "12h"},
        },
    )
    assert res.status_code == 200
    me = user_client.get(f"{API}/auth/me").json()
    assert me["full_name"] == "Laura G." and me["document_id"] == "52.123.456"
    assert me["default_hourly_rate"] == "70000.00" and me["currency"] == "USD"
    assert me["timezone"] == "America/Mexico_City"
    assert me["preferences"] == {
        "time_format": "12h",
        "week_starts_on": "monday",
        "calendar_view": "week",
    }
    user_client.patch(f"{API}/me", json={"preferences": {"week_starts_on": "sunday"}})
    prefs = user_client.get(f"{API}/auth/me").json()["preferences"]
    assert prefs["time_format"] == "12h" and prefs["week_starts_on"] == "sunday"


def test_invalid_settings(user_client: TestClient) -> None:  # AC-SET-02
    for payload in (
        {"timezone": "Marte/Olympus"},
        {"default_hourly_rate": "-5"},
        {"currency": "ARS"},
        {"preferences": {"time_format": "36h"}},
        {"full_name": ""},
        {"email": "otro@horbit.co"},
    ):
        res = user_client.patch(f"{API}/me", json=payload)
        assert res.status_code == 422, payload


def test_user_rate_change_does_not_touch_companies(user_client: TestClient) -> None:  # AC-SET-03
    company = create_company(user_client, default_hourly_rate="50000")
    user_client.patch(f"{API}/me", json={"default_hourly_rate": "99000"})
    assert (
        user_client.get(f"{API}/companies/{company['id']}").json()["default_hourly_rate"]
        == "50000.00"
    )
