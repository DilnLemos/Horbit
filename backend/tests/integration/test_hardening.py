"""Regresiones de la revisión de código y la auditoría de seguridad (docs/quality/)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from app.core.db import SessionLocal
from app.core.errors import RateLimited
from app.main import app
from app.modules.auth import service as auth_service
from app.modules.auth.schemas import LoginIn
from tests.helpers import API, PASSWORD, at, create_company, create_entry, create_task, error_code


# --- H-1: la moneda no puede reexpresar horas ya registradas ---------------------------------
def test_company_currency_is_locked_once_it_has_entries(user_client: TestClient) -> None:
    company = create_company(user_client)
    # Sin registros, cambiar la moneda está permitido.
    res = user_client.patch(f"{API}/companies/{company['id']}", json={"currency": "USD"})
    assert res.status_code == 200 and res.json()["currency"] == "USD"
    user_client.patch(f"{API}/companies/{company['id']}", json={"currency": "COP"})

    task = create_task(user_client, company["id"])
    create_entry(user_client, task["id"], at("2026-03-02", "09:00"), at("2026-03-02", "10:00"))
    res = user_client.patch(f"{API}/companies/{company['id']}", json={"currency": "USD"})
    assert res.status_code == 409 and error_code(res) == "currency_locked"
    # Otros cambios siguen permitidos, y repetir la misma moneda no es un cambio.
    res = user_client.patch(
        f"{API}/companies/{company['id']}", json={"currency": "COP", "name": "Nébula Studio"}
    )
    assert res.status_code == 200


def test_task_cannot_move_to_company_with_other_currency_when_it_has_entries(
    user_client: TestClient,
) -> None:
    cop = create_company(user_client, "Pesos")
    usd = create_company(user_client, "Dólares", currency="USD", default_hourly_rate="40")
    cop2 = create_company(user_client, "Pesos dos")
    task = create_task(user_client, cop["id"])
    create_entry(user_client, task["id"], at("2026-03-02", "09:00"), at("2026-03-02", "10:00"))

    res = user_client.patch(f"{API}/tasks/{task['id']}", json={"company_id": usd["id"]})
    assert res.status_code == 409 and error_code(res) == "currency_mismatch"
    res = user_client.patch(f"{API}/tasks/{task['id']}", json={"company_id": cop2["id"]})
    assert res.status_code == 200 and res.json()["company"]["id"] == cop2["id"]


def test_entry_cannot_move_to_task_in_other_currency(user_client: TestClient) -> None:
    cop = create_company(user_client, "Pesos")
    usd = create_company(user_client, "Dólares", currency="USD", default_hourly_rate="40")
    task = create_task(user_client, cop["id"])
    other = create_task(user_client, usd["id"], "Traducción")
    entry = create_entry(
        user_client, task["id"], at("2026-03-02", "09:00"), at("2026-03-02", "10:00")
    )
    res = user_client.patch(f"{API}/time-entries/{entry['id']}", json={"task_id": other["id"]})
    assert res.status_code == 422 and error_code(res) == "currency_mismatch"


# --- H-3 y H-4 ---------------------------------------------------------------------------------
def test_logging_time_starts_a_pending_task(user_client: TestClient) -> None:
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    assert task["status"] == "pending"
    create_entry(user_client, task["id"], at("2026-03-02", "09:00"), at("2026-03-02", "10:00"))
    assert user_client.get(f"{API}/tasks/{task['id']}").json()["status"] == "in_progress"


def test_dashboard_upcoming_excludes_converted_events(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]
    freeze_now(datetime(2026, 3, 2, 12, 0, tzinfo=UTC))
    company = create_company(user_client)
    event = user_client.post(
        f"{API}/planned-events",
        json={
            "title": "Bloque de edición",
            "company_id": company["id"],
            "starts_at": at("2026-03-02", "07:00"),
            "ends_at": at("2026-03-02", "09:00"),
        },
    ).json()
    assert [e["id"] for e in user_client.get(f"{API}/dashboard").json()["upcoming"]] == [
        event["id"]
    ]
    # El bloque está en curso (07:00 en Bogotá): se convierte iniciando el cronómetro.
    res = user_client.post(
        f"{API}/planned-events/{event['id']}/convert", json={"mode": "start_timer"}
    )
    assert res.status_code in (200, 201), res.text
    assert user_client.get(f"{API}/dashboard").json()["upcoming"] == []


# --- Seguridad: limitadores de intentos --------------------------------------------------------
def test_login_failures_from_other_ips_do_not_lock_out_the_owner(user_client: TestClient) -> None:
    with SessionLocal() as db:
        wrong = LoginIn(email="laura@horbit.co", password="no-es-la-clave")
        for i in range(12):
            with pytest.raises(Exception):  # noqa: B017 - credenciales inválidas o 429
                auth_service.login(db, wrong, ip=f"203.0.113.{i}", user_agent=None)
        # La titular entra desde su propia IP con la contraseña correcta.
        right = LoginIn(email="laura@horbit.co", password=PASSWORD)
        user, _ = auth_service.login(db, right, ip="198.51.100.7", user_agent=None)
        assert user.email == "laura@horbit.co"


def test_login_failures_per_email_and_ip_are_limited(user_client: TestClient) -> None:
    with SessionLocal() as db:
        wrong = LoginIn(email="laura@horbit.co", password="no-es-la-clave")
        for _ in range(10):
            with pytest.raises(Exception):  # noqa: B017
                auth_service.login(db, wrong, ip="203.0.113.9", user_agent=None)
        with pytest.raises(RateLimited):
            auth_service.login(db, wrong, ip="203.0.113.9", user_agent=None)


def test_change_password_is_rate_limited(user_client: TestClient) -> None:
    payload = {"current_password": "incorrecta-123", "new_password": "Nueva-clave-2026"}
    codes = [
        user_client.post(f"{API}/auth/password/change", json=payload).status_code for _ in range(11)
    ]
    assert codes[:10] == [422] * 10
    assert codes[10] == 429


# --- Seguridad: token de restablecimiento de un solo uso, incluso en paralelo -------------------
def test_reset_token_is_single_use_under_concurrency(
    client: TestClient, outbox: list[dict[str, str]]
) -> None:
    client.post(
        f"{API}/auth/register",
        json={
            "email": "laura@horbit.co",
            "password": PASSWORD,
            "full_name": "Laura Gómez",
            "accept_terms": True,
        },
    )
    client.post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    link = next(line for line in outbox[-1]["body"].splitlines() if "token=" in line)
    token = parse_qs(urlparse(link.strip()).query)["token"][0]

    def attempt(i: int) -> int:
        res = TestClient(app).post(
            f"{API}/auth/password/reset", json={"token": token, "password": f"Nueva-clave-{i}0"}
        )
        return res.status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        codes = list(pool.map(attempt, range(4)))
    assert codes.count(204) == 1
    assert sorted(codes) == [204, 422, 422, 422]


# --- Seguridad: entradas que antes daban 500 ---------------------------------------------------
def test_nul_characters_are_rejected_with_422(user_client: TestClient) -> None:
    res = user_client.post(
        f"{API}/companies", json={"name": "Agen\x00cia", "default_hourly_rate": "1"}
    )
    assert res.status_code == 422 and error_code(res) == "validation_error"
    res = user_client.get(f"{API}/tasks", params={"q": "a\x00b"})
    assert res.status_code == 422


def test_huge_offset_and_out_of_range_dates_are_rejected(user_client: TestClient) -> None:
    assert user_client.get(f"{API}/tasks", params={"offset": 10**12}).status_code == 422
    res = user_client.get(f"{API}/time-entries", params={"from": "9999-12-31", "to": "9999-12-31"})
    assert res.status_code == 422
    res = user_client.get(f"{API}/dashboard", params={"from": "9999-12-01", "to": "9999-12-31"})
    assert res.status_code == 422


def test_instants_outside_2000_2100_are_rejected_with_422(user_client: TestClient) -> None:
    # Hallazgo H-02 del validador: el año 1 con +14:00 daba 500 y con Z se guardaba.
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    bad = [
        ("0001-01-01T00:00:00+14:00", "0001-01-01T01:00:00+14:00"),
        ("0001-01-01T00:00:00Z", "0001-01-01T01:00:00Z"),
    ]
    for started, ended in bad:
        res = user_client.post(
            f"{API}/time-entries",
            json={"task_id": task["id"], "started_at": started, "ended_at": ended},
        )
        assert res.status_code == 422, res.text
        assert res.json()["error"]["details"][0]["message"] == (
            "Usa fechas entre el año 2000 y el 2100."
        )
    res = user_client.post(
        f"{API}/planned-events",
        json={
            "title": "Bloque",
            "starts_at": "9999-12-31T22:00:00-14:00",
            "ends_at": "9999-12-31T23:00:00-14:00",
        },
    )
    assert res.status_code == 422, res.text
    assert user_client.get(f"{API}/time-entries").json()["items"] == []


def test_invalid_email_message_is_in_spanish(client: TestClient) -> None:
    response = client.post(
        f"{API}/auth/register",
        json={
            "email": "ana@example.test",
            "password": "Una-clave-larga-1",
            "full_name": "Ana",
            "accept_terms": True,
        },
    )
    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert details == [{"field": "email", "message": "Escribe un correo electrónico válido."}]
