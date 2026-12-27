"""settings.spec.md — AC-SET-06…10: eliminar la cuenta y exportar los datos (roadmap L-09)."""

import csv
import io
import re
import uuid
import zipfile
from datetime import UTC, datetime

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.db import engine
from app.main import app
from app.modules.auth.legal import TERMS_VERSION
from tests.helpers import (
    API,
    PASSWORD,
    at,
    create_company,
    create_entry,
    create_task,
    error_code,
)

USER_TABLES = (
    "sessions",
    "password_reset_tokens",
    "companies",
    "tasks",
    "time_entries",
    "planned_events",
    "report_shares",  # AC-REP-12
)
EXPORT_FILES = {
    "perfil.csv",
    "empresas.csv",
    "actividades.csv",
    "registros.csv",
    "planificados.csv",
}


def seed(client: TestClient, label: str) -> dict[str, str]:
    """Una empresa, una actividad, un registro, dos bloques planificados (uno convertido) y un
    enlace temporal."""
    company = create_company(client, f"Empresa {label}", default_hourly_rate="50000.50")
    task = create_task(client, company["id"], f"Actividad {label}")
    entry = create_entry(client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:30"))
    planned = client.post(
        f"{API}/planned-events",
        json={
            "title": f"Bloque {label}",
            "starts_at": at("2026-03-06", "14:00"),
            "ends_at": at("2026-03-06", "15:00"),
            "task_id": task["id"],
        },
    )
    assert planned.status_code == 201, planned.text
    converted = client.post(
        f"{API}/planned-events/{planned.json()['id']}/convert", json={"mode": "log"}
    )
    assert converted.status_code == 201, converted.text
    loose = client.post(
        f"{API}/planned-events",
        json={
            "title": f"Libre {label}",
            "starts_at": at("2026-03-07", "08:00"),
            "ends_at": at("2026-03-07", "09:00"),
        },
    )
    assert loose.status_code == 201, loose.text
    share = client.post(
        f"{API}/reports/shares",
        json={
            "company_id": company["id"],
            "from": "2026-03-01",
            "to": "2026-03-31",
            "expires_in_minutes": 1440,
        },
    )
    assert share.status_code == 201, share.text  # AC-REP-12
    return {"company": company["id"], "task": task["id"], "entry": entry["id"]}


def user_id(email: str) -> uuid.UUID:
    with engine.connect() as conn:
        found = conn.execute(text("SELECT id FROM users WHERE email = :e"), {"e": email}).scalar()
    assert found is not None
    return uuid.UUID(str(found))


def counts(uid: uuid.UUID) -> dict[str, int]:
    with engine.connect() as conn:
        result = {
            table: conn.execute(
                text(f"SELECT count(*) FROM {table} WHERE user_id = :u"),  # noqa: S608
                {"u": uid},
            ).scalar_one()
            for table in USER_TABLES
        }
        result["users"] = conn.execute(
            text("SELECT count(*) FROM users WHERE id = :u"), {"u": uid}
        ).scalar_one()
    return result


# ---------- Eliminar cuenta ----------


def test_delete_account_cascades_and_ends_session(
    user_client: TestClient, other_client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-SET-06, AC-SET-08
    seed(user_client, "Laura")
    seed(other_client, "Mateo")
    # Una segunda sesión y un token de restablecimiento pendiente también deben desaparecer.
    other_device = TestClient(app)
    login = other_device.post(
        f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD}
    )
    assert login.status_code == 200
    assert (
        TestClient(app)
        .post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
        .status_code
        == 202
    )
    laura, mateo = user_id("laura@horbit.co"), user_id("mateo@horbit.co")
    before = counts(laura)
    assert all(before[t] > 0 for t in USER_TABLES), before
    mateo_before = counts(mateo)

    res = user_client.request("DELETE", f"{API}/me", json={"password": PASSWORD})

    assert res.status_code == 204 and res.content == b""
    cookie = res.headers["set-cookie"]
    assert "horbit_session=" in cookie and ("Max-Age=0" in cookie or "expires=" in cookie)
    assert counts(laura) == dict.fromkeys((*USER_TABLES, "users"), 0)
    assert counts(mateo) == mateo_before  # AC-SET-08: el otro usuario queda intacto
    assert other_client.get(f"{API}/auth/me").json()["email"] == "mateo@horbit.co"
    assert len(other_client.get(f"{API}/companies").json()["items"]) == 1

    # Ninguna sesión antigua autentica, ni siquiera reenviando la cookie a mano.
    assert other_device.get(f"{API}/auth/me").status_code == 401
    stale = TestClient(app)
    stale.cookies.set("horbit_session", login.cookies["horbit_session"])
    assert stale.get(f"{API}/auth/me").status_code == 401
    relogin = TestClient(app).post(
        f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD}
    )
    assert relogin.status_code == 401


def test_delete_account_wrong_password_is_counted(user_client: TestClient) -> None:  # AC-SET-07
    seed(user_client, "Laura")
    laura = user_id("laura@horbit.co")
    before = counts(laura)

    wrong = user_client.request("DELETE", f"{API}/me", json={"password": "equivocada-1"})

    assert wrong.status_code == 422 and error_code(wrong) == "invalid_current_password"
    assert wrong.json()["error"]["details"][0]["field"] == "password"
    assert "set-cookie" not in wrong.headers
    assert counts(laura) == before  # no se borró nada
    assert user_client.get(f"{API}/auth/me").status_code == 200

    # 1 fallo ya registrado + 9 más agotan el cupo de 10: el siguiente intento, aun con la
    # contraseña correcta, se rechaza con 429 (prueba de que el primer fallo se contó).
    for _ in range(9):
        res = user_client.request("DELETE", f"{API}/me", json={"password": "equivocada-1"})
        assert res.status_code == 422
    blocked = user_client.request("DELETE", f"{API}/me", json={"password": PASSWORD})
    assert blocked.status_code == 429 and error_code(blocked) == "rate_limited"
    assert counts(laura) == before


def test_delete_account_shares_limit_with_password_change(user_client: TestClient) -> None:
    # AC-SET-07: el cupo de fallos es el del cambio de contraseña; no se suman dos cupos.
    for _ in range(10):
        res = user_client.post(
            f"{API}/auth/password/change",
            json={"current_password": "equivocada-1", "new_password": "Nueva-clave-2026"},
        )
        assert res.status_code == 422
    blocked = user_client.request("DELETE", f"{API}/me", json={"password": PASSWORD})
    assert blocked.status_code == 429


def test_delete_account_requires_session_and_password(
    client: TestClient, user_client: TestClient
) -> None:
    assert client.request("DELETE", f"{API}/me", json={"password": PASSWORD}).status_code == 401
    for payload in ({}, {"password": ""}, {"password": "x" * 129}, {"password": PASSWORD, "y": 1}):
        res = user_client.request("DELETE", f"{API}/me", json=payload)
        assert res.status_code == 422, payload
    assert user_client.get(f"{API}/auth/me").status_code == 200


def test_delete_account_rejects_foreign_origin(user_client: TestClient) -> None:
    res = user_client.request(
        "DELETE",
        f"{API}/me",
        json={"password": PASSWORD},
        headers={"Origin": "https://atacante.example"},
    )
    assert res.status_code == 403
    assert user_client.get(f"{API}/auth/me").status_code == 200


# ---------- Exportar datos ----------


def read_zip(content: bytes) -> dict[str, list[dict[str, str]]]:
    tables: dict[str, list[dict[str, str]]] = {}
    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        assert archive.testzip() is None
        for name in archive.namelist():
            raw = archive.read(name)
            assert raw.startswith(b"\xef\xbb\xbf"), name  # BOM UTF-8 para Excel
            tables[name] = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    return tables


def test_export_zip_contents(user_client: TestClient, freeze_now) -> None:  # type: ignore[no-untyped-def]  # AC-SET-09
    user_client.patch(f"{API}/me", json={"document_id": "52.123.456"})
    ids = seed(user_client, "Ñandú")
    user_client.post(
        f"{API}/companies",
        json={"name": "=HYPERLINK(1)", "default_hourly_rate": "10", "currency": "USD"},
    )
    # 2026-03-11 03:00 UTC es todavía el 10 de marzo en Bogotá: el nombre usa la fecha local.
    freeze_now(datetime(2026, 3, 11, 3, 0, tzinfo=UTC))

    res = user_client.get(f"{API}/me/export")

    assert res.status_code == 200
    assert res.headers["content-type"] == "application/zip"
    assert res.headers["content-disposition"] == (
        'attachment; filename="horbit-datos-2026-03-10.zip"'
    )
    tables = read_zip(res.content)
    assert set(tables) == EXPORT_FILES

    [profile] = tables["perfil.csv"]
    assert profile["Correo"] == "laura@horbit.co"
    assert profile["Nombre completo"] == "Laura Gómez"
    assert profile["Documento de identidad"] == "52.123.456"
    assert profile["Tarifa por hora predeterminada"] == "0.00"
    assert profile["Zona horaria"] == "America/Bogota"
    assert profile["Formato de hora"] == "24 horas"
    assert profile["Cuenta creada (UTC)"].endswith("+00:00")
    assert profile["Cuenta creada (America/Bogota)"].endswith("-05:00")
    assert profile["Política y términos aceptados (UTC)"].endswith("+00:00")
    assert profile["Política y términos aceptados (America/Bogota)"].endswith("-05:00")
    assert profile["Versión de la política y los términos"] == TERMS_VERSION

    companies = {c["Nombre"]: c for c in tables["empresas.csv"]}
    nandu = companies["Empresa Ñandú"]
    assert nandu["ID"] == ids["company"] and nandu["Tarifa por hora"] == "50000.50"
    assert nandu["Estado"] == "Activa" and nandu["Moneda"] == "COP"
    # Un texto que Excel tomaría por fórmula se exporta como texto literal.
    assert "'=HYPERLINK(1)" in companies

    [task] = tables["actividades.csv"]
    assert task["ID"] == ids["task"] and task["Título"] == "Actividad Ñandú"
    assert task["ID de empresa"] == ids["company"] and task["Empresa"] == "Empresa Ñandú"
    assert task["Tarifa por hora propia"] == "" and task["Estado"] in {"Pendiente", "En progreso"}

    entries = {e["ID"]: e for e in tables["registros.csv"]}
    assert len(entries) == 2  # el manual y el convertido desde el bloque planificado
    entry = entries[ids["entry"]]
    assert entry["Actividad"] == "Actividad Ñandú" and entry["Empresa"] == "Empresa Ñandú"
    assert entry["ID de actividad"] == ids["task"] and entry["ID de empresa"] == ids["company"]
    assert entry["Inicio (UTC)"] == "2026-03-05T14:00:00+00:00"
    assert entry["Inicio (America/Bogota)"] == "2026-03-05T09:00:00-05:00"
    assert entry["Fin (UTC)"] == "2026-03-05T15:30:00+00:00"
    assert entry["Duración (segundos)"] == "5400"
    assert entry["Tarifa por hora"] == "50000.50"
    assert entry["Importe"] == "75001"  # 50 000,50 × 1,5 h = 75 000,75 → COP sin centavos
    assert entry["Facturable"] == "Sí" and entry["Origen"] == "Manual"

    planned = {p["Título"]: p for p in tables["planificados.csv"]}
    block = planned["Bloque Ñandú"]
    assert block["Actividad"] == "Actividad Ñandú" and block["ID de actividad"] == ids["task"]
    assert block["ID del registro convertido"] in entries
    assert entries[block["ID del registro convertido"]]["Origen"] == "Planificado"
    assert block["Inicio (America/Bogota)"] == "2026-03-06T14:00:00-05:00"
    loose = planned["Libre Ñandú"]
    assert loose["Empresa"] == "" and loose["ID de empresa"] == ""


def test_export_profile_appends_reminder_preferences(user_client: TestClient) -> None:
    # AC-SET-13 (S14): cinco columnas nuevas al final de perfil.csv.
    res = user_client.patch(
        f"{API}/me",
        json={"preferences": {"timer_reminder_minutes": 95, "blocks_reminder_time": "07:35"}},
    )
    assert res.status_code == 200, res.text
    [profile] = read_zip(user_client.get(f"{API}/me/export").content)["perfil.csv"]
    headers = list(profile)
    assert len(headers) == 20
    assert headers[14] == "Versión de la política y los términos"
    added = list(profile.values())[-5:]
    assert "95" in added and "07:35" in added


def test_export_respects_user_timezone(user_client: TestClient) -> None:  # AC-SET-09
    seed(user_client, "Tokio")
    user_client.patch(f"{API}/me", json={"timezone": "Asia/Tokyo"})
    tables = read_zip(user_client.get(f"{API}/me/export").content)
    [entry, *_] = tables["registros.csv"]
    assert "Inicio (Asia/Tokyo)" in entry
    assert entry["Inicio (UTC)"] == "2026-03-05T14:00:00+00:00"
    assert entry["Inicio (Asia/Tokyo)"] == "2026-03-05T23:00:00+09:00"


def test_export_only_own_data_and_no_secrets(
    user_client: TestClient, other_client: TestClient, outbox: list[dict[str, str]]
) -> None:  # AC-SET-10
    seed(user_client, "Laura")
    seed(other_client, "Mateo")
    TestClient(app).post(f"{API}/auth/password/forgot", json={"email": "laura@horbit.co"})
    session_cookie = user_client.cookies["horbit_session"]
    laura = user_id("laura@horbit.co")
    with engine.connect() as conn:
        secrets = [
            conn.execute(
                text("SELECT password_hash FROM users WHERE id = :u"), {"u": laura}
            ).scalar_one(),
            *conn.execute(
                text("SELECT token_hash FROM sessions WHERE user_id = :u"), {"u": laura}
            ).scalars(),
            *conn.execute(
                text("SELECT token_hash FROM password_reset_tokens WHERE user_id = :u"),
                {"u": laura},
            ).scalars(),
            # AC-REP-11: los enlaces no van en la descarga de datos (S8).
            *conn.execute(
                text("SELECT token_hash FROM report_shares WHERE user_id = :u"), {"u": laura}
            ).scalars(),
        ]
    assert len(secrets) >= 4
    reset_token = re.search(r"token=([\w-]+)", outbox[-1]["body"])
    assert reset_token is not None

    res = user_client.get(f"{API}/me/export")
    tables = read_zip(res.content)
    blob = res.content.decode("latin-1")
    with zipfile.ZipFile(io.BytesIO(res.content)) as archive:
        text_dump = "".join(archive.read(n).decode("utf-8-sig") for n in archive.namelist())

    assert "Mateo" not in text_dump and "mateo@horbit.co" not in text_dump
    for value in (*secrets, session_cookie, reset_token.group(1), "argon2", PASSWORD):
        assert value not in text_dump and value not in blob
    assert all("contraseña" not in h.lower() for t in tables.values() for h in (t[0] if t else {}))
    assert [c["Nombre"] for c in tables["empresas.csv"]] == ["Empresa Laura"]
    assert {e["Actividad"] for e in tables["registros.csv"]} == {"Actividad Laura"}
    assert len(tables["planificados.csv"]) == 2


def test_export_legacy_account_without_terms(user_client: TestClient) -> None:  # AC-SET-09
    # Cuentas creadas antes de la política: sin fecha ni versión, las celdas quedan vacías.
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET terms_accepted_at = NULL, terms_version = NULL"))
    [profile] = read_zip(user_client.get(f"{API}/me/export").content)["perfil.csv"]
    assert profile["Política y términos aceptados (UTC)"] == ""
    assert profile["Política y términos aceptados (America/Bogota)"] == ""
    assert profile["Versión de la política y los términos"] == ""


def test_export_with_no_data_has_headers(user_client: TestClient) -> None:  # AC-SET-09
    res = user_client.get(f"{API}/me/export")
    with zipfile.ZipFile(io.BytesIO(res.content)) as archive:
        for name in EXPORT_FILES - {"perfil.csv"}:
            lines = archive.read(name).decode("utf-8-sig").splitlines()
            assert len(lines) == 1 and lines[0].startswith("ID,"), name
    assert len(read_zip(res.content)["perfil.csv"]) == 1


def test_export_requires_session(client: TestClient) -> None:
    assert client.get(f"{API}/me/export").status_code == 401


def test_export_tasks_show_priority_and_approval_label(user_client: TestClient) -> None:
    # AC-TASK-15
    company = create_company(user_client)["id"]
    for title, priority in (("Alta", "high"), ("Media", "medium"), ("Baja", "low")):
        create_task(user_client, company, title, priority=priority, status="completed")
    rows = read_zip(user_client.get(f"{API}/me/export").content)["actividades.csv"]
    headers = list(rows[0])
    assert headers[-1] == "Prioridad"
    assert "En aprobación (UTC)" in headers and "En aprobación (America/Bogota)" in headers
    assert not [h for h in headers if h.startswith("Completada")]
    assert {r["Título"]: r["Prioridad"] for r in rows} == {
        "Alta": "Alta",
        "Media": "Media",
        "Baja": "Baja",
    }
    assert [r["Estado"] for r in rows] == ["En aprobación"] * 3
    assert all(r["En aprobación (UTC)"] for r in rows)
