"""Períodos en la zona del usuario (ADR-007)."""

from datetime import UTC, date, datetime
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
