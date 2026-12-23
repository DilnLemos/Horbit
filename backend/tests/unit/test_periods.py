"""Períodos en la zona del usuario (ADR-007)."""

from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

import pytest

from app.core.errors import Unprocessable
from app.domain import periods

BOGOTA = ZoneInfo("America/Bogota")


def test_day_in_bogota_maps_to_utc_window() -> None:
    p = periods.period_between(date(2026, 3, 5), date(2026, 3, 5), BOGOTA)
    assert p.start == datetime(2026, 3, 5, 5, 0, tzinfo=UTC)
    assert p.end == datetime(2026, 3, 6, 5, 0, tzinfo=UTC)


def test_local_date_uses_user_zone() -> None:
    late_night = datetime(2026, 3, 6, 4, 59, tzinfo=UTC)  # 23:59 del 5 de marzo en Bogotá
    assert periods.local_date(late_night, BOGOTA) == date(2026, 3, 5)


def test_period_days_inclusive() -> None:
    p = periods.period_between(date(2026, 2, 27), date(2026, 3, 2), BOGOTA)
    assert p.days == [date(2026, 2, 27), date(2026, 2, 28), date(2026, 3, 1), date(2026, 3, 2)]


@pytest.mark.parametrize(
    ("day", "starts_on", "expected"),
    [
        (date(2026, 3, 5), "monday", date(2026, 3, 2)),  # jueves → lunes
        (date(2026, 3, 8), "monday", date(2026, 3, 2)),  # domingo → lunes anterior
        (date(2026, 3, 8), "sunday", date(2026, 3, 8)),
        (date(2026, 3, 5), "sunday", date(2026, 3, 1)),
    ],
)
def test_week_start(day: date, starts_on: periods.WeekStart, expected: date) -> None:
    assert periods.week_start(day, starts_on) == expected


def test_month_bounds_including_leap_year() -> None:
    assert periods.month_bounds(date(2028, 2, 10)) == (date(2028, 2, 1), date(2028, 2, 29))
    assert periods.month_bounds(date(2026, 12, 31)) == (date(2026, 12, 1), date(2026, 12, 31))


def test_validated_range() -> None:
    periods.validated_range(date(2026, 1, 1), date(2026, 12, 31), 366)
    with pytest.raises(Unprocessable):
        periods.validated_range(date(2026, 3, 2), date(2026, 3, 1), 366)
    with pytest.raises(Unprocessable):
        periods.validated_range(date(2026, 1, 1), date(2027, 1, 2), 366)


def test_timezone_validation() -> None:
    assert periods.is_valid_timezone("America/Bogota")
    assert not periods.is_valid_timezone("Marte/Olympus")


# AC-CAL-09: corte diario a las 18:00 de Bogotá (23:00 UTC).
@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (datetime(2026, 3, 4, 22, 59, 59, tzinfo=UTC), datetime(2026, 3, 3, 23, 0, tzinfo=UTC)),
        (datetime(2026, 3, 4, 23, 0, tzinfo=UTC), datetime(2026, 3, 4, 23, 0, tzinfo=UTC)),
        (datetime(2026, 3, 5, 4, 0, tzinfo=UTC), datetime(2026, 3, 4, 23, 0, tzinfo=UTC)),
    ],
)
def test_last_cut(now: datetime, expected: datetime) -> None:
    assert periods.last_cut(now, time(18, 0), BOGOTA) == expected


@pytest.mark.parametrize(
    ("after", "at", "zone", "expected"),
    [
        # El siguiente es del día local posterior, aunque la hora nueva sea más tarde hoy (E15).
        (
            datetime(2026, 3, 4, 23, 0, tzinfo=UTC),
            time(20, 0),
            "America/Bogota",
            datetime(2026, 3, 6, 1, 0, tzinfo=UTC),
        ),
        # Cambio de zona: el día se cuenta en la zona nueva.
        (
            datetime(2026, 3, 4, 23, 0, tzinfo=UTC),
            time(18, 0),
            "America/Los_Angeles",
            datetime(2026, 3, 6, 2, 0, tzinfo=UTC),
        ),
        # Horario de verano: las 18:00 de Madrid pasan de 17:00 a 16:00 UTC.
        (
            datetime(2026, 3, 28, 17, 0, tzinfo=UTC),
            time(18, 0),
            "Europe/Madrid",
            datetime(2026, 3, 29, 16, 0, tzinfo=UTC),
        ),
    ],
)
def test_next_cut(after: datetime, at: time, zone: str, expected: datetime) -> None:
    assert periods.next_cut(after, at, ZoneInfo(zone)) == expected
