"""Empresas: espacios de trabajo independientes del usuario (companies.spec.md)."""

import uuid
from collections import Counter, defaultdict
from collections.abc import Sequence
from decimal import Decimal

from sqlalchemy import case, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import Conflict, NotFound, Unprocessable, field_error
from app.domain import billing, periods
from app.modules.companies.models import COMPANY_COLORS, Company
from app.modules.companies.schemas import (
    CompanyCreate,
    CompanyOut,
    CompanyStats,
    CompanyUpdate,
)
from app.modules.tasks.models import OPEN_STATUSES, Task
from app.modules.time_entries.models import TimeEntry
from app.modules.time_entries.queries import billable_entries
from app.modules.users.models import User

NAME_TAKEN = "Ya tienes una empresa con ese nombre."


def get_owned(db: Session, user: User, company_id: uuid.UUID) -> Company:
    company = db.get(Company, company_id)
    if company is None or company.user_id != user.id:
        raise NotFound("No encontramos esa empresa.")
    return company


def ensure_active(company: Company) -> None:
    if not company.is_active:
        raise Unprocessable(
            "La empresa está archivada. Reactívala para registrar nuevo trabajo.",
            code="company_archived",
        )


def _name_taken(db: Session, user: User, name: str, exclude_id: uuid.UUID | None) -> bool:
    query = select(Company.id).where(
        Company.user_id == user.id, func.lower(Company.name) == name.lower()
    )
    if exclude_id is not None:
        query = query.where(Company.id != exclude_id)
    return db.scalar(query) is not None


def _next_color(db: Session, user: User) -> str:
    used = Counter(db.scalars(select(Company.color).where(Company.user_id == user.id)))
    return min(COMPANY_COLORS, key=lambda color: (used[color], COMPANY_COLORS.index(color)))


def _commit_or_name_conflict(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:  # carrera con otro guardado del mismo nombre
        db.rollback()
        raise Conflict(NAME_TAKEN, code="company_name_taken") from exc


def list_companies(db: Session, user: User, status: str) -> list[CompanyOut]:
    query = select(Company).where(Company.user_id == user.id).order_by(func.lower(Company.name))
    if status != "all":
        query = query.where(Company.status == status)
    companies = db.scalars(query).all()
    return serialize_many(db, user, companies)


def create_company(db: Session, user: User, data: CompanyCreate) -> CompanyOut:
    if _name_taken(db, user, data.name, None):
        raise Conflict(NAME_TAKEN, code="company_name_taken")
    company = Company(
        user_id=user.id,
        name=data.name,
        tax_id=data.tax_id,
        email=data.email,
        description=data.description,
        default_hourly_rate=(
            data.default_hourly_rate
            if data.default_hourly_rate is not None
            else user.default_hourly_rate
        ),
        currency=data.currency or user.currency,
        color=data.color or _next_color(db, user),
        status="active",
    )
    db.add(company)
    _commit_or_name_conflict(db)
    return serialize(db, user, company)


def has_time_entries(db: Session, company_id: uuid.UUID) -> bool:
    return (
        db.scalar(
            select(TimeEntry.id)
            .join(Task, TimeEntry.task_id == Task.id)
            .where(Task.company_id == company_id)
            .limit(1)
        )
        is not None
    )


def update_company(
    db: Session, user: User, company_id: uuid.UUID, data: CompanyUpdate
) -> CompanyOut:
    company = get_owned(db, user, company_id)
    changes = data.model_dump(exclude_unset=True)
    new_name = changes.get("name")
    if new_name is not None and _name_taken(db, user, new_name, company.id):
        raise Conflict(NAME_TAKEN, code="company_name_taken")
    new_currency = changes.get("currency")
    if (
        new_currency is not None
        and new_currency != company.currency
        and has_time_entries(db, company.id)
    ):
        # Los importes se derivan de la tarifa congelada y la moneda de la empresa: cambiarla
        # reexpresaría todo el histórico (el historial no cambia solo).
        raise Conflict(
            "No puedes cambiar la moneda: esta empresa ya tiene horas registradas.",
            code="currency_locked",
        )
    for field, value in changes.items():
        if value is None and field in {"name", "default_hourly_rate", "currency", "color"}:
            continue
        # Cambiar la tarifa NO toca registros existentes: cada uno guarda su tarifa (ADR-006).
        setattr(company, field, value)
    _commit_or_name_conflict(db)
    db.refresh(company)
    return serialize(db, user, company)


def set_archived(db: Session, user: User, company_id: uuid.UUID, archived: bool) -> CompanyOut:
    company = get_owned(db, user, company_id)
    if archived and company.is_active:
        company.status = "archived"
        company.archived_at = clock.now()
    elif not archived and not company.is_active:
        company.status = "active"
        company.archived_at = None
    db.commit()
    db.refresh(company)
    return serialize(db, user, company)


def delete_company(db: Session, user: User, company_id: uuid.UUID, confirm: str | None) -> None:
    company = get_owned(db, user, company_id)
    if (confirm or "").strip() != company.name:
        raise field_error(
            "confirm",
            "Escribe el nombre exacto de la empresa para confirmar la eliminación.",
            code="confirmation_mismatch",
        )
    db.delete(company)  # las tareas y registros se eliminan en cascada en la BD
    db.commit()


# ── Serialización con estadísticas ──────────────────────────────────────────


def _stats(db: Session, user: User, companies: Sequence[Company]) -> dict[uuid.UUID, CompanyStats]:
    ids = [c.id for c in companies]
    if not ids:
        return {}
    counts = {
        row.company_id: (row.total, row.open)
        for row in db.execute(
            select(
                Task.company_id,
                func.count().label("total"),
                func.sum(case((Task.status.in_(OPEN_STATUSES), 1), else_=0)).label("open"),
            )
            .where(Task.user_id == user.id, Task.company_id.in_(ids))
            .group_by(Task.company_id)
        )
    }
    zone = periods.get_zone(user.timezone)
    first, last = periods.month_bounds(periods.local_date(clock.now(), zone))
    month = periods.period_between(first, last, zone)
    seconds: dict[uuid.UUID, int] = defaultdict(int)
    amounts: dict[uuid.UUID, list[Decimal]] = defaultdict(list)
    by_id = {c.id: c for c in companies}
    for entry in billable_entries(db, user.id, start=month.start, end=month.end):
        company_id = entry.task.company_id
        if company_id in by_id:
            seconds[company_id] += entry.duration_seconds or 0
            amounts[company_id].append(entry.amount or Decimal(0))
    return {
        cid: CompanyStats(
            tasks_count=int(counts.get(cid, (0, 0))[0]),
            open_tasks_count=int(counts.get(cid, (0, 0))[1] or 0),
            month_seconds=seconds[cid],
            month_amount=billing.sum_amounts(amounts[cid], by_id[cid].currency),
        )
        for cid in ids
    }


def serialize_many(db: Session, user: User, companies: Sequence[Company]) -> list[CompanyOut]:
    stats = _stats(db, user, companies)
    return [CompanyOut.model_validate({**_columns(c), "stats": stats[c.id]}) for c in companies]


def serialize(db: Session, user: User, company: Company) -> CompanyOut:
    return serialize_many(db, user, [company])[0]


def _columns(company: Company) -> dict[str, object]:
    return {
        "id": company.id,
        "name": company.name,
        "color": company.color,
        "currency": company.currency,
        "status": company.status,
        "tax_id": company.tax_id,
        "email": company.email,
        "description": company.description,
        "default_hourly_rate": company.default_hourly_rate,
        "archived_at": company.archived_at,
        "created_at": company.created_at,
        "updated_at": company.updated_at,
    }
