import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import ConfigDict, Field

from app.core.schemas import Currency, MoneyOut, RequestModel, ResponseModel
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


# ── Enlace temporal ─────────────────────────────────────────────────────────


class ShareCreate(RequestModel):
    company_id: uuid.UUID
    from_: date = Field(alias="from")
    to: date
    expires_in_minutes: Literal[30, 60, 720, 1440]


class ShareOut(ResponseModel):
    id: uuid.UUID
    period: DatePeriod
    created_at: datetime
    expires_at: datetime


class ShareCreated(ShareOut):
    url: str


class ShareList(ResponseModel):
    items: list[ShareOut]


class ShareOpen(RequestModel):
    token: str = Field(max_length=200)


# Lista cerrada de «Contenido visible»: cada campo se declara y nunca se hereda de ReportOut.
# Un campo nuevo lleva valor por defecto, porque puede haber copias guardadas de hasta 24 h.


class SharedEntry(ResponseModel):
    date: date
    task_title: str
    task_description: str | None
    started_at: datetime
    ended_at: datetime
    duration_seconds: int
    hourly_rate: MoneyOut
    amount: MoneyOut


class SharedTask(ResponseModel):
    title: str
    entries_count: int
    duration_seconds: int
    rates: list[MoneyOut]
    amount: MoneyOut


class SharedTotals(ResponseModel):
    tasks_count: int
    entries_count: int
    duration_seconds: int
    amount: MoneyOut


class SharedSnapshot(ResponseModel):
    # Una copia inválida no debe dejar su contenido en logs ni en Sentry.
    model_config = ConfigDict(hide_input_in_errors=True)

    professional_name: str
    company_name: str
    period: DatePeriod
    currency: Currency
    timezone: str
    time_format: Literal["24h", "12h"]
    generated_at: datetime
    entries: list[SharedEntry]
    tasks: list[SharedTask]
    totals: SharedTotals


class SharedReportOut(SharedSnapshot):
    expires_at: datetime
