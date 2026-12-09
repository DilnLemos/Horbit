"""Esquemas del panel de administración (admin.spec.md).

Solo METADATOS de las cuentas, nunca su contenido: cada campo se declara de forma explícita y se
rellena a mano desde columnas seleccionadas una a una (nada de volcar el modelo `User`). Quedan
fuera, entre otros, el hash de la contraseña, el documento, tarifas e importes, preferencias,
nombres de empresas y actividades, notas de los registros y tokens o enlaces de restablecimiento.
"""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.core.schemas import RequestModel

Role = Literal["user", "admin"]
UserStatus = Literal["all", "active", "suspended"]
UserSort = Literal["created_at", "last_seen_at", "email"]
SortOrder = Literal["asc", "desc"]
AuditAction = Literal["suspend", "reactivate", "revoke_sessions", "password_reset", "role_change"]

MAX_PAGE_SIZE = 100
DEFAULT_PAGE_SIZE = 25


class AdminOut(BaseModel):
    """Base de las respuestas: sin `from_attributes`, todo se construye campo a campo."""


class SignupDay(AdminOut):
    date: date
    count: int


class OverviewOut(AdminOut):
    users_total: int
    admins_total: int
    suspended_total: int
    active_7d: int
    active_30d: int
    signups_last_30d: list[SignupDay]
    time_entries_total: int
    hours_tracked_total: float
    companies_total: int
    tasks_total: int


class AdminUserOut(AdminOut):
    id: uuid.UUID
    email: str
    full_name: str
    role: Role
    created_at: datetime
    last_seen_at: datetime | None
    suspended_at: datetime | None
    terms_version: str | None
    terms_accepted_at: datetime | None
    companies_count: int
    tasks_count: int
    time_entries_count: int
    hours_tracked: float
    active_sessions: int


class AdminUserPage(AdminOut):
    items: list[AdminUserOut]
    total: int
    page: int
    page_size: int


class AdminSessionOut(AdminOut):
    id: uuid.UUID
    created_at: datetime
    last_seen_at: datetime
    expires_at: datetime
    user_agent: str | None


class AuditEntryOut(AdminOut):
    id: uuid.UUID
    created_at: datetime
    action: str
    actor_id: uuid.UUID | None
    actor_email: str
    target_user_id: uuid.UUID | None
    # Correo ACTUAL del usuario afectado (no una copia): null si ya borró su cuenta.
    target_email: str | None
    details: dict[str, Any]


class AuditPage(AdminOut):
    items: list[AuditEntryOut]
    total: int
    page: int
    page_size: int


class AdminUserDetail(AdminUserOut):
    sessions: list[AdminSessionOut]
    audit: list[AuditEntryOut]


class SuspendIn(RequestModel):
    # Recortado por RequestModel (str_strip_whitespace) antes de comprobar la longitud.
    reason: str = Field(min_length=3, max_length=500)


class RoleIn(RequestModel):
    role: Role


class AdminMessageOut(AdminOut):
    message: str
