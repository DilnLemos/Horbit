import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, EmailStr, Field

from app.core.schemas import (
    Currency,
    MoneyIn,
    MoneyOut,
    OptionalText,
    RequestModel,
    ResponseModel,
)
from app.modules.companies.models import COMPANY_COLORS


def _check_color(value: str | None) -> str | None:
    if value is None:
        return None
    color = value.upper()
    if color not in COMPANY_COLORS:
        raise ValueError("Elige un color de la paleta de Horbit.")
    return color


Color = Annotated[str | None, AfterValidator(_check_color)]
OptionalEmail = Annotated[EmailStr | None, Field(max_length=254)]


class CompanyCreate(RequestModel):
    name: str = Field(min_length=1, max_length=120)
    tax_id: Annotated[OptionalText, Field(max_length=40)] = None
    email: OptionalEmail = None
    description: Annotated[OptionalText, Field(max_length=2000)] = None
    default_hourly_rate: MoneyIn | None = None
    currency: Currency | None = None
    color: Color = None


class CompanyUpdate(RequestModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    tax_id: Annotated[OptionalText, Field(max_length=40)] = None
    email: OptionalEmail = None
    description: Annotated[OptionalText, Field(max_length=2000)] = None
    default_hourly_rate: MoneyIn | None = None
    currency: Currency | None = None
    color: Color = None


class CompanyRef(ResponseModel):
    id: uuid.UUID
    name: str
    color: str
    currency: Currency
    status: Literal["active", "archived"]


class CompanyStats(ResponseModel):
    tasks_count: int
    open_tasks_count: int
    month_seconds: int
    month_amount: MoneyOut


class CompanyOut(CompanyRef):
    tax_id: str | None
    email: str | None
    description: str | None
    default_hourly_rate: MoneyOut
    archived_at: datetime | None
    created_at: datetime
    updated_at: datetime
    stats: CompanyStats


class CompanyList(ResponseModel):
    items: list[CompanyOut]
