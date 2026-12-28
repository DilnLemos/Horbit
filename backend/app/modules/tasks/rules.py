"""Reglas básicas de actividades compartidas por varios módulos (sin dependencias de servicios)."""

import uuid
from datetime import datetime

from sqlalchemy import ColumnElement, UnaryExpression, select, update
from sqlalchemy.orm import Session

from app.core.errors import NotFound, Unprocessable
from app.modules.tasks.models import TASK_PRIORITIES, Task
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


def lock_order(db: Session, user: User) -> None:
    """Pone en serie los cambios de orden de la cuenta y coloca las filas sin puesto.

    Se llama antes de cargar la actividad: lo leído antes del bloqueo puede estar viejo.
    """
    db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    pending = db.scalars(
        select(Task)
        .where(Task.user_id == user.id, Task.position.is_(None))
        .order_by(Task.created_at, Task.id)
    ).all()
    for task in pending:
        place_in_group(db, user, task)
        db.flush()
    for task in pending:
        db.expire(task, ["position"])  # las siguientes la desplazaron en la base


def place_in_group(db: Session, user: User, task: Task) -> None:
    """Deja la actividad al final del grupo de su prioridad; deja de contar como movida."""
    task.priority = task.priority or "medium"
    task.moved = False
    rank = TASK_PRIORITIES.index(task.priority)

    def find(order: UnaryExpression[int | None], *where: ColumnElement[bool]) -> int | None:
        return db.scalar(
            select(Task.position)
            .where(
                Task.user_id == user.id,
                Task.position.is_not(None),
                Task.id.is_distinct_from(task.id),
                *where,
            )
            .order_by(order)
            .limit(1)
        )

    unmoved = Task.moved.is_(False)
    first, final = Task.position.asc(), Task.position.desc()
    if (last := find(final, Task.priority == task.priority, unmoved)) is not None:
        position = last + 1
    elif (
        lower := find(first, Task.priority.in_(TASK_PRIORITIES[rank + 1 :]), unmoved)
    ) is not None:
        position = lower
    elif (last := find(final, Task.priority.in_(TASK_PRIORITIES[: rank + 1]))) is not None:
        position = last + 1
    else:
        position = 1
    insert_at(db, user, task, position)


def insert_at(db: Session, user: User, task: Task, position: int) -> None:
    """Abre hueco en `position` y pone ahí la actividad. No hace `commit`."""
    db.execute(
        update(Task)
        .where(
            Task.user_id == user.id,
            Task.position >= position,
            Task.id.is_distinct_from(task.id),
        )
        # `updated_at` se conserva: desplazarse no es modificar la actividad.
        .values(position=Task.position + 1, updated_at=Task.updated_at)
        .execution_options(synchronize_session=False)
    )
    task.position = position
