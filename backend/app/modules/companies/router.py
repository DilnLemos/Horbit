import uuid
from typing import Literal

from fastapi import APIRouter, Query, status

from app.core.db import DbSession
from app.modules.auth.deps import CurrentUser
from app.modules.companies import service
from app.modules.companies.schemas import CompanyCreate, CompanyList, CompanyOut, CompanyUpdate

router = APIRouter(prefix="/companies", tags=["companies"])


@router.get("")
def list_companies(
    user: CurrentUser,
    db: DbSession,
    status_filter: Literal["active", "archived", "all"] = Query("active", alias="status"),
) -> CompanyList:
    return CompanyList(items=service.list_companies(db, user, status_filter))


@router.post("", status_code=status.HTTP_201_CREATED)
def create_company(data: CompanyCreate, user: CurrentUser, db: DbSession) -> CompanyOut:
    return service.create_company(db, user, data)


@router.get("/{company_id}")
def get_company(company_id: uuid.UUID, user: CurrentUser, db: DbSession) -> CompanyOut:
    return service.serialize(db, user, service.get_owned(db, user, company_id))


@router.patch("/{company_id}")
def update_company(
    company_id: uuid.UUID, data: CompanyUpdate, user: CurrentUser, db: DbSession
) -> CompanyOut:
    return service.update_company(db, user, company_id, data)


@router.post("/{company_id}/archive")
def archive_company(company_id: uuid.UUID, user: CurrentUser, db: DbSession) -> CompanyOut:
    return service.set_archived(db, user, company_id, archived=True)


@router.post("/{company_id}/restore")
def restore_company(company_id: uuid.UUID, user: CurrentUser, db: DbSession) -> CompanyOut:
    return service.set_archived(db, user, company_id, archived=False)


@router.delete("/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_company(
    company_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    confirm: str | None = Query(default=None, max_length=200),
) -> None:
    service.delete_company(db, user, company_id, confirm)
