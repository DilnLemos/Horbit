"""Reglas de tiempo: precisión, medianoche y validaciones (AC-TIME-01…03)."""

from datetime import UTC, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest

from app.core.errors import Unprocessable
from app.domain import timecalc

BOGOTA = ZoneInfo("America/Bogota")
NOW = datetime(2026, 3, 10, 12, 0, tzinfo=UTC)


def test_normalize_converts_to_utc_and_truncates_to_second() -> None:
    local = datetime(2026, 3, 5, 9, 15, 30, 999999, tzinfo=BOGOTA)
    assert timecalc.normalize_instant(local) == datetime(2026, 3, 5, 14, 15, 30, tzinfo=UTC)


def test_normalize_rejects_naive_datetimes() -> None:
    with pytest.raises(ValueError):
        timecalc.normalize_instant(datetime(2026, 3, 5, 9, 0))


@pytest.mark.parametrize(
    "value",
    [
        # Año 1 con +14:00: pasar a UTC desborda (era un 500, hallazgo H-02 del validador).
        datetime(1, 1, 1, 0, 0, tzinfo=timezone(timedelta(hours=14))),
        datetime(9999, 12, 31, 23, 0, tzinfo=timezone(timedelta(hours=-14))),
        datetime(1, 1, 1, 0, 0, tzinfo=UTC),
        datetime(1999, 12, 31, 23, 59, 59, tzinfo=UTC),
        datetime(2101, 1, 1, 0, 0, tzinfo=UTC),
    ],
)
def test_normalize_rejects_instants_outside_2000_2100(value: datetime) -> None:
    with pytest.raises(ValueError, match="entre el año 2000 y el 2100"):
        timecalc.normalize_instant(value)


def test_duration_across_midnight() -> None:
    start = datetime(2026, 3, 5, 22, 0, tzinfo=BOGOTA)
    end = datetime(2026, 3, 6, 2, 0, tzinfo=BOGOTA)
    assert timecalc.duration_seconds(start, end) == 4 * 3600


def test_duration_keeps_seconds() -> None:
    start = datetime(2026, 3, 5, 9, 0, 0, tzinfo=UTC)
    end = datetime(2026, 3, 5, 9, 59, 59, tzinfo=UTC)
    assert timecalc.duration_seconds(start, end) == 3599


def _code(exc: pytest.ExceptionInfo[Unprocessable]) -> str:
    return exc.value.code


def test_end_must_be_after_start() -> None:
    start = NOW - timedelta(hours=2)
    with pytest.raises(Unprocessable) as exc:
        timecalc.validate_interval(start, start, NOW)
    assert _code(exc) == "invalid_time_range"
    with pytest.raises(Unprocessable) as exc:
        timecalc.validate_interval(start, start - timedelta(seconds=1), NOW)
    assert _code(exc) == "invalid_time_range"


def test_max_24_hours() -> None:
    start = NOW - timedelta(days=3)
    timecalc.validate_interval(start, start + timedelta(hours=24), NOW)  # justo 24 h: válido
    with pytest.raises(Unprocessable) as exc:
        timecalc.validate_interval(start, start + timedelta(hours=24, seconds=1), NOW)
    assert _code(exc) == "entry_too_long"


def test_cannot_end_in_future_beyond_tolerance() -> None:
    timecalc.validate_interval(NOW - timedelta(hours=1), NOW + timedelta(minutes=5), NOW)
    with pytest.raises(Unprocessable) as exc:
        timecalc.validate_interval(NOW - timedelta(hours=1), NOW + timedelta(minutes=6), NOW)
    assert _code(exc) == "entry_in_future"


def test_cannot_start_in_future() -> None:
    with pytest.raises(Unprocessable) as exc:
        timecalc.validate_start(NOW + timedelta(hours=1), NOW)
    assert _code(exc) == "entry_in_future"
