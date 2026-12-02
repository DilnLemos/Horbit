"""AC-TIME-01: importes exactos y política de redondeo (ADR-006).

Los valores esperados se calculan a mano en cada prueba, no con la función bajo prueba.
"""

from decimal import Decimal

import pytest

from app.domain.billing import entry_amount, hours_decimal, sum_amounts


@pytest.mark.parametrize(
    ("rate", "seconds", "currency", "expected"),
    [
        ("50000", 90 * 60, "COP", "75000"),  # 1 h 30 min
        ("50000", 20 * 60, "COP", "16667"),  # 16.666,67 → half-up → 16.667
        ("36000", 1, "COP", "10"),  # 1 segundo
        ("50000", 0, "COP", "0"),
        ("45000", 60 * 60 + 1, "COP", "45013"),  # 45.012,5 → 45.013 (half-up)
        ("33.33", 67 * 60, "USD", "37.22"),  # 37,2185 → 37,22
        ("10.00", 30, "EUR", "0.08"),  # 0,0833 → 0,08
        # 999.999.999.999,99 × 24 h = 23.999.999.999.999,76 → al peso: 24.000.000.000.000
        ("999999999999.99", 24 * 3600, "COP", "24000000000000"),
    ],
)
def test_entry_amount(rate: str, seconds: int, currency: str, expected: str) -> None:
    assert entry_amount(Decimal(rate), seconds, currency) == Decimal(expected)


def test_amount_is_decimal_never_float() -> None:
    assert isinstance(entry_amount(Decimal("50000"), 1234, "COP"), Decimal)


def test_totals_sum_rounded_entries() -> None:
    # Tres registros de 20 min a 50.000: cada uno 16.667 → total 50.001 (documentado en ADR-006).
    amounts = [entry_amount(Decimal("50000"), 20 * 60, "COP") for _ in range(3)]
    assert sum_amounts(amounts, "COP") == Decimal("50001")


def test_sum_of_nothing_is_zero() -> None:
    assert sum_amounts([], "USD") == Decimal("0.00")


@pytest.mark.parametrize("seconds", [-1])
def test_negative_duration_rejected(seconds: int) -> None:
    with pytest.raises(ValueError):
        entry_amount(Decimal("1000"), seconds, "COP")


def test_negative_rate_rejected() -> None:
    with pytest.raises(ValueError):
        entry_amount(Decimal("-1"), 60, "COP")


def test_unsupported_currency() -> None:
    with pytest.raises(ValueError):
        entry_amount(Decimal("1"), 60, "BTC")


def test_hours_decimal_for_display() -> None:
    assert hours_decimal(8400) == Decimal("2.33")
    assert hours_decimal(5400) == Decimal("1.50")
