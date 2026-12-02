"""Tipos y bases comunes de los esquemas Pydantic de la API."""

from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, PlainSerializer

from app.domain import timecalc
from app.domain.billing import MAX_RATE

Currency = Literal["COP", "USD", "EUR"]


class RequestModel(BaseModel):
    """Cuerpos de entrada: sin campos desconocidos y con espacios recortados."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ResponseModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


def _two_places(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"))


# Dinero de entrada: decimal no negativo con 2 decimales como máximo (se normaliza a 2).
MoneyIn = Annotated[
    Decimal,
    Field(ge=0, le=MAX_RATE, max_digits=14, decimal_places=2),
    AfterValidator(_two_places),
]


def _money_str(value: Decimal) -> str:
    return format(value, "f")


# Dinero de salida: siempre string (nunca float) para no perder precisión en JSON.
MoneyOut = Annotated[Decimal, PlainSerializer(_money_str, return_type=str, when_used="always")]

# Instante de entrada: obligatoriamente con zona; se normaliza a UTC truncado al segundo.
InstantIn = Annotated[AwareDatetime, AfterValidator(timecalc.normalize_instant)]


def _blank_to_none(value: str | None) -> str | None:
    return value or None


# Texto opcional: una cadena vacía se guarda como NULL.
OptionalText = Annotated[str | None, AfterValidator(_blank_to_none)]
