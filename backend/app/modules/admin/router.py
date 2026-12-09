"""Rutas del panel de administración (admin.spec.md). Todas exigen un administrador."""

import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from pydantic import AfterValidator

from app.core.db import DbSession
from app.core.schemas import no_nul
from app.modules.admin import service
from app.modules.admin.schemas import (
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
    AdminMessageOut,
    AdminUserDetail,
    AdminUserOut,
    AdminUserPage,
    AuditAction,
    AuditPage,
    OverviewOut,
    Role,
    RoleIn,
    SortOrder,
    SuspendIn,
    UserSort,
    UserStatus,
)
from app.modules.auth import service as auth_service
from app.modules.auth.deps import CurrentAdmin, get_current_admin

# La dependencia a nivel de router protege TODAS las rutas, también las que no necesitan al
# administrador como parámetro. FastAPI la resuelve una sola vez por petición.
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(get_current_admin)])

Page = Annotated[int, Query(ge=1, le=100_000)]
PageSize = Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)]

RESET_SENT_MESSAGE = "Enviamos al usuario un correo con un enlace para restablecer su contraseña."


@router.get("/overview")
def overview(db: DbSession) -> OverviewOut:
    return service.overview(db)


@router.get("/users")
def list_users(
    db: DbSession,
    q: Annotated[str | None, Query(max_length=100), AfterValidator(no_nul)] = None,
    status_filter: Annotated[UserStatus, Query(alias="status")] = "all",
    role: Role | None = None,
    sort: UserSort = "created_at",
    order: SortOrder = "desc",
    page: Page = 1,
    page_size: PageSize = DEFAULT_PAGE_SIZE,
) -> AdminUserPage:
    return service.list_users(
        db,
        q=q,
        status=status_filter,
        role=role,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )


@router.get("/users/{user_id}")
def get_user(user_id: uuid.UUID, db: DbSession) -> AdminUserDetail:
    return service.get_user_detail(db, user_id)


@router.post("/users/{user_id}/suspend")
def suspend_user(
    user_id: uuid.UUID, data: SuspendIn, admin: CurrentAdmin, db: DbSession
) -> AdminUserOut:
    return service.suspend_user(db, admin, user_id, data.reason)


@router.post("/users/{user_id}/reactivate")
def reactivate_user(user_id: uuid.UUID, admin: CurrentAdmin, db: DbSession) -> AdminUserOut:
    return service.reactivate_user(db, admin, user_id)


@router.post("/users/{user_id}/sessions/revoke")
def revoke_sessions(user_id: uuid.UUID, admin: CurrentAdmin, db: DbSession) -> AdminUserOut:
    return service.revoke_user_sessions(db, admin, user_id)


@router.post("/users/{user_id}/password-reset", status_code=status.HTTP_202_ACCEPTED)
def password_reset(
    user_id: uuid.UUID, admin: CurrentAdmin, background: BackgroundTasks, db: DbSession
) -> AdminMessageOut:
    email, link = service.send_password_reset(db, admin, user_id)
    # El enlace solo viaja por correo: nunca en la respuesta.
    background.add_task(auth_service.send_password_reset_email, email, link)
    return AdminMessageOut(message=RESET_SENT_MESSAGE)


@router.put("/users/{user_id}/role")
def set_role(user_id: uuid.UUID, data: RoleIn, admin: CurrentAdmin, db: DbSession) -> AdminUserOut:
    return service.set_role(db, admin, user_id, data.role)


@router.get("/audit-log")
def audit_log(
    db: DbSession,
    target_user_id: uuid.UUID | None = None,
    actor_id: uuid.UUID | None = None,
    action: AuditAction | None = None,
    page: Page = 1,
    page_size: PageSize = DEFAULT_PAGE_SIZE,
) -> AuditPage:
    return service.audit_log(
        db,
        target_user_id=target_user_id,
        actor_id=actor_id,
        action=action,
        page=page,
        page_size=page_size,
    )
