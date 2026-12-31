import logging
import smtplib
from email.message import EmailMessage

import pytest

from app.core import mailer
from app.core.config import Settings
from app.core.mailer import configuration_problems

SECRET = "s" * 40
REAL_FROM = "Horbit <noreply@horbit.digital>"


def production(**overrides: object) -> Settings:
    base: dict[str, object] = {
        "environment": "production",
        "database_url": "postgresql+psycopg://u:p@localhost/db",
        "proxy_secret": SECRET,
        "smtp_host": "smtp-relay.brevo.com",
        "smtp_username": "user",
        "smtp_password": "pass",
        "mail_from": REAL_FROM,
    }
    return Settings(**{**base, **overrides})  # type: ignore[arg-type]


def test_complete_production_mail_config_has_no_problems() -> None:
    assert configuration_problems(production()) == []


def test_missing_host_is_reported() -> None:
    problems = configuration_problems(production(smtp_host=None))
    assert len(problems) == 1
    assert "SMTP_HOST" in problems[0]


def test_missing_password_is_reported() -> None:  # el fallo real del despliegue del 2026-12-07
    for overrides in ({"smtp_password": None}, {"smtp_username": None}, {"smtp_password": ""}):
        problems = configuration_problems(production(**overrides))
        assert len(problems) == 1
        assert "SMTP_USERNAME" in problems[0] and "SMTP_PASSWORD" in problems[0]


def test_default_sender_is_reported() -> None:
    problems = configuration_problems(production(mail_from="Horbit <no-reply@horbit.local>"))
    assert len(problems) == 1
    assert "MAIL_FROM" in problems[0]


def test_everything_missing_reports_each_problem_once() -> None:
    problems = configuration_problems(
        production(
            smtp_host=None,
            smtp_username=None,
            smtp_password=None,
            mail_from="Horbit <no-reply@horbit.local>",
        )
    )
    assert len(problems) == 2


def test_development_and_test_are_never_reported() -> None:
    for environment in ("development", "test"):
        settings = Settings(
            environment=environment,
            database_url="postgresql+psycopg://u:p@localhost/db",
        )
        assert configuration_problems(settings) == []


def test_failed_send_log_has_no_recipient_address(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    address = "laura@horbit.co"

    def refused(*args: object, **kwargs: object) -> None:
        raise smtplib.SMTPRecipientsRefused({address: (550, b"no such user")})

    monkeypatch.setattr(mailer, "get_settings", production)
    monkeypatch.setattr(smtplib, "SMTP", refused)
    # El `fileConfig` de Alembic puede haber desactivado el logger durante la suite.
    monkeypatch.setattr(logging.getLogger("horbit.mail"), "disabled", False)

    mailer.send_email(address, "Asunto", "Texto")

    assert "SMTPRecipientsRefused" in caplog.text
    assert address not in caplog.text


class FakeSMTP:
    """Sustituye a `smtplib.SMTP`: guarda lo enviado y falla donde se le pida."""

    def __init__(
        self, send_error: Exception | None = None, quit_error: Exception | None = None
    ) -> None:
        self.send_error = send_error
        self.quit_error = quit_error
        self.sent: list[EmailMessage] = []

    def __call__(self, *args: object, **kwargs: object) -> "FakeSMTP":
        return self

    def __enter__(self) -> "FakeSMTP":
        return self

    def __exit__(self, *exc: object) -> None:
        if self.quit_error:
            raise self.quit_error

    def starttls(self) -> None: ...

    def login(self, *args: object) -> None: ...

    def send_message(self, message: EmailMessage) -> None:
        if self.send_error:
            raise self.send_error
        self.sent.append(message)


def use_smtp(monkeypatch: pytest.MonkeyPatch, fake: FakeSMTP) -> FakeSMTP:
    monkeypatch.setattr(mailer, "get_settings", production)
    monkeypatch.setattr(smtplib, "SMTP", fake)
    return fake


def test_reply_to_header_only_when_given(monkeypatch: pytest.MonkeyPatch) -> None:  # AC-FEED-02
    smtp = use_smtp(monkeypatch, FakeSMTP())
    mailer.send_email("a@example.com", "Asunto", "Texto", reply_to="laura@example.com")
    mailer.send_email("a@example.com", "Asunto", "Texto")
    assert [m["Reply-To"] for m in smtp.sent] == ["laura@example.com", None]


def test_accepted_message_returns_true(monkeypatch: pytest.MonkeyPatch) -> None:  # AC-FEED-05
    use_smtp(monkeypatch, FakeSMTP())
    assert mailer.send_email("a@example.com", "Asunto", "Texto") is True


@pytest.mark.parametrize(
    "error",
    [OSError("sin red"), TimeoutError(), smtplib.SMTPDataError(554, b"rechazado")],
)
def test_failed_send_returns_false(
    monkeypatch: pytest.MonkeyPatch, error: Exception
) -> None:  # AC-FEED-05
    use_smtp(monkeypatch, FakeSMTP(send_error=error))
    assert mailer.send_email("a@example.com", "Asunto", "Texto") is False


def test_failed_quit_after_accepted_message_returns_true(
    monkeypatch: pytest.MonkeyPatch,
) -> None:  # AC-FEED-05: ya salió; decir que falló haría repetirlo
    use_smtp(monkeypatch, FakeSMTP(quit_error=smtplib.SMTPResponseException(421, b"adios")))
    assert mailer.send_email("a@example.com", "Asunto", "Texto") is True


@pytest.mark.parametrize(
    ("environment", "expected"), [("production", False), ("development", True)]
)
def test_return_value_without_smtp(
    monkeypatch: pytest.MonkeyPatch, environment: str, expected: bool
) -> None:  # AC-FEED-05
    settings = production(environment=environment, smtp_host=None)
    monkeypatch.setattr(mailer, "get_settings", lambda: settings)
    assert mailer.send_email("a@example.com", "Asunto", "Texto") is expected
