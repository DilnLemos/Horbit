"""Períodos de calendario en la zona horaria del usuario.

Los días, semanas y meses se definen en la zona del usuario y se convierten a un intervalo
semiabierto de instantes UTC [inicio, fin) para consultar la base de datos.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from functools import lru_cache
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError, available_timezones

from app.core.errors import field_error

WeekStart = Literal["monday", "sunday"]


@lru_cache(maxsize=1)
def _known_timezones() -> frozenset[str]:
    return frozenset(available_timezones())


def is_valid_timezone(name: str) -> bool:
    return name in _known_timezones()


@lru_cache(maxsize=64)
def get_zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except ZoneInfoNotFoundError:
        return ZoneInfo("America/Bogota")


@dataclass(frozen=True)
class Period:
    start_date: date  # inclusivo
    end_date: date  # inclusivo
    start: datetime  # UTC, inclusivo
    end: datetime  # UTC, exclusivo

    @property
    def days(self) -> list[date]:
        count = (self.end_date - self.start_date).days + 1
        return [self.start_date + timedelta(days=i) for i in range(count)]


def local_midnight(day: date, zone: ZoneInfo) -> datetime:
    """Instante UTC en que empieza `day` en la zona dada."""
    return datetime.combine(day, time.min, tzinfo=zone).astimezone(UTC)


def period_between(start_date: date, end_date: date, zone: ZoneInfo) -> Period:
    return Period(
        start_date=start_date,
        end_date=end_date,
        start=local_midnight(start_date, zone),
        end=local_midnight(end_date + timedelta(days=1), zone),
    )


def local_date(instant: datetime, zone: ZoneInfo) -> date:
    return instant.astimezone(zone).date()


def week_start(day: date, starts_on: WeekStart) -> date:
    # weekday(): lunes = 0 … domingo = 6
    offset = day.weekday() if starts_on == "monday" else (day.weekday() + 1) % 7
    return day - timedelta(days=offset)


def month_bounds(day: date) -> tuple[date, date]:
    first = day.replace(day=1)
    next_month = (first + timedelta(days=32)).replace(day=1)
    return first, next_month - timedelta(days=1)


MIN_DATE = date(2000, 1, 1)
MAX_DATE = date(2100, 12, 31)
DATE_BOUNDS_MESSAGE = "Usa fechas entre el año 2000 y el 2100."


def validate_date_bounds(*days: date) -> None:
    for value in days:
        if not MIN_DATE <= value <= MAX_DATE:
            raise field_error("to", DATE_BOUNDS_MESSAGE)


def validated_range(start_date: date, end_date: date, max_days: int) -> None:
    validate_date_bounds(start_date, end_date)
    if end_date < start_date:
        raise field_error("to", "La fecha final debe ser igual o posterior a la inicial.")
    if (end_date - start_date).days + 1 > max_days:
        raise field_error("to", f"El período no puede superar {max_days} días.")


def last_cut(now: datetime, at: time, zone: ZoneInfo) -> datetime:
    """Último corte diario a la hora local `at` que no es posterior a `now`."""
    day = local_date(now, zone)
    cut = datetime.combine(day, at, tzinfo=zone).astimezone(UTC)
    if cut > now:
        cut = datetime.combine(day - timedelta(days=1), at, tzinfo=zone).astimezone(UTC)
    return cut


def next_cut(after: datetime, at: time, zone: ZoneInfo) -> datetime:
    """Corte del día local posterior al de `after`: nunca hay dos el mismo día."""
    day = local_date(after, zone) + timedelta(days=1)
    return datetime.combine(day, at, tzinfo=zone).astimezone(UTC)
