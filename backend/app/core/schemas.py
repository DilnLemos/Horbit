"""Tipos y bases comunes de los esquemas Pydantic de la API."""

from decimal import Decimal
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    model_validator,
)
from pydantic_core import PydanticCustomError

from app.domain import timecalc
from app.domain.billing import MAX_RATE

Currency = Literal["COP", "USD", "EUR"]


class RequestModel(BaseModel):
    """Cuerpos de entrada: sin campos desconocidos y con espacios recortados."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @model_validator(mode="before")
    @classmethod
    def _reject_nul(cls, data: Any) -> Any:
        # PostgreSQL no admite el carácter NUL en textos: se rechaza como 422 en vez de un 500.
        if _contains_nul(data):
            raise PydanticCustomError("nul_character", NUL_MESSAGE)
        return data


NUL_MESSAGE = "El texto contiene caracteres no permitidos."


def _contains_nul(value: Any) -> bool:
    if isinstance(value, str):
        return "\x00" in value
    if isinstance(value, dict):
        return any(_contains_nul(v) for v in value.values())
    if isinstance(value, list | tuple):
        return any(_contains_nul(v) for v in value)
    return False


def no_nul(value: str | None) -> str | None:
    """Validador para textos que llegan por query string."""
    if value is not None and "\x00" in value:
        raise PydanticCustomError("nul_character", NUL_MESSAGE)
    return value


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


# Textos opcionales con longitud máxima: la longitud se valida sobre el texto y, después,
# una cadena vacía se guarda como NULL.
Text40 = Annotated[Annotated[str, Field(max_length=40)] | None, AfterValidator(_blank_to_none)]
Text2000 = Annotated[Annotated[str, Field(max_length=2000)] | None, AfterValidator(_blank_to_none)]
Text5000 = Annotated[Annotated[str, Field(max_length=5000)] | None, AfterValidator(_blank_to_none)]
