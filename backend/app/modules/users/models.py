import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin, new_id

DEFAULT_TIMEZONE = "America/Bogota"
DEFAULT_PREFERENCES: dict[str, str] = {
    "time_format": "24h",
    "week_starts_on": "monday",
    "calendar_view": "week",
}


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (Index("uq_users_email_lower", text("lower(email)"), unique=True),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254))
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    document_id: Mapped[str | None] = mapped_column(String(40))
    default_hourly_rate: Mapped[Decimal] = mapped_column(default=Decimal("0.00"))
    currency: Mapped[str] = mapped_column(String(3), default="COP")
    timezone: Mapped[str] = mapped_column(String(64), default=DEFAULT_TIMEZONE)
    preferences: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=lambda: dict(DEFAULT_PREFERENCES)
    )
    # Prueba de la autorización de tratamiento de datos (Ley 1581/2012). NULL en cuentas
    # creadas antes de la política.
    terms_accepted_at: Mapped[datetime | None]
    terms_version: Mapped[str | None] = mapped_column(Text)

    @property
    def effective_preferences(self) -> dict[str, str]:
        return {**DEFAULT_PREFERENCES, **(self.preferences or {})}
