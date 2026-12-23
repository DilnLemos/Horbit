import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Body, Query, status

from app.core import clock
from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.time_entries import service
from app.modules.time_entries.models import TimeEntry
from app.modules.time_entries.schemas import (
    QuoteIn,
    QuoteOut,
    TimeEntryCreate,
    TimeEntryList,
    TimeEntryOut,
    TimeEntryUpdate,
    TimerStart,
    TimerState,
    TimerStop,
    entry_out,
)
from app.modules.users.models import User

router = APIRouter(tags=["time-entries"])


@router.get("/time-entries")
def list_entries(
    user: CurrentUser,
    db: DbSession,
    from_date: Annotated[date | None, Query(alias="from")] = None,
    to_date: Annotated[date | None, Query(alias="to")] = None,
    company_id: uuid.UUID | None = None,
    task_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(ge=1, le=2000)] = 500,
) -> TimeEntryList:
    entries = service.list_entries(
        db,
        user,
        from_date=from_date,
        to_date=to_date,
        company_id=company_id,
        task_id=task_id,
        limit=limit,
    )
    return TimeEntryList(items=[entry_out(e) for e in entries])


@router.post("/time-entries", status_code=status.HTTP_201_CREATED)
def create_entry(data: TimeEntryCreate, user: CurrentUser, db: DbSession) -> TimeEntryOut:
    return entry_out(service.create_entry(db, user, data))


@router.post("/time-entries/quote")
def quote_entry(data: QuoteIn, user: CurrentUser, db: DbSession) -> QuoteOut:
    return service.quote(db, user, data)


@router.patch("/time-entries/{entry_id}")
def update_entry(
    entry_id: uuid.UUID, data: TimeEntryUpdate, user: CurrentUser, db: DbSession
) -> TimeEntryOut:
    return entry_out(service.update_entry(db, user, entry_id, data))


@router.delete("/time-entries/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_entry(entry_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    service.delete_entry(db, user, entry_id)


def _timer_state(user: User, running: TimeEntry | None) -> TimerState:
    return TimerState(
        entry=entry_out(running) if running else None,
        server_time=clock.now(),
        reminder_at=service.reminder_at(user, running),
    )


@router.get("/timer")
def get_timer(user: CurrentUser, db: DbSession) -> TimerState:
    return _timer_state(user, service.get_running(db, user))


@router.post("/timer/continue")
def continue_timer(user: CurrentUser, db: DbSession) -> TimerState:
    return _timer_state(user, service.continue_timer(db, user))


@router.post("/timer/start", status_code=status.HTTP_201_CREATED)
def start_timer(data: TimerStart, user: CurrentUser, db: DbSession) -> TimeEntryOut:
    return entry_out(service.start_timer(db, user, data))


@router.post("/timer/stop")
def stop_timer(
    user: CurrentUser, db: DbSession, data: Annotated[TimerStop | None, Body()] = None
) -> TimeEntryOut:
    return entry_out(service.stop_timer(db, user, data or TimerStop()))


@router.post("/timer/discard", status_code=status.HTTP_204_NO_CONTENT)
def discard_timer(user: CurrentUser, db: DbSession) -> None:
    service.discard_timer(db, user)
