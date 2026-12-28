"""Actividades: creación, estados, tarifas y totales calculados (tasks.spec.md)."""

import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import Conflict, Unprocessable
from app.domain import billing
from app.modules.companies import service as companies
from app.modules.companies.schemas import CompanyRef
from app.modules.tasks.models import CLOSED_STATUSES, Task
from app.modules.tasks.rules import (
    get_owned_task,
    insert_at,
    lock_order,
    place_in_group,
    transition,
)
from app.modules.tasks.schemas import TaskCreate, TaskMove, TaskOut, TaskUpdate
from app.modules.time_entries import service as entries
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import User


@dataclass
class _Totals:
    tracked_seconds: int = 0
    amounts: list[Decimal] = field(default_factory=list)
    entries_count: int = 0
    is_running: bool = False
    first_started_at: datetime | None = None
    last_ended_at: datetime | None = None


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_tasks(
    db: Session,
    user: User,
    *,
    company_id: uuid.UUID | None,
    statuses: list[str],
    q: str | None,
    limit: int,
    offset: int,
) -> tuple[list[TaskOut], int]:
    query = select(Task).where(Task.user_id == user.id)
    if company_id is not None:
        query = query.where(Task.company_id == company_id)
    if statuses:
        query = query.where(Task.status.in_(statuses))
    if q:
        pattern = f"%{_escape_like(q)}%"
        query = query.where(
            or_(
                Task.title.ilike(pattern, escape="\\"), Task.description.ilike(pattern, escape="\\")
            )
        )
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    tasks = db.scalars(
        query.order_by(
            Task.status.in_(CLOSED_STATUSES),
            Task.position.asc().nulls_last(),
            Task.created_at,
            Task.id,
        )
        .limit(limit)
        .offset(offset)
    ).all()
    return serialize_many(db, tasks), total


def create_task(db: Session, user: User, data: TaskCreate) -> TaskOut:
    lock_order(db, user)
    company = companies.get_owned(db, user, data.company_id)
    companies.ensure_active(company)
    task = Task(
        user_id=user.id,
        company=company,
        title=data.title,
        description=data.description,
        hourly_rate=data.hourly_rate,
        due_date=data.due_date,
        priority=data.priority,
    )
    place_in_group(db, user, task)
    transition(task, data.status, clock.now())
    db.add(task)
    if data.initial_entry is not None:
        initial = data.initial_entry
        # Misma transacción: si el registro no es válido, la actividad tampoco se crea.
        entries.add_entry(
            db,
            user,
            task,
            initial.started_at,
            initial.ended_at,
            billable=initial.billable,
            notes=initial.notes,
        )
    db.commit()
    return serialize(db, task)


def _has_entries(db: Session, task_id: uuid.UUID) -> bool:
    return db.scalar(select(TimeEntry.id).where(TimeEntry.task_id == task_id).limit(1)) is not None


def update_task(db: Session, user: User, task_id: uuid.UUID, data: TaskUpdate) -> TaskOut:
    if data.priority is not None:
        lock_order(db, user)
    task = get_owned_task(db, user, task_id)
    fields = data.model_fields_set

    if data.company_id is not None and data.company_id != task.company_id:
        company = companies.get_owned(db, user, data.company_id)
        companies.ensure_active(company)
        if company.currency != task.company.currency and _has_entries(db, task.id):
            raise Conflict(
                "La empresa elegida factura en otra moneda y esta actividad ya tiene horas "
                "registradas.",
                code="currency_mismatch",
            )
        task.company = company
    if data.title is not None:
        task.title = data.title
    if "description" in fields:
        task.description = data.description
    if "due_date" in fields:
        task.due_date = data.due_date
    if "hourly_rate" in fields:
        task.hourly_rate = data.hourly_rate  # None = vuelve a heredar la tarifa de la empresa
    if data.status is not None and data.status != task.status:
        running = entries.get_running(db, user)
        if data.status == "cancelled" and running is not None and running.task_id == task.id:
            raise Conflict(
                "Detén el cronómetro de esta actividad antes de cancelarla.", code="timer_running"
            )
        transition(task, data.status, clock.now())

    if data.priority is not None and data.priority != task.priority:
        task.priority = data.priority
        place_in_group(db, user, task)

    if data.apply_rate_to_entries:
        # Re-tarificación explícita solicitada por el usuario (nunca automática).
        db.flush()
        new_rate = task.effective_hourly_rate
        for entry in db.scalars(select(TimeEntry).where(TimeEntry.task_id == task.id)):
            entry.hourly_rate = new_rate
    db.commit()
    db.refresh(task)
    return serialize(db, task)


def move_task(db: Session, user: User, task_id: uuid.UUID, data: TaskMove) -> None:
    """Deja la actividad justo antes o después de otra; las demás no cambian entre sí."""
    lock_order(db, user)
    task = get_owned_task(db, user, task_id)
    target = get_owned_task(db, user, data.target_id)
    if task.id == target.id:
        raise Unprocessable("Elige otra actividad como destino.")
    if task.status in CLOSED_STATUSES or target.status in CLOSED_STATUSES:
        raise Unprocessable("Las actividades entregadas o canceladas no se mueven.")
    assert target.position is not None  # `lock_order` colocó las que no tenían puesto
    insert_at(db, user, task, target.position + (data.side == "after"))
    task.moved = True
    db.commit()


def delete_task(db: Session, user: User, task_id: uuid.UUID) -> None:
    db.delete(get_owned_task(db, user, task_id))  # registros en cascada (BD)
    db.commit()


# ── Serialización con totales ───────────────────────────────────────────────


def _totals(db: Session, task_ids: list[uuid.UUID]) -> dict[uuid.UUID, _Totals]:
    totals: dict[uuid.UUID, _Totals] = defaultdict(_Totals)
    if not task_ids:
        return totals
    rows = db.scalars(select(TimeEntry).where(TimeEntry.task_id.in_(task_ids))).unique()
    for entry in rows:
        t = totals[entry.task_id]
        t.entries_count += 1
        if t.first_started_at is None or entry.started_at < t.first_started_at:
            t.first_started_at = entry.started_at
        if entry.ended_at is None:
            t.is_running = True
            continue
        if t.last_ended_at is None or entry.ended_at > t.last_ended_at:
            t.last_ended_at = entry.ended_at
        if entry.billable:
            t.tracked_seconds += entry.duration_seconds or 0
            t.amounts.append(entry.amount or Decimal(0))
    return totals


def serialize_many(db: Session, tasks: Sequence[Task]) -> list[TaskOut]:
    totals = _totals(db, [t.id for t in tasks])
    result = []
    for task in tasks:
        t = totals[task.id]
        result.append(
            TaskOut(
                id=task.id,
                title=task.title,
                status=task.status,
                company=CompanyRef.model_validate(task.company),
                priority=task.priority,
                description=task.description,
                hourly_rate=task.hourly_rate,
                effective_hourly_rate=task.effective_hourly_rate,
                due_date=task.due_date,
                completed_at=task.completed_at,
                delivered_at=task.delivered_at,
                tracked_seconds=t.tracked_seconds,
                amount=billing.sum_amounts(t.amounts, task.company.currency),
                entries_count=t.entries_count,
                is_running=t.is_running,
                first_started_at=t.first_started_at,
                last_ended_at=t.last_ended_at,
                created_at=task.created_at,
                updated_at=task.updated_at,
            )
        )
    return result


def serialize(db: Session, task: Task) -> TaskOut:
    return serialize_many(db, [task])[0]
