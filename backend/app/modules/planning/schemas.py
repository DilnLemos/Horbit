import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from app.core.schemas import InstantIn, OptionalText, RequestModel, ResponseModel
from app.modules.companies.schemas import CompanyRef
from app.modules.tasks.schemas import TaskRef
from app.modules.time_entries.schemas import TimeEntryOut


class PlannedEventCreate(RequestModel):
    title: str = Field(min_length=1, max_length=200)
    starts_at: InstantIn
    ends_at: InstantIn
    notes: Annotated[OptionalText, Field(max_length=2000)] = None
    company_id: uuid.UUID | None = None
    task_id: uuid.UUID | None = None


class PlannedEventUpdate(RequestModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    starts_at: InstantIn | None = None
    ends_at: InstantIn | None = None
    notes: Annotated[OptionalText, Field(max_length=2000)] = None
    company_id: uuid.UUID | None = None
    task_id: uuid.UUID | None = None


class ConvertIn(RequestModel):
    mode: Literal["log", "start_timer"]
    task_id: uuid.UUID | None = None
    company_id: uuid.UUID | None = None


class PlannedEventOut(ResponseModel):
    id: uuid.UUID
    title: str
    notes: str | None
    starts_at: datetime
    ends_at: datetime
    company: CompanyRef | None
    task: TaskRef | None
    converted_entry_id: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class PlannedEventList(ResponseModel):
    items: list[PlannedEventOut]


class ConvertOut(ResponseModel):
    event: PlannedEventOut
    entry: TimeEntryOut


class CalendarOut(ResponseModel):
    planned: list[PlannedEventOut]
    entries: list[TimeEntryOut]
