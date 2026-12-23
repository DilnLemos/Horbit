import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, Field

from app.core.schemas import Currency, MoneyIn, MoneyOut, RequestModel, ResponseModel, Text40
from app.domain.periods import is_valid_timezone
from app.modules.users.models import User


def _check_timezone(value: str) -> str:
    if not is_valid_timezone(value):
        raise ValueError("Zona horaria no válida.")
    return value


ReminderMinutes = Annotated[int, Field(ge=30, le=1380)]
ClockTime = Annotated[str, Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]

TimezoneName = Annotated[str, Field(max_length=64), AfterValidator(_check_timezone)]


class Preferences(ResponseModel):
    time_format: Literal["24h", "12h"] = "24h"
    week_starts_on: Literal["monday", "sunday"] = "monday"
    calendar_view: Literal["month", "week", "day"] = "week"
    timer_reminder_enabled: bool = True
    timer_reminder_minutes: int = 120
    timer_chime_enabled: bool = True
    blocks_reminder_enabled: bool = False
    blocks_reminder_time: str = "18:00"


class PreferencesUpdate(RequestModel):
    time_format: Literal["24h", "12h"] | None = None
    week_starts_on: Literal["monday", "sunday"] | None = None
    calendar_view: Literal["month", "week", "day"] | None = None
    timer_reminder_enabled: bool | None = None
    timer_reminder_minutes: ReminderMinutes | None = None
    timer_chime_enabled: bool | None = None
    blocks_reminder_enabled: bool | None = None
    blocks_reminder_time: ClockTime | None = None


class UserOut(ResponseModel):
    id: uuid.UUID
    email: str
    full_name: str
    document_id: str | None
    default_hourly_rate: MoneyOut
    currency: Currency
    timezone: str
    preferences: Preferences
    created_at: datetime
    role: Literal["user", "admin"]
    email_verified_at: datetime | None


class UserUpdate(RequestModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    document_id: Text40 = None
    default_hourly_rate: MoneyIn | None = None
    currency: Currency | None = None
    timezone: TimezoneName | None = None
    preferences: PreferencesUpdate | None = None


class DeleteAccountIn(RequestModel):
    # Sin longitud mínima: una contraseña corta simplemente no coincide.
    password: str = Field(min_length=1, max_length=128)


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        document_id=user.document_id,
        default_hourly_rate=user.default_hourly_rate,
        currency=user.currency,
        timezone=user.timezone,
        preferences=Preferences.model_validate(user.effective_preferences),
        created_at=user.created_at,
        role=user.role,
        email_verified_at=user.email_verified_at,
    )
