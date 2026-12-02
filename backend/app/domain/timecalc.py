"""Reglas de tiempo de los registros (ADR-007, time-tracking.spec.md)."""

from datetime import UTC, datetime, timedelta

from app.core.errors import field_error

MAX_ENTRY_DURATION = timedelta(hours=24)
FUTURE_TOLERANCE = timedelta(minutes=5)


def normalize_instant(value: datetime) -> datetime:
    """Convierte a UTC y trunca al segundo. Rechaza fechas sin zona horaria."""
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("La fecha y hora debe incluir la zona horaria.")
    return value.astimezone(UTC).replace(microsecond=0)


def duration_seconds(started_at: datetime, ended_at: datetime) -> int:
    """Segundos exactos entre dos instantes (ya truncados al segundo)."""
    return int((ended_at - started_at).total_seconds())


def validate_start(started_at: datetime, now: datetime) -> None:
    if started_at > now + FUTURE_TOLERANCE:
        raise field_error(
            "started_at", "El inicio no puede estar en el futuro.", code="entry_in_future"
        )


def validate_interval(started_at: datetime, ended_at: datetime, now: datetime) -> None:
    """Valida un registro terminado. Lanza Unprocessable con un código específico."""
    if ended_at <= started_at:
        raise field_error(
            "ended_at",
            "La hora de finalización debe ser posterior a la de inicio.",
            code="invalid_time_range",
        )
    if ended_at - started_at > MAX_ENTRY_DURATION:
        raise field_error(
            "ended_at", "Un registro no puede durar más de 24 horas.", code="entry_too_long"
        )
    validate_start(started_at, now)
    if ended_at > now + FUTURE_TOLERANCE:
        raise field_error(
            "ended_at",
            "No puedes registrar tiempo que aún no ha transcurrido.",
            code="entry_in_future",
        )
