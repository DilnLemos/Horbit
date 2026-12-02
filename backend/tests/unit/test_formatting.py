"""Formato es-CO del PDF."""

from datetime import UTC, date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.modules.reports import formatting as fmt

BOGOTA = ZoneInfo("America/Bogota")


def test_money_formats() -> None:
    assert fmt.money(Decimal("1234567"), "COP") == "$ 1.234.567"
    assert fmt.money(Decimal("0"), "COP") == "$ 0"
    assert fmt.money(Decimal("1234.5"), "USD") == "US$ 1.234,50"
    assert fmt.money(Decimal("37.22"), "EUR") == "€ 37,22"


def test_duration_and_hours() -> None:
    assert fmt.duration(8400) == "2:20:00"
    assert fmt.duration(3599) == "0:59:59"
    assert fmt.duration(100 * 3600 + 61) == "100:01:01"
    assert fmt.hours_decimal(8400) == "2,33 h"
    assert fmt.hours_decimal(4_500_000) == "1.250,00 h"


def test_dates_and_times() -> None:
    instant = datetime(2026, 3, 5, 19, 5, tzinfo=UTC)  # 14:05 en Bogotá
    assert fmt.day(date(2026, 3, 5)) == "05/03/2026"
    assert fmt.clock_time(instant, BOGOTA, "24h") == "14:05"
    assert fmt.clock_time(instant, BOGOTA, "12h") == "2:05 p. m."
    midnight = datetime(2026, 3, 5, 5, 0, tzinfo=UTC)  # 00:00 en Bogotá
    assert fmt.clock_time(midnight, BOGOTA, "12h") == "12:00 a. m."


def test_money_rounds_half_up_like_the_calculation() -> None:
    # Misma política que billing.entry_amount: 0,5 peso sube a 1 (half-even daría 0).
    assert fmt.money(Decimal("0.5"), "COP") == "$ 1"
    assert fmt.money(Decimal("2.5"), "COP") == "$ 3"


def test_rate_keeps_cents_when_present() -> None:
    assert fmt.rate(Decimal("50000.50"), "COP") == "$ 50.000,50"
    assert fmt.rate(Decimal("50000.00"), "COP") == "$ 50.000"
    assert fmt.rate(Decimal("40.00"), "USD") == "US$ 40,00"


def test_pdf_header_text_is_truncated_to_fit() -> None:
    from reportlab.pdfbase.pdfmetrics import stringWidth

    from app.modules.reports.pdf import _fit

    long = "Cuenta de cobro · " + "Empresa con un nombre larguísimo " * 6
    fitted = _fit(long, "Helvetica", 8, 200)
    assert fitted.endswith("…")
    assert stringWidth(fitted, "Helvetica", 8) <= 200
    assert _fit("Corto", "Helvetica", 8, 200) == "Corto"
