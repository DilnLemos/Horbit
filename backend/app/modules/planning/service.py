"""Eventos planificados, conversión a trabajo real y vista de calendario (calendar.spec.md)."""

import uuid
from collections.abc import Sequence
from datetime import date, datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import Conflict, NotFound, Unprocessable, field_error
from app.domain import periods, timecalc
from app.modules.companies import service as companies
from app.modules.companies.models import Company
from app.modules.companies.schemas import CompanyRef
from app.modules.planning.models import PlannedEvent
from app.modules.planning.schemas import (
    CalendarOut,
    ConvertIn,
    PlannedEventCreate,
    PlannedEventOut,
    PlannedEventUpdate,
)
from app.modules.tasks.models import Task
from app.modules.tasks.rules import get_owned_task, lock_order, place_in_group
from app.modules.tasks.schemas import TaskRef
from app.modules.time_entries import service as entries
from app.modules.time_entries.models import TimeEntry
from app.modules.time_entries.schemas import entry_out
from app.modules.users.models import User

MAX_EVENT_DURATION = timedelta(hours=24)
MAX_RANGE_DAYS = 62


def get_owned_event(db: Session, user: User, event_id: uuid.UUID) -> PlannedEvent:
    event = db.get(PlannedEvent, event_id)
    if event is None or event.user_id != user.id:
        raise NotFound("No encontramos ese evento planificado.")
    return event


def _validate_window(starts_at: datetime, ends_at: datetime) -> None:
    if ends_at <= starts_at:
        raise field_error("ends_at", "El fin debe ser posterior al inicio.")
    if ends_at - starts_at > MAX_EVENT_DURATION:
        raise field_error("ends_at", "Un bloque planificado no puede durar más de 24 horas.")


def _resolve_links(
    db: Session, user: User, company_id: uuid.UUID | None, task_id: uuid.UUID | None
) -> tuple[Company | None, Task | None]:
    if task_id is not None:
        task = get_owned_task(db, user, task_id)
        if company_id is not None and company_id != task.company_id:
            raise field_error("task_id", "La actividad no pertenece a la empresa elegida.")
        return task.company, task
    if company_id is not None:
        return companies.get_owned(db, user, company_id), None
    return None, None


def _range(user: User, from_date: date, to_date: date) -> periods.Period:
    periods.validated_range(from_date, to_date, MAX_RANGE_DAYS)
    return periods.period_between(from_date, to_date, periods.get_zone(user.timezone))


def _events_between(db: Session, user: User, period: periods.Period) -> Sequence[PlannedEvent]:
    return db.scalars(
        select(PlannedEvent)
        .where(
            PlannedEvent.user_id == user.id,
            PlannedEvent.starts_at < period.end,
            PlannedEvent.ends_at > period.start,
        )
        .order_by(PlannedEvent.starts_at)
    ).all()


def list_events(db: Session, user: User, from_date: date, to_date: date) -> list[PlannedEventOut]:
    return [event_out(e) for e in _events_between(db, user, _range(user, from_date, to_date))]


def create_event(db: Session, user: User, data: PlannedEventCreate) -> PlannedEvent:
    _validate_window(data.starts_at, data.ends_at)
    company, task = _resolve_links(db, user, data.company_id, data.task_id)
    event = PlannedEvent(
        user_id=user.id,
        title=data.title,
        notes=data.notes,
        starts_at=data.starts_at,
        ends_at=data.ends_at,
        company=company,
        task=task,
    )
    db.add(event)
    db.commit()
    return event


def update_event(
    db: Session, user: User, event_id: uuid.UUID, data: PlannedEventUpdate
) -> PlannedEvent:
    event = get_owned_event(db, user, event_id)
    fields = data.model_fields_set
    starts = data.starts_at or event.starts_at
    ends = data.ends_at or event.ends_at
    _validate_window(starts, ends)
    event.starts_at, event.ends_at = starts, ends
    if data.title is not None:
        event.title = data.title
    if "notes" in fields:
        event.notes = data.notes
    if "company_id" in fields or "task_id" in fields:
        company_id = data.company_id if "company_id" in fields else event.company_id
        task_id = data.task_id if "task_id" in fields else event.task_id
        if "company_id" in fields and "task_id" not in fields and company_id != event.company_id:
            task_id = None  # cambiar de empresa desvincula la actividad anterior
        event.company, event.task = _resolve_links(db, user, company_id, task_id)
    db.commit()
    db.refresh(event)
    return event


def delete_event(db: Session, user: User, event_id: uuid.UUID) -> None:
    db.delete(get_owned_event(db, user, event_id))
    db.commit()


def convert(
    db: Session, user: User, event_id: uuid.UUID, data: ConvertIn
) -> tuple[PlannedEvent, TimeEntry]:
    """Convierte un bloque planificado en trabajo real (registro o cronómetro)."""
    event = get_owned_event(db, user, event_id)
    if event.converted_entry_id is not None:
        raise Conflict("Este evento ya se registró como trabajo real.", code="already_converted")

    task = event.task
    if task is None and data.task_id is not None:
        task = get_owned_task(db, user, data.task_id)
    if task is None:
        lock_order(db, user)
        company = event.company
        if company is None and data.company_id is not None:
            company = companies.get_owned(db, user, data.company_id)
        if company is None:
            raise Unprocessable(
                "Elige una actividad o una empresa para registrar este evento.",
                code="task_required",
            )
        companies.ensure_active(company)
        task = Task(user_id=user.id, company=company, title=event.title, status="pending")
        place_in_group(db, user, task)
        db.add(task)

    if data.mode == "log":
        if event.ends_at > clock.now() + timecalc.FUTURE_TOLERANCE:
            raise Unprocessable(
                "El bloque aún no ha terminado. Usa «Iniciar cronómetro» para empezar ahora.",
                code="entry_in_future",
            )
        entry = entries.add_entry(
            db, user, task, event.starts_at, event.ends_at, notes=event.notes, source="planned"
        )
    else:
        entry = entries.start_timer_for_task(db, user, task, notes=event.notes, source="planned")

    event.task = task
    event.company = task.company
    event.converted_entry_id = entry.id
    db.commit()
    db.refresh(event)
    return event, entry


def calendar(db: Session, user: User, from_date: date, to_date: date) -> CalendarOut:
    period = _range(user, from_date, to_date)
    real = db.scalars(
        select(TimeEntry)
        .where(
            TimeEntry.user_id == user.id,
            TimeEntry.started_at < period.end,
            or_(TimeEntry.ended_at.is_(None), TimeEntry.ended_at > period.start),
        )
        .order_by(TimeEntry.started_at)
    ).unique()
    return CalendarOut(
        planned=[event_out(e) for e in _events_between(db, user, period)],
        entries=[entry_out(e) for e in real],
    )


def event_out(event: PlannedEvent) -> PlannedEventOut:
    return PlannedEventOut(
        id=event.id,
        title=event.title,
        notes=event.notes,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        company=CompanyRef.model_validate(event.company) if event.company else None,
        task=TaskRef.model_validate(event.task) if event.task else None,
        converted_entry_id=event.converted_entry_id,
        created_at=event.created_at,
        updated_at=event.updated_at,
    )
