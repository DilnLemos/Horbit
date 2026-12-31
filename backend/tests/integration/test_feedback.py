"""feedback.spec.md — AC-FEED-02, 04 y 05: reportes de errores y sugerencias por correo."""

import logging
import smtplib
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core import mailer, rate_limit
from app.core.db import engine
from app.main import app
from tests.helpers import (
    API,
    PASSWORD,
    at,
    create_company,
    create_entry,
    create_task,
    error_code,
    register,
)
from tests.unit.test_mail_config import FakeSMTP, production, use_smtp

CONTACT = "horbitdigital.info@gmail.com"
LIMITED = (
    "Llegaste al límite de 10 envíos en 24 horas. Si es urgente, copia tu texto y "
    f"escríbenos a {CONTACT}."
)
FULL = (
    "Hoy recibimos demasiados mensajes y no podemos recibir más desde la app. Copia tu texto y "
    f"escríbenos a {CONTACT}."
)
NOT_SENT = "No pudimos enviar tu mensaje. No se perdió: inténtalo de nuevo."
EMAIL = "laura@example.com"
MESSAGE = "El bloque del calendario no se mueve.\nLo intenté dos veces."
SECTIONS = ["dashboard", "activities", "calendar", "companies", "reports", "settings", "admin"]

Outbox = list[dict[str, str | None]]


def account(
    email: str = EMAIL, name: str = "Laura Gómez", outbox: Outbox | None = None
) -> TestClient:
    c = TestClient(app)
    before = len(outbox or [])
    register(c, email, name)
    if outbox is not None:
        del outbox[before:]  # solo se quita «Confirma tu correo», que no es un reporte
    return c


def send(client: TestClient, headers: dict[str, str] | None = None, **changes: Any) -> Any:
    body = {"kind": "bug", "message": MESSAGE, "section": "calendar", **changes}
    return client.post(f"{API}/feedback", json=body, headers=headers)


# ---------------------------------------------------------------- el correo (AC-FEED-02)


def test_report_sends_one_mail_with_only_the_listed_data(
    outbox: Outbox, freeze_now: Callable[[datetime], None]
) -> None:  # AC-FEED-02
    c = account(outbox=outbox)
    res = c.patch(
        f"{API}/me",
        json={
            "document_id": "CC-1020304050",
            "default_hourly_rate": "85123",
            "timezone": "Europe/Madrid",
        },
    )
    assert res.status_code == 200, res.text
    company = create_company(c, "Agencia Secreta")
    task = create_task(c, company["id"], "Proyecto confidencial")
    create_entry(
        c, task["id"], at("2026-03-02", "09:00"), at("2026-03-02", "10:00"), notes="Nota privada"
    )
    # 23:30 en Colombia es el día siguiente en UTC y en la zona de la cuenta.
    freeze_now(datetime.fromisoformat(at("2026-03-05", "23:30")))

    res = send(c, headers={"User-Agent": "NavegadorDePrueba/7.0"})

    assert res.status_code == 204, res.text
    assert res.content == b""
    assert len(outbox) == 1
    mail = outbox[0]
    assert mail["to"] == CONTACT
    assert mail["reply_to"] == EMAIL
    assert mail["subject"] == "Horbit · Error · Calendario"
    body = str(mail["body"])
    for expected in ("Error", "Laura Gómez", EMAIL, "Calendario", "NavegadorDePrueba/7.0"):
        assert expected in body, expected
    assert body.rstrip().endswith(MESSAGE)  # datos primero, mensaje al final
    assert any(d in body for d in ("05/03/2026", "5 de marzo", "2026-03-05")), body
    assert "23:30" in body or "11:30" in body, body
    for private in (
        "CC-1020304050",
        "85123",
        "85.123",
        "50000",
        "50.000",
        "Europe/Madrid",
        "Agencia Secreta",
        "Proyecto confidencial",
        "Nota privada",
        company["id"],
        task["id"],
        c.get(f"{API}/auth/me").json()["id"],
        c.cookies["horbit_session"],
        PASSWORD,
    ):
        assert private not in body, private


def test_suggestion_names_its_kind_and_section(outbox: Outbox) -> None:  # AC-FEED-02, E2
    res = send(
        account(outbox=outbox), kind="suggestion", section="companies", message="Filtrar por fecha."
    )
    assert res.status_code == 204, res.text
    assert outbox[0]["subject"] == "Horbit · Sugerencia · Empresas"
    assert "Sugerencia" in str(outbox[0]["body"])


@pytest.mark.parametrize("section", SECTIONS)
def test_every_app_section_is_accepted(outbox: Outbox, section: str) -> None:  # AC-FEED-02
    res = send(account(outbox=outbox), section=section)
    assert res.status_code == 204, res.text
    assert len(outbox) == 1


def test_user_agent_is_truncated_to_255(outbox: Outbox) -> None:  # AC-FEED-02
    res = send(account(outbox=outbox), headers={"User-Agent": "Z" * 300})
    assert res.status_code == 204, res.text
    body = str(outbox[0]["body"])
    assert "Z" * 255 in body and "Z" * 256 not in body


def test_typed_text_cannot_inject_headers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:  # AC-FEED-02
    c = account(name="Laura\r\nBcc: intrusa@example.com")
    smtp = use_smtp(monkeypatch, FakeSMTP())

    res = send(c, message="Hola\nBcc: otra@example.com")

    assert res.status_code == 204, res.text
    (message,) = smtp.sent
    assert message["To"] == CONTACT
    assert message["Reply-To"] == EMAIL
    assert message["Bcc"] is None and message["Cc"] is None
    assert message["Subject"] == "Horbit · Error · Calendario"
    # El nombre va en una sola línea: no puede fingir otra línea de datos.
    lines = message.get_content().splitlines()
    assert any("Laura" in line and "intrusa@example.com" in line for line in lines)


# ---------------------------------------------------------------- rechazos (AC-FEED-04)


def test_without_session_nothing_is_sent(client: TestClient, outbox: Outbox) -> None:
    res = send(client)  # AC-FEED-04, E8
    assert res.status_code == 401 and error_code(res) == "not_authenticated"
    assert outbox == []


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("message", ""),
        ("message", "   \n\t "),
        ("message", "x" * 2001),
        ("kind", "other"),
        ("section", "billing"),
        ("section", ""),
        ("section", "/app/companies"),
        ("section", "companies?id=123"),
        # El navegador nunca decide el destinatario ni quién envía.
        ("to", "intrusa@example.com"),
        ("email", "intrusa@example.com"),
        ("user_id", "123"),
    ],
)
def test_invalid_report_is_rejected_on_its_field(
    outbox: Outbox, field: str, value: str
) -> None:  # AC-FEED-04
    res = send(account(outbox=outbox), **{field: value})
    assert res.status_code == 422, res.text
    assert error_code(res) == "validation_error"
    assert [d["field"] for d in res.json()["error"]["details"]] == [field]
    assert outbox == []


@pytest.mark.parametrize("message", ["x", "x" * 2000, "😀" * 2000])
def test_message_length_limits_are_inclusive(outbox: Outbox, message: str) -> None:
    res = send(account(outbox=outbox), message=message)  # AC-FEED-04
    assert res.status_code == 204, res.text
    assert len(outbox) == 1


def test_eleventh_report_in_24_hours_is_limited_per_account(
    outbox: Outbox, freeze_now: Callable[[datetime], None]
) -> None:  # AC-FEED-04, E5
    c = account(outbox=outbox)
    start = datetime.fromisoformat(at("2026-03-05", "10:00"))
    freeze_now(start)
    for n in range(1, 11):
        res = send(c)
        assert res.status_code == 204, f"envío {n}: {res.text}"

    res = send(c)
    assert res.status_code == 429 and error_code(res) == "rate_limited", res.text
    assert res.json()["error"]["message"] == LIMITED
    assert len(outbox) == 10

    # Es por cuenta: otra sesión de la misma sigue limitada y otra cuenta puede.
    again = TestClient(app)
    login = again.post(f"{API}/auth/login", json={"email": EMAIL, "password": PASSWORD})
    assert login.status_code == 200, login.text
    assert send(again).status_code == 429
    assert send(account("mateo@example.com", "Mateo Ruiz", outbox)).status_code == 204
    assert len(outbox) == 11

    freeze_now(start + timedelta(hours=23, minutes=59))
    assert send(c).status_code == 429
    freeze_now(start + timedelta(hours=24, seconds=1))
    res = send(c)
    assert res.status_code == 204, res.text


def test_the_whole_app_accepts_50_reports_in_24_hours(
    outbox: Outbox, freeze_now: Callable[[datetime], None]
) -> None:  # AC-FEED-04, E10
    start = datetime.fromisoformat(at("2026-03-05", "09:00"))
    freeze_now(start)
    a, b = account(outbox=outbox), account("otra@example.com", outbox=outbox)
    for _ in range(10):
        assert send(a).status_code == 204
    # El intento que su propio límite rechaza no gasta el de los demás.
    assert send(a).status_code == 429
    for _ in range(39):
        rate_limit.feedback_total.hit_and_check("all")
    assert send(b).status_code == 204  # el número 50

    res = send(b)
    assert (res.status_code, error_code(res)) == (429, "rate_limited")
    assert res.json()["error"]["message"] == FULL
    assert len(outbox) == 11

    freeze_now(start + timedelta(hours=24, seconds=1))
    assert send(b).status_code == 204


def test_invalid_reports_do_not_use_the_quota(outbox: Outbox) -> None:  # AC-FEED-04
    c = account(outbox=outbox)
    for _ in range(11):
        assert send(c, message=" ").status_code == 422
    for n in range(1, 11):
        res = send(c)
        assert res.status_code == 204, f"envío {n}: {res.text}"
    assert len(outbox) == 10


# ---------------------------------------------------------------- el correo no sale (AC-FEED-05)

# El error del servidor repite la dirección y el mensaje, para comprobar que no llegan al log.
LEAKY = f"{EMAIL} {MESSAGE}".encode()


class BrokenLogin(FakeSMTP):
    def login(self, *args: object) -> None:
        raise smtplib.SMTPAuthenticationError(535, LEAKY)


def refused_connection(*args: object, **kwargs: object) -> None:
    raise ConnectionRefusedError(LEAKY.decode())


FAILURES = {
    "ConnectionRefusedError": refused_connection,
    "TimeoutError": FakeSMTP(send_error=TimeoutError(LEAKY.decode())),
    "SMTPAuthenticationError": BrokenLogin(),
    "SMTPRecipientsRefused": FakeSMTP(
        send_error=smtplib.SMTPRecipientsRefused({EMAIL: (550, LEAKY)})
    ),
}


def capture_logs(monkeypatch: pytest.MonkeyPatch) -> None:
    # El `fileConfig` de Alembic puede haber desactivado loggers durante la suite.
    for name in list(logging.root.manager.loggerDict):
        if name.startswith(("horbit", "app")):
            monkeypatch.setattr(logging.getLogger(name), "disabled", False)


def assert_no_personal_data(log: str) -> None:
    assert EMAIL not in log
    for line in MESSAGE.splitlines():
        assert line not in log


@pytest.mark.parametrize("failure", list(FAILURES))
def test_failed_mail_answers_503_and_can_be_retried(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, failure: str
) -> None:  # AC-FEED-05, E6
    c = account()
    monkeypatch.setattr(mailer, "get_settings", production)
    monkeypatch.setattr(smtplib, "SMTP", FAILURES[failure])
    capture_logs(monkeypatch)

    res = send(c)

    assert res.status_code == 503, res.text
    assert error_code(res) == "feedback_not_sent"
    assert res.json()["error"]["message"] == NOT_SENT
    assert failure in caplog.text
    assert_no_personal_data(caplog.text)

    smtp = use_smtp(monkeypatch, FakeSMTP())
    assert send(c).status_code == 204
    assert len(smtp.sent) == 1


def test_production_without_smtp_answers_503(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:  # AC-FEED-05
    c = account()
    monkeypatch.setattr(mailer, "get_settings", lambda: production(smtp_host=None))
    capture_logs(monkeypatch)

    res = send(c)

    assert res.status_code == 503, res.text
    assert error_code(res) == "feedback_not_sent"
    assert res.json()["error"]["message"] == NOT_SENT
    assert "Horbit · Error · Calendario" in caplog.text
    assert_no_personal_data(caplog.text)


def test_failed_sends_use_the_quota(monkeypatch: pytest.MonkeyPatch) -> None:  # AC-FEED-04, 05
    c = account()
    use_smtp(monkeypatch, FakeSMTP(send_error=OSError("sin red")))
    for n in range(1, 11):
        res = send(c)
        assert res.status_code == 503, f"envío {n}: {res.text}"
    res = send(c)
    assert res.status_code == 429 and error_code(res) == "rate_limited", res.text


def test_the_limiter_is_reset_with_the_others() -> None:  # AC-FEED-04
    assert rate_limit.feedback_reports in rate_limit.ALL_LIMITERS
    assert rate_limit.feedback_total in rate_limit.ALL_LIMITERS


def test_no_transaction_is_open_while_the_mail_is_sent(
    monkeypatch: pytest.MonkeyPatch,
) -> None:  # AC-FEED-05: un SMTP lento no puede agotar el pool
    c = account()
    in_use: list[int] = []

    def probe(*args: object, **kwargs: object) -> bool:
        # Una transacción abierta retiene su conexión fuera del pool.
        in_use.append(engine.pool.checkedout())  # type: ignore[attr-defined]
        return True

    monkeypatch.setattr(mailer, "send_email", probe)

    res = send(c)

    assert res.status_code == 204, res.text
    assert in_use == [0]


def test_non_ascii_account_email_goes_in_the_body_without_reply_to(outbox: Outbox) -> None:
    # Una cabecera con tildes sale codificada y «Responder» no llegaría a nadie.
    c = account("josé@example.com", outbox=outbox)
    assert send(c).status_code == 204
    [mail] = outbox
    assert mail["reply_to"] is None
    assert "josé@example.com" in mail["body"]
