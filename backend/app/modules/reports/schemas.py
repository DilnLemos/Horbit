import uuid
from datetime import date, datetime
from typing import Literal

from app.core.schemas import Currency, MoneyOut, ResponseModel
from app.modules.companies.schemas import CompanyOut
from app.modules.dashboard.schemas import DatePeriod
from app.modules.tasks.models import TaskStatus

ReportKind = Literal["billing", "hours"]


class Professional(ResponseModel):
    full_name: str
    email: str
    document_id: str | None


class ReportEntry(ResponseModel):
    id: uuid.UUID
    task_id: uuid.UUID
    task_title: str
    task_description: str | None
    date: date
    started_at: datetime
    ended_at: datetime
    duration_seconds: int
    hourly_rate: MoneyOut
    amount: MoneyOut


class ReportTask(ResponseModel):
    task_id: uuid.UUID
    title: str
    status: TaskStatus
    entries_count: int
    duration_seconds: int
    rates: list[MoneyOut]
    amount: MoneyOut


class ReportTotals(ResponseModel):
    tasks_count: int
    entries_count: int
    duration_seconds: int
    amount: MoneyOut


class ReportOut(ResponseModel):
    company: CompanyOut
    professional: Professional
    period: DatePeriod
    generated_at: datetime
    currency: Currency
    timezone: str
    time_format: Literal["24h", "12h"]
    entries: list[ReportEntry]
    tasks: list[ReportTask]
    totals: ReportTotals
