"""Registro de todos los modelos (necesario para Alembic y para resolver relaciones)."""

from app.core.db import Base
from app.core.rate_limit import rate_limit_hits
from app.modules.admin.models import AdminAuditLog
from app.modules.auth.models import AuthSession, EmailVerificationToken, PasswordResetToken
from app.modules.companies.models import Company
from app.modules.planning.models import PlannedEvent
from app.modules.reports.models import ReportShare
from app.modules.tasks.models import Task
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import User

__all__ = [
    "AdminAuditLog",
    "AuthSession",
    "Base",
    "Company",
    "EmailVerificationToken",
    "PasswordResetToken",
    "PlannedEvent",
    "ReportShare",
    "Task",
    "TimeEntry",
    "User",
    "rate_limit_hits",
]
