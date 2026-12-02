"""Formato colombiano (es-CO) para el PDF: moneda, duraciones, fechas y horas."""

from datetime import date, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from app.domain import billing

CURRENCY_SYMBOLS = {"COP": "$", "USD": "US$", "EUR": "€"}


def money(amount: Decimal, currency: str) -> str:
    decimals = billing.CURRENCY_DECIMALS[currency]
    value = amount.quantize(billing.currency_quantum(currency))
    text = f"{value:,.{decimals}f}".replace(",", "§").replace(".", ",").replace("§", ".")
    return f"{CURRENCY_SYMBOLS[currency]} {text}"


def duration(seconds: int) -> str:
    """H:MM:SS sin redondear (los segundos se conservan)."""
    hours, rest = divmod(seconds, 3600)
    minutes, secs = divmod(rest, 60)
    return f"{hours}:{minutes:02d}:{secs:02d}"


def hours_decimal(seconds: int) -> str:
    return (
        f"{billing.hours_decimal(seconds):,.2f}".replace(",", "§")
        .replace(".", ",")
        .replace("§", ".")
        + " h"
    )


def day(value: date) -> str:
    return value.strftime("%d/%m/%Y")


def clock_time(instant: datetime, zone: ZoneInfo, time_format: str) -> str:
    local = instant.astimezone(zone)
    if time_format == "12h":
        hour = local.hour % 12 or 12
        suffix = "a. m." if local.hour < 12 else "p. m."
        return f"{hour}:{local.minute:02d} {suffix}"
    return local.strftime("%H:%M")
