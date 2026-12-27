import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import Field

from app.core.schemas import (
    InstantIn,
    MoneyIn,
    MoneyOut,
    RequestModel,
    ResponseModel,
    Text2000,
    Text5000,
)
from app.modules.companies.schemas import CompanyRef
from app.modules.tasks.models import TaskPriority, TaskStatus


class InitialEntry(RequestModel):
    started_at: InstantIn
    ended_at: InstantIn
    notes: Text2000 = None
    billable: bool = True


class TaskCreate(RequestModel):
    company_id: uuid.UUID
    title: str = Field(min_length=1, max_length=200)
    description: Text5000 = None
    status: TaskStatus = "pending"
    priority: TaskPriority | None = None
    hourly_rate: MoneyIn | None = None
    due_date: date | None = None
    initial_entry: InitialEntry | None = None


class TaskUpdate(RequestModel):
    company_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: Text5000 = None
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    # Enviar `null` explícito hace que la actividad vuelva a heredar la tarifa de la empresa.
    hourly_rate: MoneyIn | None = None
    due_date: date | None = None
    apply_rate_to_entries: bool = False


class TaskMove(RequestModel):
    target_id: uuid.UUID
    side: Literal["before", "after"]


class TaskRef(ResponseModel):
    id: uuid.UUID
    title: str
    status: TaskStatus


class TaskOut(TaskRef):
    company: CompanyRef
    priority: TaskPriority
    description: str | None
    hourly_rate: MoneyOut | None
    effective_hourly_rate: MoneyOut
    due_date: date | None
    completed_at: datetime | None
    delivered_at: datetime | None
    tracked_seconds: int
    amount: MoneyOut
    entries_count: int
    is_running: bool
    first_started_at: datetime | None
    last_ended_at: datetime | None
    created_at: datetime
    updated_at: datetime


class TaskList(ResponseModel):
    items: list[TaskOut]
    total: int
