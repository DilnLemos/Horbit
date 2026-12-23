"""Reporte de cuenta de cobro por empresa y período (reports.spec.md).

Es la única construcción del reporte: la pantalla, el detalle de empresa y el PDF usan
`build_report`, así sus cifras coinciden por construcción (ADR-011).
"""

import re
import unicodedata
import uuid
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.core import clock
from app.domain import billing, periods
from app.modules.companies import service as companies
from app.modules.dashboard.schemas import DatePeriod
from app.modules.reports.schemas import (
    Professional,
    ReportEntry,
    ReportKind,
    ReportOut,
    ReportTask,
    ReportTotals,
)
from app.modules.tasks.models import Task
from app.modules.time_entries.queries import billable_entries
from app.modules.users.models import User

MAX_PERIOD_DAYS = 366


@dataclass
class _TaskSummary:
    task: Task
    count: int = 0
    seconds: int = 0
    rates: set[Decimal] = field(default_factory=set)
    amounts: list[Decimal] = field(default_factory=list)


def build_report(
    db: Session, user: User, company_id: uuid.UUID, from_date: date, to_date: date
) -> ReportOut:
    company = companies.get_owned(db, user, company_id)
    periods.validated_range(from_date, to_date, MAX_PERIOD_DAYS)
    zone = periods.get_zone(user.timezone)
    period = periods.period_between(from_date, to_date, zone)
    currency = company.currency

    rows: list[ReportEntry] = []
    by_task: dict[uuid.UUID, _TaskSummary] = {}
    for entry in billable_entries(
        db, user.id, start=period.start, end=period.end, company_id=company.id
    ):
        assert entry.ended_at is not None
        seconds = entry.duration_seconds or 0
        amount = billing.entry_amount(entry.hourly_rate, seconds, currency)
        rows.append(
            ReportEntry(
                id=entry.id,
                task_id=entry.task_id,
                task_title=entry.task.title,
                task_description=entry.task.description,
                date=periods.local_date(entry.started_at, zone),
                started_at=entry.started_at,
                ended_at=entry.ended_at,
                duration_seconds=seconds,
                hourly_rate=entry.hourly_rate,
                amount=amount,
            )
        )
        summary = by_task.setdefault(entry.task_id, _TaskSummary(entry.task))
        summary.count += 1
        summary.seconds += seconds
        summary.rates.add(entry.hourly_rate)
        summary.amounts.append(amount)

    tasks = [
        ReportTask(
            task_id=task_id,
            title=s.task.title,
            status=s.task.status,
            entries_count=s.count,
            duration_seconds=s.seconds,
            rates=sorted(s.rates),
            amount=billing.sum_amounts(s.amounts, currency),
        )
        for task_id, s in by_task.items()
    ]
    total_amount = billing.sum_amounts((r.amount for r in rows), currency)
    return ReportOut(
        company=companies.serialize(db, user, company),
        professional=Professional(
            full_name=user.full_name, email=user.email, document_id=user.document_id
        ),
        period=DatePeriod(from_=from_date, to=to_date),
        generated_at=clock.now(),
        currency=currency,
        timezone=user.timezone,
        time_format=user.effective_preferences["time_format"],
        entries=rows,
        tasks=tasks,
        totals=ReportTotals(
            tasks_count=len(tasks),
            entries_count=len(rows),
            duration_seconds=sum(r.duration_seconds for r in rows),
            amount=total_amount,
        ),
    )


def pdf_filename(report: ReportOut, kind: ReportKind = "billing") -> str:
    normalized = unicodedata.normalize("NFKD", report.company.name)
    slug = re.sub(r"[^a-z0-9]+", "-", normalized.encode("ascii", "ignore").decode().lower())
    slug = slug.strip("-")[:40] or "empresa"
    name = "reporte-de-horas" if kind == "hours" else "cuenta-de-cobro"
    return (
        f"horbit-{name}-{slug}-{report.period.from_.isoformat()}_{report.period.to.isoformat()}.pdf"
    )
