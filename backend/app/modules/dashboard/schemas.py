from datetime import date

from pydantic import ConfigDict, Field

from app.core.schemas import Currency, MoneyOut, ResponseModel
from app.modules.companies.schemas import CompanyRef
from app.modules.planning.schemas import PlannedEventOut
from app.modules.time_entries.schemas import TimeEntryOut


class DatePeriod(ResponseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    from_: date = Field(alias="from")
    to: date


class Kpis(ResponseModel):
    today_seconds: int
    week_seconds: int
    month_seconds: int


class CurrencyAmount(ResponseModel):
    currency: Currency
    amount: MoneyOut


class PeriodTotals(ResponseModel):
    duration_seconds: int
    entries_count: int
    amounts: list[CurrencyAmount]


class DailyPoint(ResponseModel):
    date: date
    duration_seconds: int


class CompanySlice(ResponseModel):
    company: CompanyRef
    duration_seconds: int
    amount: MoneyOut


class TasksByStatus(ResponseModel):
    pending: int = 0
    in_progress: int = 0
    completed: int = 0
    delivered: int = 0
    cancelled: int = 0


class DashboardOut(ResponseModel):
    period: DatePeriod
    kpis: Kpis
    totals: PeriodTotals
    tasks_by_status: TasksByStatus
    daily: list[DailyPoint]
    by_company: list[CompanySlice]
    upcoming: list[PlannedEventOut]
    running: TimeEntryOut | None
