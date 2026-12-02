"""Consultas compartidas sobre registros de tiempo.

Define en UN solo lugar qué registros cuentan para horas facturables e importes:
terminados, facturables y de actividades no canceladas (time-tracking.spec.md, ADR-008).
Lo usan actividades, empresas, dashboard y reportes.
"""

import uuid
from collections.abc import Iterable, Sequence
from datetime import datetime

from sqlalchemy import ColumnElement, and_, select
from sqlalchemy.orm import Session

from app.modules.tasks.models import Task
from app.modules.time_entries.models import TimeEntry


def billable_condition() -> ColumnElement[bool]:
    return and_(
        TimeEntry.ended_at.is_not(None),
        TimeEntry.billable.is_(True),
        Task.status != "cancelled",
    )


def billable_entries(
    db: Session,
    user_id: uuid.UUID,
    *,
    start: datetime | None = None,
    end: datetime | None = None,
    company_id: uuid.UUID | None = None,
    task_ids: Iterable[uuid.UUID] | None = None,
) -> Sequence[TimeEntry]:
    """Registros facturables del usuario atribuidos por su inicio al intervalo [start, end)."""
    query = (
        select(TimeEntry)
        .join(Task, TimeEntry.task_id == Task.id)
        .where(TimeEntry.user_id == user_id, billable_condition())
        .order_by(TimeEntry.started_at, TimeEntry.id)
    )
    if start is not None:
        query = query.where(TimeEntry.started_at >= start)
    if end is not None:
        query = query.where(TimeEntry.started_at < end)
    if company_id is not None:
        query = query.where(Task.company_id == company_id)
    if task_ids is not None:
        query = query.where(TimeEntry.task_id.in_(list(task_ids)))
    return db.scalars(query).unique().all()
