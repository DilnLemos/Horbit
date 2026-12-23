"""Recordatorios por correo: cronómetro encendido y bloques sin registrar (AC-TIME-13, AC-CAL-09).

A lo sumo una vez: se bloquea la fila, se relee el estado, se marca, se confirma y después se envía.
La memoria solo decide cuándo mirar; la base de datos decide si se envía.
"""

import logging
import uuid
from collections.abc import Callable
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, or_, select
from sqlalchemy.orm import Session

from app.core import clock, mailer
from app.core.db import SessionLocal
from app.domain import periods
from app.modules.planning.models import PlannedEvent
from app.modules.reminders import emails
from app.modules.time_entries import service as entries
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import User

# Margen para responder en la web antes de que salga el correo.
TIMER_GRACE = timedelta(minutes=10)

logger = logging.getLogger("horbit.reminders")


def run_due() -> datetime | None:
    """Envía lo vencido y devuelve el próximo vencimiento (None si no hay nada pendiente).

    Lo que venza mientras se envía vuelve en el pasado y el hilo lo recoge enseguida.
    """
    return min((d for d in (_run_timers(), _run_blocks()) if d is not None), default=None)


def _send(user: User, compose: Callable[[], tuple[str, str]]) -> None:
    """Redacta y envía. Un fallo no se reintenta ni detiene a los demás (S11)."""
    try:
        subject, body = compose()
        mailer.send_email(user.email, subject, body)
    except Exception as exc:
        # Solo el tipo: el mensaje de la excepción podría llevar el correo o nombres.
        logger.error(
            "No se pudo enviar el recordatorio del usuario %s (%s)", user.id, type(exc).__name__
        )


# ── Cronómetro ──────────────────────────────────────────────────────────────


def _pending_timers() -> tuple[ColumnElement[bool], ...]:
    return (
        TimeEntry.ended_at.is_(None),
        TimeEntry.timer_reminded_at.is_(None),
        User.email_verified_at.is_not(None),
        User.suspended_at.is_(None),
    )


def _timer_due(user: User, entry: TimeEntry) -> datetime | None:
    at = entries.reminder_at(user, entry)
    return None if at is None else at + TIMER_GRACE


def _run_timers() -> datetime | None:
    with SessionLocal() as db:
        rows = db.execute(
            select(TimeEntry, User)
            .join(User, User.id == TimeEntry.user_id)
            .where(*_pending_timers())
        ).all()
    now = clock.now()
    upcoming: list[datetime] = []
    for entry, user in rows:
        due = _timer_due(user, entry)
        if due is None:
            continue
        if due > now:
            upcoming.append(due)
            continue
        with SessionLocal() as db:
            _remind_timer(db, entry.id)
    return min(upcoming, default=None)


def _remind_timer(db: Session, entry_id: uuid.UUID) -> None:
    row = db.execute(
        select(TimeEntry, User)
        .join(User, User.id == TimeEntry.user_id)
        .where(TimeEntry.id == entry_id, *_pending_timers())
        .with_for_update(of=TimeEntry)
    ).first()
    if row is None:
        return
    entry, user = row
    now = clock.now()
    due = _timer_due(user, entry)
    if due is None or due > now:
        return
    entry.timer_reminded_at = now
    db.commit()
    _send(user, lambda: emails.timer_email(user, entry, now))


# ── Bloques sin registrar ───────────────────────────────────────────────────


def _blocks_enabled() -> tuple[ColumnElement[bool], ...]:
    return (
        User.preferences.contains({"blocks_reminder_enabled": True}),
        User.blocks_reminder_cut_at.is_not(None),
    )


def _cut_args(user: User) -> tuple[time, ZoneInfo]:
    at = time.fromisoformat(user.effective_preferences["blocks_reminder_time"])
    return at, periods.get_zone(user.timezone)


def _blocks_due(user: User) -> datetime:
    assert user.blocks_reminder_cut_at is not None
    return periods.next_cut(user.blocks_reminder_cut_at, *_cut_args(user))


def _run_blocks() -> datetime | None:
    with SessionLocal() as db:
        users = db.scalars(select(User).where(*_blocks_enabled())).all()
    now = clock.now()
    upcoming: list[datetime] = []
    for user in users:
        due = _blocks_due(user)
        if due <= now:
            with SessionLocal() as db:
                due = _remind_blocks(db, user.id) or due
        if due > now:
            upcoming.append(due)
    return min(upcoming, default=None)


def _remind_blocks(db: Session, user_id: uuid.UUID) -> datetime | None:
    """Cubre el corte vencido de una cuenta y devuelve su siguiente vencimiento."""
    user = db.scalars(
        select(User).where(User.id == user_id, *_blocks_enabled()).with_for_update()
    ).first()
    if user is None:
        return None
    now = clock.now()
    due = _blocks_due(user)
    if due > now:
        return due
    previous = user.blocks_reminder_cut_at
    cut = periods.last_cut(now, *_cut_args(user))
    user.blocks_reminder_cut_at = cut
    blocks: list[PlannedEvent] = []
    # Sin verificar o suspendida: el corte avanza igual, así no recibe después lo atrasado.
    if user.email_verified_at is not None and user.suspended_at is None:
        assert previous is not None
        blocks = _unlogged_blocks(db, user, previous, cut)
        for block in blocks:
            block.reminded_at = now
    db.commit()
    if blocks:
        _send(user, lambda: emails.blocks_email(user, blocks))
    return _blocks_due(user)


def _unlogged_blocks(
    db: Session, user: User, after: datetime, until: datetime
) -> list[PlannedEvent]:
    """Bloques terminados en (after, until] que aún se pueden «Registrar como trabajado»."""
    overlaps = (
        select(TimeEntry.id)
        .where(
            TimeEntry.user_id == user.id,
            TimeEntry.started_at < PlannedEvent.ends_at,
            or_(TimeEntry.ended_at.is_(None), TimeEntry.ended_at > PlannedEvent.starts_at),
        )
        .exists()
    )
    blocks = db.scalars(
        select(PlannedEvent)
        .where(
            PlannedEvent.user_id == user.id,
            PlannedEvent.ends_at > after,
            PlannedEvent.ends_at <= until,
            PlannedEvent.converted_entry_id.is_(None),
            PlannedEvent.reminded_at.is_(None),
            ~overlaps,
        )
        .order_by(PlannedEvent.starts_at, PlannedEvent.id)
    ).all()
    return [b for b in blocks if _can_be_logged(b)]


def _can_be_logged(block: PlannedEvent) -> bool:
    task = block.task
    if task is not None and (task.status == "cancelled" or task.company.status == "archived"):
        return False
    return block.company is None or block.company.status != "archived"
