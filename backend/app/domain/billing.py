"""Cálculo de importes. Única fuente de verdad del dinero en Horbit (ADR-006).

- Las tarifas son `Decimal` con 2 decimales.
- El importe de un registro se calcula con precisión completa y se redondea UNA vez,
  a la unidad mínima de la moneda, con ROUND_HALF_UP.
- Los totales suman importes ya redondeados: así la suma de las filas de un reporte
  es exactamente su total.
"""

from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal

SECONDS_PER_HOUR = Decimal(3600)

# Decimales usados al cobrar en cada moneda soportada.
CURRENCY_DECIMALS: dict[str, int] = {"COP": 0, "USD": 2, "EUR": 2}
SUPPORTED_CURRENCIES: tuple[str, ...] = tuple(CURRENCY_DECIMALS)
DEFAULT_CURRENCY = "COP"

MAX_RATE = Decimal("999999999999.99")


def currency_quantum(currency: str) -> Decimal:
    try:
        decimals = CURRENCY_DECIMALS[currency]
    except KeyError as exc:
        raise ValueError(f"Moneda no soportada: {currency}") from exc
    return Decimal(1).scaleb(-decimals)


def entry_amount(hourly_rate: Decimal, duration_seconds: int, currency: str) -> Decimal:
    """Importe de un registro: tarifa × horas, redondeado a la unidad de la moneda."""
    if duration_seconds < 0:
        raise ValueError("La duración no puede ser negativa.")
    if hourly_rate < 0:
        raise ValueError("La tarifa no puede ser negativa.")
    raw = hourly_rate * Decimal(duration_seconds) / SECONDS_PER_HOUR
    return raw.quantize(currency_quantum(currency), rounding=ROUND_HALF_UP)


def sum_amounts(amounts: Iterable[Decimal], currency: str) -> Decimal:
    """Suma de importes ya redondeados, expresada con los decimales de la moneda."""
    total = sum(amounts, start=Decimal(0))
    return total.quantize(currency_quantum(currency), rounding=ROUND_HALF_UP)


def hours_decimal(duration_seconds: int) -> Decimal:
    """Horas con 2 decimales, solo para presentación (nunca para calcular importes)."""
    return (Decimal(duration_seconds) / SECONDS_PER_HOUR).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
