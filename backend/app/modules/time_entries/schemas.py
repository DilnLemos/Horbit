import uuid
from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from app.core.schemas import (
    Currency,
    InstantIn,
    MoneyIn,
    MoneyOut,
    OptionalText,
    RequestModel,
    ResponseModel,
)
from app.modules.companies.schemas import CompanyRef
from app.modules.tasks.schemas import TaskRef
from app.modules.time_entries.models import TimeEntry

Notes = Annotated[OptionalText, Field(max_length=2000)]


class TimeEntryCreate(RequestModel):
    task_id: uuid.UUID
    started_at: InstantIn
    ended_at: InstantIn
    notes: Notes = None
    billable: bool = True
    hourly_rate: MoneyIn | None = None


class TimeEntryUpdate(RequestModel):
    task_id: uuid.UUID | None = None
    started_at: InstantIn | None = None
    ended_at: InstantIn | None = None
    notes: Notes = None
    billable: bool | None = None
    hourly_rate: MoneyIn | None = None


class QuoteIn(RequestModel):
    task_id: uuid.UUID
    started_at: InstantIn
    ended_at: InstantIn
    hourly_rate: MoneyIn | None = None


class QuoteOut(ResponseModel):
    duration_seconds: int
    hourly_rate: MoneyOut
    amount: MoneyOut
    currency: Currency


class TimerStart(RequestModel):
    task_id: uuid.UUID | None = None
    company_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    notes: Notes = None

    @model_validator(mode="after")
    def _task_or_new(self) -> Self:
        if self.task_id is None and (self.company_id is None or not self.title):
            raise ValueError("Elige una actividad o indica empresa y título para crear una.")
        return self


class TimerStop(RequestModel):
    ended_at: InstantIn | None = None


class TimeEntryOut(ResponseModel):
    id: uuid.UUID
    task: TaskRef
    company: CompanyRef
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: int | None
    amount: MoneyOut | None
    hourly_rate: MoneyOut
    billable: bool
    notes: str | None
    source: Literal["manual", "timer", "planned"]
    created_at: datetime
    updated_at: datetime


class TimeEntryList(ResponseModel):
    items: list[TimeEntryOut]


class TimerState(ResponseModel):
    entry: TimeEntryOut | None
    server_time: datetime


def entry_out(entry: TimeEntry) -> TimeEntryOut:
    return TimeEntryOut(
        id=entry.id,
        task=TaskRef.model_validate(entry.task),
        company=CompanyRef.model_validate(entry.task.company),
        started_at=entry.started_at,
        ended_at=entry.ended_at,
        duration_seconds=entry.duration_seconds,
        amount=entry.amount,
        hourly_rate=entry.hourly_rate,
        billable=entry.billable,
        notes=entry.notes,
        source=entry.source,  # type: ignore[arg-type]
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )
