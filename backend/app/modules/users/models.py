import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import CheckConstraint, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin, new_id

DEFAULT_TIMEZONE = "America/Bogota"
DEFAULT_PREFERENCES: dict[str, Any] = {
    "time_format": "24h",
    "week_starts_on": "monday",
    "calendar_view": "week",
    "timer_reminder_enabled": True,
    "timer_reminder_minutes": 120,
    "timer_chime_enabled": True,
    "blocks_reminder_enabled": False,
    "blocks_reminder_time": "18:00",
}

# Roles (admin.spec.md). El rol es una columna: con dos valores no hace falta una tabla de permisos.
ROLE_USER = "user"
ROLE_ADMIN = "admin"
ROLES = (ROLE_USER, ROLE_ADMIN)


class User(TimestampMixin, Base):
    __tablename__ = "users"
    __table_args__ = (
        Index("uq_users_email_lower", text("lower(email)"), unique=True),
        CheckConstraint("role IN ('user', 'admin')", name="role"),
    )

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
    # Instante en que se confirmó el correo; NULL = sin verificar (no bloquea el uso).
    email_verified_at: Mapped[datetime | None]
    role: Mapped[str] = mapped_column(Text, default=ROLE_USER, server_default=ROLE_USER)
    # Cuenta suspendida por un administrador: no puede iniciar sesión ni usar sesiones abiertas.
    suspended_at: Mapped[datetime | None]
    # Última actividad conocida: registro, inicio de sesión o el toque horario de la sesión.
    last_seen_at: Mapped[datetime | None]
    # Último corte diario cubierto por el correo de bloques sin registrar.
    blocks_reminder_cut_at: Mapped[datetime | None]

    @property
    def is_admin(self) -> bool:
        return self.role == ROLE_ADMIN and self.suspended_at is None

    @property
    def effective_preferences(self) -> dict[str, Any]:
        return {**DEFAULT_PREFERENCES, **(self.preferences or {})}
