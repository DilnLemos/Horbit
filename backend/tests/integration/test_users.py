"""settings.spec.md — AC-SET-01…03."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.db import engine
from tests.helpers import API, create_company, create_task, error_code

REMINDER_DEFAULTS = {
    "timer_reminder_enabled": True,
    "timer_reminder_minutes": 120,
    "timer_chime_enabled": True,
    "blocks_reminder_enabled": False,
    "blocks_reminder_time": "18:00",
}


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
        **REMINDER_DEFAULTS,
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


def get_prefs(client: TestClient) -> dict[str, object]:
    return client.get(f"{API}/auth/me").json()["preferences"]


def test_reminder_defaults_for_old_accounts(user_client: TestClient) -> None:  # AC-SET-13
    with engine.begin() as conn:
        conn.execute(text("""UPDATE users SET preferences = '{"time_format": "12h"}'"""))
    assert get_prefs(user_client) == {
        "time_format": "12h",
        "week_starts_on": "monday",
        "calendar_view": "week",
        **REMINDER_DEFAULTS,
    }
    # El aviso también rige en la cuenta antigua, no solo en la respuesta.
    task = create_task(user_client, create_company(user_client)["id"])
    res = user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    assert res.status_code == 201, res.text
    state = user_client.get(f"{API}/timer")
    assert state.status_code == 200, state.text
    assert state.json()["reminder_at"] is not None


def test_each_reminder_setting_saves_without_touching_others(  # AC-SET-13
    user_client: TestClient,
) -> None:
    user_client.patch(f"{API}/me", json={"preferences": {"time_format": "12h"}})
    expected = get_prefs(user_client)
    for key, value in (
        ("timer_reminder_enabled", False),
        ("timer_reminder_minutes", 30),
        ("timer_reminder_minutes", 1380),
        ("timer_chime_enabled", False),
        ("blocks_reminder_enabled", True),
        ("blocks_reminder_time", "00:00"),
        ("blocks_reminder_time", "23:59"),
    ):
        res = user_client.patch(f"{API}/me", json={"preferences": {key: value}})
        assert res.status_code == 200, res.text
        expected[key] = value
        assert get_prefs(user_client) == expected, key


@pytest.mark.parametrize(
    "bad",
    [
        {"timer_reminder_minutes": 29},
        {"timer_reminder_minutes": 1381},
        {"blocks_reminder_time": "25:00"},
        {"blocks_reminder_time": "18:60"},
        {"blocks_reminder_time": "9:00"},
    ],
)
def test_invalid_reminder_settings_save_nothing(  # AC-SET-13 (E16)
    user_client: TestClient, bad: dict[str, object]
) -> None:
    before = get_prefs(user_client)
    assert before["timer_reminder_minutes"] == 120
    res = user_client.patch(
        f"{API}/me",
        json={"full_name": "Otro nombre", "preferences": {"time_format": "12h", **bad}},
    )
    assert res.status_code == 422 and error_code(res) == "validation_error"
    me = user_client.get(f"{API}/auth/me").json()
    assert me["full_name"] == "Laura Gómez" and me["preferences"] == before
