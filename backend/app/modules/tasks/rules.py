"""Reglas básicas de actividades compartidas por varios módulos (sin dependencias de servicios)."""

import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from app.core.errors import NotFound, Unprocessable
from app.modules.tasks.models import Task
from app.modules.users.models import User


def get_owned_task(db: Session, user: User, task_id: uuid.UUID) -> Task:
    task = db.get(Task, task_id)
    if task is None or task.user_id != user.id:
        raise NotFound("No encontramos esa actividad.")
    return task


def ensure_can_log_time(task: Task) -> None:
    """Una actividad acepta nuevo tiempo si no está cancelada y su empresa está activa."""
    if task.status == "cancelled":
        raise Unprocessable(
            "La actividad está cancelada. Cambia su estado para registrar tiempo.",
            code="task_cancelled",
        )
    if not task.company.is_active:
        raise Unprocessable(
            "La empresa está archivada. Reactívala para registrar nuevo trabajo.",
            code="company_archived",
        )


def transition(task: Task, status: str, now: datetime) -> None:
    """Cambia el estado manteniendo coherentes las marcas del ciclo de vida (ADR-008)."""
    task.status = status
    if status in ("completed", "delivered"):
        task.completed_at = task.completed_at or now
    else:
        task.completed_at = None
    task.delivered_at = (task.delivered_at or now) if status == "delivered" else None
