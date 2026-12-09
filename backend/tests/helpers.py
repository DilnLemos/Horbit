"""Utilidades para crear datos de prueba a través de la API, como lo haría un usuario."""

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient

BOGOTA = ZoneInfo("America/Bogota")
PASSWORD = "Orbita-segura-2026"
API = "/api/v1"


def at(day: str, hm: str) -> str:
    """Instante ISO con zona de Bogotá: at('2026-03-05', '14:30')."""
    return datetime.fromisoformat(f"{day}T{hm}:00").replace(tzinfo=BOGOTA).isoformat()


def register(client: TestClient, email: str, name: str, password: str = PASSWORD) -> dict[str, Any]:
    res = client.post(
        f"{API}/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": name,
            "accept_terms": True,
        },
    )
    assert res.status_code == 201, res.text
    return res.json()


ADMIN_EMAIL = "admin@horbit.co"


def make_admin(email: str) -> None:
    """Da el rol de administrador como lo haría la persona dueña: con la CLI."""
    from app.cli import main as cli_main  # import tardío: la app se configura en conftest

    assert cli_main(["grant-admin", email]) == 0


def create_company(
    client: TestClient, name: str = "Agencia Nébula", **extra: Any
) -> dict[str, Any]:
    payload = {"name": name, "default_hourly_rate": "50000", **extra}
    res = client.post(f"{API}/companies", json=payload)
    assert res.status_code == 201, res.text
    return res.json()


def create_task(
    client: TestClient, company_id: str, title: str = "Edición de video", **extra: Any
) -> dict[str, Any]:
    res = client.post(f"{API}/tasks", json={"company_id": company_id, "title": title, **extra})
    assert res.status_code == 201, res.text
    return res.json()


def create_entry(
    client: TestClient, task_id: str, start: str, end: str, **extra: Any
) -> dict[str, Any]:
    res = client.post(
        f"{API}/time-entries",
        json={"task_id": task_id, "started_at": start, "ended_at": end, **extra},
    )
    assert res.status_code == 201, res.text
    return res.json()


def error_code(res: Any) -> str:
    return str(res.json()["error"]["code"])
