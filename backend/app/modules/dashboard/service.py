"""Indicadores del dashboard calculados con datos reales (dashboard.spec.md)."""

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import field_error
from app.domain import billing, periods
from app.modules.companies.models import Company
from app.modules.companies.schemas import CompanyRef
from app.modules.dashboard.schemas import (
    CompanySlice,
    CurrencyAmount,
    DailyPoint,
    DashboardOut,
    DatePeriod,
    Kpis,
    PeriodTotals,
    TasksByStatus,
)
from app.modules.planning.models import PlannedEvent
from app.modules.planning.service import event_out
from app.modules.tasks.models import Task
from app.modules.time_entries import service as entries
from app.modules.time_entries.queries import billable_entries
from app.modules.time_entries.schemas import entry_out
from app.modules.users.models import User

MAX_PERIOD_DAYS = 366
UPCOMING_LIMIT = 5


def build_dashboard(
    db: Session, user: User, from_date: date | None, to_date: date | None
) -> DashboardOut:
    zone = periods.get_zone(user.timezone)
    now = clock.now()
    today = periods.local_date(now, zone)
    month_first, month_last = periods.month_bounds(today)
    if (from_date is None) != (to_date is None):
        raise field_error("to", "Indica la fecha inicial y la final del período.")
    start_date = from_date or month_first
    end_date = to_date or month_last
    periods.validated_range(start_date, end_date, MAX_PERIOD_DAYS)
    period = periods.period_between(start_date, end_date, zone)

    week_first = periods.week_start(today, user.effective_preferences["week_starts_on"])  # type: ignore[arg-type]
    kpi_ranges = {
        "today": periods.period_between(today, today, zone),
        "week": periods.period_between(week_first, week_first + timedelta(days=6), zone),
        "month": periods.period_between(month_first, month_last, zone),
    }

    # Una sola consulta cubre el período elegido y los rangos de los KPIs.
    query_start = min(period.start, *(p.start for p in kpi_ranges.values()))
    query_end = max(period.end, *(p.end for p in kpi_ranges.values()))
    rows = billable_entries(db, user.id, start=query_start, end=query_end)

    kpi_seconds = dict.fromkeys(kpi_ranges, 0)
    daily: dict[date, int] = dict.fromkeys(period.days, 0)
    total_seconds = 0
    count = 0
    amounts_by_currency: dict[str, list[Decimal]] = defaultdict(list)
    company_seconds: dict[Company, int] = defaultdict(int)
    company_amounts: dict[Company, list[Decimal]] = defaultdict(list)

    for entry in rows:
        seconds = entry.duration_seconds or 0
        for key, rng in kpi_ranges.items():
            if rng.start <= entry.started_at < rng.end:
                kpi_seconds[key] += seconds
        if not (period.start <= entry.started_at < period.end):
            continue
        amount = entry.amount or Decimal(0)
        company = entry.task.company
        count += 1
        total_seconds += seconds
        daily[periods.local_date(entry.started_at, zone)] += seconds
        amounts_by_currency[company.currency].append(amount)
        company_seconds[company] += seconds
        company_amounts[company].append(amount)

    status_counts = TasksByStatus(
        **{
            status: int(total)
            for status, total in db.execute(
                select(Task.status, func.count())
                .where(Task.user_id == user.id)
                .group_by(Task.status)
            )
        }
    )
    upcoming = db.scalars(
        select(PlannedEvent)
        .where(
            PlannedEvent.user_id == user.id,
            PlannedEvent.ends_at > now,
            PlannedEvent.converted_entry_id.is_(None),
        )
        .order_by(PlannedEvent.starts_at)
        .limit(UPCOMING_LIMIT)
    ).all()
    running = entries.get_running(db, user)

    return DashboardOut(
        period=DatePeriod(from_=start_date, to=end_date),
        kpis=Kpis(
            today_seconds=kpi_seconds["today"],
            week_seconds=kpi_seconds["week"],
            month_seconds=kpi_seconds["month"],
        ),
        totals=PeriodTotals(
            duration_seconds=total_seconds,
            entries_count=count,
            amounts=[
                CurrencyAmount(currency=cur, amount=billing.sum_amounts(values, cur))
                for cur, values in sorted(amounts_by_currency.items())
            ],
        ),
        tasks_by_status=status_counts,
        daily=[DailyPoint(date=d, duration_seconds=s) for d, s in daily.items()],
        by_company=sorted(
            (
                CompanySlice(
                    company=CompanyRef.model_validate(company),
                    duration_seconds=seconds,
                    amount=billing.sum_amounts(company_amounts[company], company.currency),
                )
                for company, seconds in company_seconds.items()
            ),
            key=lambda s: (-s.duration_seconds, s.company.name.lower()),
        ),
        upcoming=[event_out(e) for e in upcoming],
        running=entry_out(running) if running else None,
    )
