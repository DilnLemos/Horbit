import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query
from fastapi.responses import Response

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.reports import service, shares
from app.modules.reports.pdf import render_report_pdf
from app.modules.reports.schemas import (
    ReportKind,
    ReportOut,
    ShareCreate,
    ShareCreated,
    SharedReportOut,
    ShareList,
    ShareOpen,
)

router = APIRouter(prefix="/reports", tags=["reports"])
# Sin sesión: quien tiene el token del enlace ve la copia.
public_router = APIRouter(prefix="/shared-reports", tags=["reports"])

FromDate = Annotated[date, Query(alias="from")]
ToDate = Annotated[date, Query(alias="to")]


@router.get("")
def report(
    company_id: uuid.UUID, from_date: FromDate, to_date: ToDate, user: CurrentUser, db: DbSession
) -> ReportOut:
    return service.build_report(db, user, company_id, from_date, to_date)


@router.get("/pdf", response_class=Response)
def report_pdf(
    company_id: uuid.UUID,
    from_date: FromDate,
    to_date: ToDate,
    user: CurrentUser,
    db: DbSession,
    number: Annotated[int | None, Query(ge=1, le=9999)] = None,
    kind: ReportKind = "billing",
    signatures: bool = False,
) -> Response:
    data = service.build_report(db, user, company_id, from_date, to_date)
    filename = service.pdf_filename(data, kind)
    return Response(
        content=render_report_pdf(data, number, kind=kind, signatures=signatures),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/shares", status_code=201)
def create_share(data: ShareCreate, user: CurrentUser, db: DbSession) -> ShareCreated:
    return shares.create_share(db, user, data)


@router.get("/shares")
def list_shares(company_id: uuid.UUID, user: CurrentUser, db: DbSession) -> ShareList:
    return shares.list_shares(db, user, company_id)


@router.delete("/shares/{share_id}", status_code=204)
def revoke_share(share_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    shares.revoke_share(db, user, share_id)


@public_router.post("/open")
def open_share(data: ShareOpen, db: DbSession) -> SharedReportOut:
    return shares.open_share(db, data.token)
