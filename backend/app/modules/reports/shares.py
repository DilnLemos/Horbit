"""Enlace temporal de solo lectura del reporte de horas (reports.spec.md, AC-REP-08…12).

El token solo existe en la URL que se devuelve al crear y en el cuerpo de `open_share`: en la base
queda su hash y nunca se registra ni va en mensajes de error.
"""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, defer

from app.core import clock
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.core.errors import NotFound
from app.core.rate_limit import report_shares
from app.core.security import hash_token, new_token
from app.modules.companies import service as companies
from app.modules.dashboard.schemas import DatePeriod
from app.modules.reports import service
from app.modules.reports.models import ReportShare
from app.modules.reports.schemas import (
    ShareCreate,
    ShareCreated,
    SharedEntry,
    SharedReportOut,
    SharedSnapshot,
    SharedTask,
    SharedTotals,
    ShareList,
    ShareOut,
)
from app.modules.users.models import User


class ShareUnavailable(NotFound):
    """El mismo error para inexistente, vencido, revocado y suspendido: no revela cuál."""

    code = "share_unavailable"
    message = "Este enlace no está disponible."


def create_share(db: Session, user: User, data: ShareCreate) -> ShareCreated:
    # El orden importa: un 422 o una empresa ajena no gastan cupo.
    report = service.build_report(db, user, data.company_id, data.from_, data.to)
    report_shares.hit_and_check(f"user:{user.id}")
    snapshot = SharedSnapshot(
        professional_name=report.professional.full_name,
        company_name=report.company.name,
        period=report.period,
        currency=report.currency,
        timezone=report.timezone,
        time_format=report.time_format,
        generated_at=report.generated_at,
        entries=[SharedEntry.model_validate(e) for e in report.entries],
        tasks=[SharedTask.model_validate(t) for t in report.tasks],
        totals=SharedTotals.model_validate(report.totals),
    )
    token = new_token()
    share = ReportShare(
        user_id=user.id,
        company_id=data.company_id,
        token_hash=hash_token(token),
        period_from=data.from_,
        period_to=data.to,
        snapshot=snapshot.model_dump(mode="json"),
        expires_at=report.generated_at + timedelta(minutes=data.expires_in_minutes),
        created_at=report.generated_at,
    )
    db.add(share)
    try:
        db.commit()
    except IntegrityError as exc:  # la empresa se borró mientras se creaba
        db.rollback()
        raise NotFound() from exc
    url = f"{get_settings().frontend_url.rstrip('/')}/reporte#{token}"
    return ShareCreated(**dict(_serialize(share)), url=url)


def list_shares(db: Session, user: User, company_id: uuid.UUID) -> ShareList:
    companies.get_owned(db, user, company_id)
    shares = db.scalars(
        select(ReportShare)
        .options(defer(ReportShare.snapshot))  # la lista no la necesita
        .where(
            ReportShare.user_id == user.id,
            ReportShare.company_id == company_id,
            ReportShare.expires_at > clock.now(),
        )
        .order_by(ReportShare.created_at.desc())
    )
    return ShareList(items=[_serialize(s) for s in shares])


def revoke_share(db: Session, user: User, share_id: uuid.UUID) -> None:
    deleted = db.scalar(
        delete(ReportShare)
        .where(ReportShare.id == share_id, ReportShare.user_id == user.id)
        .returning(ReportShare.id)
    )
    if deleted is None:
        raise NotFound()
    db.commit()


def open_share(db: Session, token: str) -> SharedReportOut:
    row = db.execute(
        select(ReportShare.snapshot, ReportShare.expires_at)
        .join(User, User.id == ReportShare.user_id)
        .where(
            ReportShare.token_hash == hash_token(token),
            ReportShare.expires_at > clock.now(),
            User.suspended_at.is_(None),
        )
    ).one_or_none()
    if row is None:
        raise ShareUnavailable()
    return SharedReportOut.model_validate({**row.snapshot, "expires_at": row.expires_at})


def purge_expired() -> datetime | None:
    """Borra las copias vencidas de todas las cuentas y devuelve el próximo vencimiento."""
    with SessionLocal() as db:
        db.execute(delete(ReportShare).where(ReportShare.expires_at <= clock.now()))
        db.commit()
        return db.scalar(select(func.min(ReportShare.expires_at)))


def _serialize(share: ReportShare) -> ShareOut:
    return ShareOut(
        id=share.id,
        period=DatePeriod(from_=share.period_from, to=share.period_to),
        created_at=share.created_at,
        expires_at=share.expires_at,
    )
