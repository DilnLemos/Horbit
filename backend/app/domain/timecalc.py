"""Reglas de tiempo de los registros (ADR-007, time-tracking.spec.md)."""

from datetime import UTC, datetime, timedelta

from app.core.errors import field_error
from app.domain.periods import DATE_BOUNDS_MESSAGE, MAX_DATE, MIN_DATE

MAX_ENTRY_DURATION = timedelta(hours=24)
FUTURE_TOLERANCE = timedelta(minutes=5)


def normalize_instant(value: datetime) -> datetime:
    """Convierte a UTC y trunca al segundo.

    Rechaza fechas sin zona horaria y fuera de 2000–2100, los mismos límites que las consultas
    por período: un instante del año 1 con desplazamiento no cabe en UTC (OverflowError).
    """
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("La fecha y hora debe incluir la zona horaria.")
    try:
        utc = value.astimezone(UTC)
    except OverflowError:
        raise ValueError(DATE_BOUNDS_MESSAGE) from None
    if not MIN_DATE <= utc.date() <= MAX_DATE:
        raise ValueError(DATE_BOUNDS_MESSAGE)
    return utc.replace(microsecond=0)


def duration_seconds(started_at: datetime, ended_at: datetime) -> int:
    """Segundos exactos entre dos instantes (ya truncados al segundo)."""
    return int((ended_at - started_at).total_seconds())


def timer_reminder_at(
    started_at: datetime, confirmed_at: datetime | None, minutes: int
) -> datetime:
    """Cuándo toca avisar: un umbral completo desde el inicio o desde la última respuesta."""
    return max(started_at, confirmed_at or started_at) + timedelta(minutes=minutes)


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
