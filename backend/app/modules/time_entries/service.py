"""Registros de tiempo y cronómetro (time-tracking.spec.md)."""

import uuid
from collections.abc import Sequence
from datetime import UTC, date, datetime
from decimal import Decimal

from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import Conflict, DomainError, NotFound, Unprocessable, field_error
from app.domain import billing, periods, timecalc
from app.modules.companies import service as companies
from app.modules.tasks.models import Task
from app.modules.tasks.rules import (
    ensure_can_log_time,
    get_owned_task,
    lock_order,
    place_in_group,
    transition,
)
from app.modules.time_entries.models import OVERLAP_CONSTRAINT, RUNNING_INDEX, TimeEntry
from app.modules.time_entries.schemas import (
    QuoteIn,
    QuoteOut,
    TimeEntryCreate,
    TimeEntryUpdate,
    TimerStart,
    TimerStop,
)
from app.modules.users.models import User

TIMER_RUNNING = "Ya tienes un cronómetro en marcha. Detenlo antes de iniciar otro."
FAR_FUTURE = datetime.max.replace(tzinfo=UTC)


# ── Utilidades internas ─────────────────────────────────────────────────────


def _integrity_error(db: Session, exc: IntegrityError) -> DomainError:
    """Traduce las restricciones de tiempo de la BD (carreras) a errores de dominio."""
    db.rollback()
    constraint = getattr(getattr(exc.orig, "diag", None), "constraint_name", None)
    if constraint == OVERLAP_CONSTRAINT:
        return Conflict("Este registro se cruza con otro registro de tiempo.", code="time_overlap")
    if constraint == RUNNING_INDEX:
        return Conflict(TIMER_RUNNING, code="timer_already_running")
    raise exc


def _flush(db: Session) -> None:
    try:
        db.flush()
    except IntegrityError as exc:
        raise _integrity_error(db, exc) from exc


def _commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        raise _integrity_error(db, exc) from exc


def _assert_no_overlap(
    db: Session,
    user: User,
    start: datetime,
    end: datetime | None,
    exclude_id: uuid.UUID | None = None,
) -> None:
    """Prohíbe solapes con otros registros del usuario (rango semiabierto [inicio, fin))."""
    query = select(TimeEntry).where(
        TimeEntry.user_id == user.id,
        TimeEntry.started_at < (end or FAR_FUTURE),
        or_(TimeEntry.ended_at.is_(None), TimeEntry.ended_at > start),
    )
    if exclude_id is not None:
        query = query.where(TimeEntry.id != exclude_id)
    other = db.scalars(query.order_by(TimeEntry.started_at).limit(1)).first()
    if other is None:
        return
    zone = periods.get_zone(user.timezone)
    since = other.started_at.astimezone(zone).strftime("%d/%m %H:%M")
    until = other.ended_at.astimezone(zone).strftime("%H:%M") if other.ended_at else "ahora"
    raise Conflict(
        f"Se cruza con «{other.task.title}» ({since} – {until}). "
        "Ajusta el horario para no contar dos veces el mismo tiempo.",
        code="time_overlap",
    )


def get_owned_entry(db: Session, user: User, entry_id: uuid.UUID) -> TimeEntry:
    entry = db.get(TimeEntry, entry_id)
    if entry is None or entry.user_id != user.id:
        raise NotFound("No encontramos ese registro de tiempo.")
    return entry


def add_entry(
    db: Session,
    user: User,
    task: Task,
    started_at: datetime,
    ended_at: datetime,
    *,
    hourly_rate: Decimal | None = None,
    billable: bool = True,
    notes: str | None = None,
    source: str = "manual",
) -> TimeEntry:
    """Valida y agrega un registro terminado sin confirmar la transacción."""
    ensure_can_log_time(task)
    now = clock.now()
    timecalc.validate_interval(started_at, ended_at, now)
    _assert_no_overlap(db, user, started_at, ended_at)
    if task.status == "pending":
        transition(task, "in_progress", now)
    entry = TimeEntry(
        user_id=user.id,
        task=task,
        started_at=started_at,
        ended_at=ended_at,
        # Tarifa congelada: la de la actividad o, si no tiene, la de la empresa (ADR-006).
        hourly_rate=hourly_rate if hourly_rate is not None else task.effective_hourly_rate,
        billable=billable,
        notes=notes,
        source=source,
    )
    db.add(entry)
    _flush(db)
    return entry


# ── Registros manuales ──────────────────────────────────────────────────────


def list_entries(
    db: Session,
    user: User,
    *,
    from_date: date | None,
    to_date: date | None,
    company_id: uuid.UUID | None,
    task_id: uuid.UUID | None,
    limit: int,
) -> Sequence[TimeEntry]:
    query = (
        select(TimeEntry)
        .join(Task, TimeEntry.task_id == Task.id)
        .where(TimeEntry.user_id == user.id)
        .order_by(TimeEntry.started_at.desc())
        .limit(limit)
    )
    periods.validate_date_bounds(*(d for d in (from_date, to_date) if d is not None))
    if from_date is not None and to_date is not None and to_date < from_date:
        raise field_error("to", "La fecha final debe ser igual o posterior a la inicial.")
    zone = periods.get_zone(user.timezone)
    if from_date is not None:
        query = query.where(TimeEntry.started_at >= periods.local_midnight(from_date, zone))
    if to_date is not None:
        query = query.where(
            TimeEntry.started_at < periods.period_between(to_date, to_date, zone).end
        )
    if company_id is not None:
        query = query.where(Task.company_id == company_id)
    if task_id is not None:
        query = query.where(TimeEntry.task_id == task_id)
    return db.scalars(query).unique().all()


def create_entry(db: Session, user: User, data: TimeEntryCreate) -> TimeEntry:
    task = get_owned_task(db, user, data.task_id)
    entry = add_entry(
        db,
        user,
        task,
        data.started_at,
        data.ended_at,
        hourly_rate=data.hourly_rate,
        billable=data.billable,
        notes=data.notes,
    )
    _commit(db)
    return entry


def update_entry(db: Session, user: User, entry_id: uuid.UUID, data: TimeEntryUpdate) -> TimeEntry:
    entry = get_owned_entry(db, user, entry_id)
    fields = data.model_fields_set
    now = clock.now()

    if data.task_id is not None and data.task_id != entry.task_id:
        task = get_owned_task(db, user, data.task_id)
        ensure_can_log_time(task)
        if task.company.currency != entry.task.company.currency:
            raise field_error(
                "task_id",
                "La actividad elegida factura en otra moneda; el registro conservaría su "
                "tarifa con un valor distinto.",
                code="currency_mismatch",
            )
        entry.task = task

    started = data.started_at if data.started_at is not None else entry.started_at
    if entry.is_running:
        if data.ended_at is not None:
            raise field_error("ended_at", "Detén el cronómetro para fijar la hora de finalización.")
        timecalc.validate_start(started, now)
        _assert_no_overlap(db, user, started, None, exclude_id=entry.id)
    else:
        ended = data.ended_at if "ended_at" in fields else entry.ended_at
        if ended is None:
            raise field_error("ended_at", "La hora de finalización es obligatoria.")
        timecalc.validate_interval(started, ended, now)
        _assert_no_overlap(db, user, started, ended, exclude_id=entry.id)
        entry.ended_at = ended
    entry.started_at = started

    if "notes" in fields:
        entry.notes = data.notes
    if data.billable is not None:
        entry.billable = data.billable
    if data.hourly_rate is not None:
        entry.hourly_rate = data.hourly_rate
    _commit(db)
    db.refresh(entry)
    return entry


def delete_entry(db: Session, user: User, entry_id: uuid.UUID) -> None:
    db.delete(get_owned_entry(db, user, entry_id))
    db.commit()


def quote(db: Session, user: User, data: QuoteIn) -> QuoteOut:
    task = get_owned_task(db, user, data.task_id)
    timecalc.validate_interval(data.started_at, data.ended_at, clock.now())
    rate = data.hourly_rate if data.hourly_rate is not None else task.effective_hourly_rate
    seconds = timecalc.duration_seconds(data.started_at, data.ended_at)
    currency = task.company.currency
    return QuoteOut(
        duration_seconds=seconds,
        hourly_rate=rate,
        amount=billing.entry_amount(rate, seconds, currency),
        currency=currency,
    )


# ── Cronómetro ──────────────────────────────────────────────────────────────


def get_running(db: Session, user: User) -> TimeEntry | None:
    return db.scalars(
        select(TimeEntry).where(TimeEntry.user_id == user.id, TimeEntry.ended_at.is_(None))
    ).first()


def reminder_at(user: User, entry: TimeEntry | None) -> datetime | None:
    """Instante del aviso del cronómetro; None sin cronómetro o con el aviso desactivado."""
    prefs = user.effective_preferences
    if entry is None or not prefs["timer_reminder_enabled"]:
        return None
    return timecalc.timer_reminder_at(
        entry.started_at, entry.timer_confirmed_at, prefs["timer_reminder_minutes"]
    )


def continue_timer(db: Session, user: User) -> TimeEntry:
    """«Sigo trabajando»: reinicia la cuenta del aviso sin tocar el registro."""
    # El bloqueo evita perder la marca que el hilo de recordatorios escriba a la vez.
    entry = db.scalars(
        select(TimeEntry)
        .where(TimeEntry.user_id == user.id, TimeEntry.ended_at.is_(None))
        .with_for_update(of=TimeEntry)
    ).first()
    if entry is None:
        raise NotFound("No hay ningún cronómetro en marcha.", code="no_running_timer")
    entry.timer_confirmed_at = clock.now()
    entry.timer_reminded_at = None
    db.commit()
    db.refresh(entry)
    return entry


def start_timer_for_task(
    db: Session, user: User, task: Task, *, notes: str | None = None, source: str = "timer"
) -> TimeEntry:
    """Inicia el cronómetro sobre una actividad sin confirmar la transacción."""
    if get_running(db, user) is not None:
        raise Conflict(TIMER_RUNNING, code="timer_already_running")
    ensure_can_log_time(task)
    now = clock.now()
    _assert_no_overlap(db, user, now, None)
    if task.status == "pending":
        transition(task, "in_progress", now)
    entry = TimeEntry(
        user_id=user.id,
        task=task,
        started_at=now,
        ended_at=None,
        hourly_rate=task.effective_hourly_rate,
        billable=True,
        notes=notes,
        source=source,
    )
    db.add(entry)
    _flush(db)
    return entry


def start_timer(db: Session, user: User, data: TimerStart) -> TimeEntry:
    if data.task_id is not None:
        task = get_owned_task(db, user, data.task_id)
    else:
        assert data.company_id is not None and data.title
        lock_order(db, user)
        company = companies.get_owned(db, user, data.company_id)
        companies.ensure_active(company)
        task = Task(user_id=user.id, company=company, title=data.title, status="pending")
        place_in_group(db, user, task)
        db.add(task)
    entry = start_timer_for_task(db, user, task, notes=data.notes)
    _commit(db)
    return entry


def stop_timer(db: Session, user: User, data: TimerStop) -> TimeEntry:
    entry = get_running(db, user)
    if entry is None:
        raise NotFound("No hay ningún cronómetro en marcha.", code="no_running_timer")
    now = clock.now()
    ended = data.ended_at or now
    if data.ended_at is None:
        if ended <= entry.started_at:
            raise Unprocessable(
                "El cronómetro aún no ha registrado tiempo. Espera un segundo o descártalo.",
                code="invalid_time_range",
            )
        if ended - entry.started_at > timecalc.MAX_ENTRY_DURATION:
            raise field_error(
                "ended_at",
                "El cronómetro lleva más de 24 horas en marcha. "
                "Indica la hora real en que terminaste.",
                code="entry_too_long",
            )
    timecalc.validate_interval(entry.started_at, ended, now)
    entry.ended_at = ended
    _commit(db)
    db.refresh(entry)
    return entry


def discard_timer(db: Session, user: User) -> None:
    entry = get_running(db, user)
    if entry is None:
        raise NotFound("No hay ningún cronómetro en marcha.", code="no_running_timer")
    db.delete(entry)
    db.commit()
