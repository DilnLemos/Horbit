import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.planning import service
from app.modules.planning.schemas import (
    CalendarOut,
    ConvertIn,
    ConvertOut,
    PlannedEventCreate,
    PlannedEventList,
    PlannedEventOut,
    PlannedEventUpdate,
)
from app.modules.time_entries.schemas import entry_out

router = APIRouter(tags=["planning"])

FromDate = Annotated[date, Query(alias="from")]
ToDate = Annotated[date, Query(alias="to")]


@router.get("/planned-events")
def list_events(
    from_date: FromDate, to_date: ToDate, user: CurrentUser, db: DbSession
) -> PlannedEventList:
    return PlannedEventList(items=service.list_events(db, user, from_date, to_date))


@router.post("/planned-events", status_code=status.HTTP_201_CREATED)
def create_event(data: PlannedEventCreate, user: CurrentUser, db: DbSession) -> PlannedEventOut:
    return service.event_out(service.create_event(db, user, data))


@router.patch("/planned-events/{event_id}")
def update_event(
    event_id: uuid.UUID, data: PlannedEventUpdate, user: CurrentUser, db: DbSession
) -> PlannedEventOut:
    return service.event_out(service.update_event(db, user, event_id, data))


@router.delete("/planned-events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(event_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    service.delete_event(db, user, event_id)


@router.post("/planned-events/{event_id}/convert", status_code=status.HTTP_201_CREATED)
def convert_event(
    event_id: uuid.UUID, data: ConvertIn, user: CurrentUser, db: DbSession
) -> ConvertOut:
    event, entry = service.convert(db, user, event_id, data)
    return ConvertOut(event=service.event_out(event), entry=entry_out(entry))


@router.get("/calendar")
def calendar(from_date: FromDate, to_date: ToDate, user: CurrentUser, db: DbSession) -> CalendarOut:
    return service.calendar(db, user, from_date, to_date)
