"""Panel de administración: métricas, gestión de cuentas y bitácora (admin.spec.md, ADR-015).

Principio: el administrador ve METADATOS, nunca el contenido de las cuentas. Todas las consultas
seleccionan columnas concretas y agregados SQL; ninguna carga filas de usuario completas para
devolverlas.

Cada acción que modifica datos: cuenta en el limitador `admin_actions`, bloquea con FOR UPDATE las
filas del administrador y del usuario afectado (en orden de id, sin bloqueos mutuos), vuelve a
comprobar bajo el bloqueo que quien actúa sigue siendo administrador, y escribe la entrada de la
bitácora en la misma transacción, con un único commit.
"""

import uuid
from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import ColumnElement, Row, Select, delete, func, or_, select
from sqlalchemy.orm import Session

from app.core import clock
from app.core.errors import Conflict, Forbidden, NotFound
from app.core.rate_limit import admin_actions
from app.modules.admin.models import (
    ACTION_PASSWORD_RESET,
    ACTION_REACTIVATE,
    ACTION_REVOKE_SESSIONS,
    ACTION_ROLE_CHANGE,
    ACTION_SUSPEND,
    CLI_ACTOR,
    AdminAuditLog,
)
from app.modules.admin.schemas import (
    AdminSessionOut,
    AdminUserDetail,
    AdminUserOut,
    AdminUserPage,
    AuditEntryOut,
    AuditPage,
    OverviewOut,
    Role,
    SignupDay,
    SortOrder,
    UserSort,
    UserStatus,
)
from app.modules.auth import service as auth_service
from app.modules.auth.models import AuthSession
from app.modules.companies.models import Company
from app.modules.tasks.models import Task
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import ROLE_ADMIN, User

# Las métricas por día se cuentan en la zona de la operación (Colombia).
STATS_ZONE = ZoneInfo("America/Bogota")
SIGNUP_DAYS = 30
USER_AUDIT_LIMIT = 20

# Misma definición de duración que el dashboard y los reportes (timecalc.duration_seconds): fin
# menos inicio, en segundos. Un registro en curso (ended_at NULL) da NULL y SUM lo ignora.
ENTRY_SECONDS = func.extract("epoch", TimeEntry.ended_at - TimeEntry.started_at)

USER_COLUMNS = (
    User.id,
    User.email,
    User.full_name,
    User.role,
    User.created_at,
    User.last_seen_at,
    User.suspended_at,
    User.terms_version,
    User.terms_accepted_at,
)


def _escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _hours(seconds: Any) -> float:
    return round(float(seconds or 0) / 3600, 2)


# ---------------------------------------------------------------- lectura


def overview(db: Session) -> OverviewOut:
    now = clock.now()
    users = db.execute(
        select(
            func.count().label("total"),
            func.count().filter(User.role == ROLE_ADMIN).label("admins"),
            func.count().filter(User.suspended_at.is_not(None)).label("suspended"),
            func.count().filter(User.last_seen_at >= now - timedelta(days=7)).label("active_7d"),
            func.count().filter(User.last_seen_at >= now - timedelta(days=30)).label("active_30d"),
        ).select_from(User)
    ).one()

    today = now.astimezone(STATS_ZONE).date()
    first_day = today - timedelta(days=SIGNUP_DAYS - 1)
    local_day = func.date(func.timezone(STATS_ZONE.key, User.created_at)).label("day")
    signups: dict[date, int] = dict(
        db.execute(
            select(local_day, func.count())
            .where(User.created_at >= datetime.combine(first_day, time.min, STATS_ZONE))
            .group_by("day")
        ).all()
    )

    entries = db.execute(
        select(func.count(), func.coalesce(func.sum(ENTRY_SECONDS), 0)).select_from(TimeEntry)
    ).one()

    return OverviewOut(
        users_total=users.total,
        admins_total=users.admins,
        suspended_total=users.suspended,
        active_7d=users.active_7d,
        active_30d=users.active_30d,
        signups_last_30d=[
            SignupDay(date=day, count=signups.get(day, 0))
            for day in (first_day + timedelta(days=i) for i in range(SIGNUP_DAYS))
        ],
        time_entries_total=entries[0],
        hours_tracked_total=_hours(entries[1]),
        companies_total=db.scalar(select(func.count()).select_from(Company)) or 0,
        tasks_total=db.scalar(select(func.count()).select_from(Task)) or 0,
    )


def _user_query(now: datetime) -> Select[Any]:
    """Columnas permitidas más los contadores, con subconsultas correlacionadas (sin N+1)."""

    def count_of(model: Any, *where: ColumnElement[bool]) -> Any:
        return (
            select(func.count())
            .select_from(model)
            .where(model.user_id == User.id, *where)
            .scalar_subquery()
        )

    tracked = (
        select(func.coalesce(func.sum(ENTRY_SECONDS), 0))
        .where(TimeEntry.user_id == User.id)
        .scalar_subquery()
    )
    return select(
        *USER_COLUMNS,
        count_of(Company).label("companies_count"),
        count_of(Task).label("tasks_count"),
        count_of(TimeEntry).label("time_entries_count"),
        tracked.label("tracked_seconds"),
        count_of(AuthSession, AuthSession.expires_at > now).label("active_sessions"),
    )


def _user_out(row: Row[Any]) -> AdminUserOut:
    return AdminUserOut(
        id=row.id,
        email=row.email,
        full_name=row.full_name,
        role=row.role,
        created_at=row.created_at,
        last_seen_at=row.last_seen_at,
        suspended_at=row.suspended_at,
        terms_version=row.terms_version,
        terms_accepted_at=row.terms_accepted_at,
        companies_count=row.companies_count,
        tasks_count=row.tasks_count,
        time_entries_count=row.time_entries_count,
        hours_tracked=_hours(row.tracked_seconds),
        active_sessions=row.active_sessions,
    )


def list_users(
    db: Session,
    *,
    q: str | None,
    status: UserStatus,
    role: Role | None,
    sort: UserSort,
    order: SortOrder,
    page: int,
    page_size: int,
) -> AdminUserPage:
    conditions: list[ColumnElement[bool]] = []
    if q and q.strip():
        pattern = f"%{_escape_like(q.strip())}%"
        conditions.append(
            or_(User.email.ilike(pattern, escape="\\"), User.full_name.ilike(pattern, escape="\\"))
        )
    if status == "active":
        conditions.append(User.suspended_at.is_(None))
    elif status == "suspended":
        conditions.append(User.suspended_at.is_not(None))
    if role is not None:
        conditions.append(User.role == role)

    total = db.scalar(select(func.count()).select_from(User).where(*conditions)) or 0
    column = {"created_at": User.created_at, "last_seen_at": User.last_seen_at, "email": User.email}
    key = column[sort].asc() if order == "asc" else column[sort].desc()
    rows = db.execute(
        _user_query(clock.now())
        .where(*conditions)
        # Sin actividad (NULL) siempre al final; el id desempata para que la paginación sea estable.
        .order_by(key.nulls_last(), User.id)
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return AdminUserPage(
        items=[_user_out(r) for r in rows], total=total, page=page, page_size=page_size
    )


def _audit_query() -> Select[Any]:
    # El correo del afectado sale de la cuenta viva (no hay copia): NULL si ya la borró.
    return (
        select(
            AdminAuditLog.id,
            AdminAuditLog.created_at,
            AdminAuditLog.action,
            AdminAuditLog.actor_id,
            AdminAuditLog.actor_email,
            AdminAuditLog.target_user_id,
            User.email.label("target_email"),
            AdminAuditLog.details,
        )
        .outerjoin(User, User.id == AdminAuditLog.target_user_id)
        .order_by(AdminAuditLog.created_at.desc(), AdminAuditLog.id.desc())
    )


def _audit_out(row: Row[Any]) -> AuditEntryOut:
    return AuditEntryOut(
        id=row.id,
        created_at=row.created_at,
        action=row.action,
        actor_id=row.actor_id,
        actor_email=row.actor_email,
        target_user_id=row.target_user_id,
        target_email=row.target_email,
        details=row.details or {},
    )


def _get_user_row(db: Session, user_id: uuid.UUID) -> Row[Any]:
    row = db.execute(_user_query(clock.now()).where(User.id == user_id)).one_or_none()
    if row is None:
        raise NotFound("No encontramos ese usuario.")
    return row


def get_user(db: Session, user_id: uuid.UUID) -> AdminUserOut:
    return _user_out(_get_user_row(db, user_id))


def get_user_detail(db: Session, user_id: uuid.UUID) -> AdminUserDetail:
    now = clock.now()
    base = _user_out(_get_user_row(db, user_id))
    sessions = db.execute(
        select(
            AuthSession.id,
            AuthSession.created_at,
            AuthSession.last_seen_at,
            AuthSession.expires_at,
            AuthSession.user_agent,
        )
        .where(AuthSession.user_id == user_id, AuthSession.expires_at > now)
        .order_by(AuthSession.last_seen_at.desc(), AuthSession.id)
    ).all()
    audit = db.execute(
        _audit_query().where(AdminAuditLog.target_user_id == user_id).limit(USER_AUDIT_LIMIT)
    ).all()
    return AdminUserDetail(
        **base.model_dump(),
        sessions=[
            AdminSessionOut(
                id=s.id,
                created_at=s.created_at,
                last_seen_at=s.last_seen_at,
                expires_at=s.expires_at,
                user_agent=s.user_agent,
            )
            for s in sessions
        ],
        audit=[_audit_out(r) for r in audit],
    )


def audit_log(
    db: Session,
    *,
    target_user_id: uuid.UUID | None,
    actor_id: uuid.UUID | None,
    action: str | None,
    page: int,
    page_size: int,
) -> AuditPage:
    conditions: list[ColumnElement[bool]] = []
    if target_user_id is not None:
        conditions.append(AdminAuditLog.target_user_id == target_user_id)
    if actor_id is not None:
        conditions.append(AdminAuditLog.actor_id == actor_id)
    if action is not None:
        conditions.append(AdminAuditLog.action == action)
    total = db.scalar(select(func.count()).select_from(AdminAuditLog).where(*conditions)) or 0
    rows = db.execute(
        _audit_query().where(*conditions).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return AuditPage(
        items=[_audit_out(r) for r in rows], total=total, page=page, page_size=page_size
    )


# ---------------------------------------------------------------- acciones


def _reject_self(actor: User, user_id: uuid.UUID, message: str) -> None:
    if actor.id == user_id:
        raise Conflict(message, code="cannot_target_self")


def _lock_target(db: Session, actor: User, user_id: uuid.UUID) -> User:
    """Cuenta la acción, bloquea administrador y afectado y devuelve el afectado.

    Bloquear también la fila del administrador serializa acciones cruzadas: si dos
    administradores se quitan el rol a la vez, el segundo espera, ve que ya no es administrador
    y recibe 403, así que nunca se quedan los dos sin rol.
    """
    admin_actions.hit_and_check(f"user:{actor.id}")
    rows = db.scalars(
        select(User)
        .where(User.id.in_([actor.id, user_id]))
        .order_by(User.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).all()
    by_id = {u.id: u for u in rows}
    current = by_id.get(actor.id)
    if current is None or not current.is_admin:
        raise Forbidden("Esta sección es solo para administradores.", code="admin_required")
    target = by_id.get(user_id)
    if target is None:
        raise NotFound("No encontramos ese usuario.")
    return target


def _audit(
    db: Session,
    *,
    actor_id: uuid.UUID | None,
    actor_email: str,
    action: str,
    target: User,
    details: dict[str, Any] | None = None,
) -> None:
    db.add(
        AdminAuditLog(
            actor_id=actor_id,
            actor_email=actor_email,
            action=action,
            target_user_id=target.id,
            details=details or {},
        )
    )


def _revoke_sessions(db: Session, user: User) -> int:
    revoked = db.scalars(
        delete(AuthSession).where(AuthSession.user_id == user.id).returning(AuthSession.id)
    ).all()
    return len(revoked)


def suspend_user(db: Session, actor: User, user_id: uuid.UUID, reason: str) -> AdminUserOut:
    _reject_self(actor, user_id, "No puedes suspender tu propia cuenta.")
    target = _lock_target(db, actor, user_id)
    if target.role == ROLE_ADMIN:
        raise Conflict(
            "No se puede suspender a un administrador. Quítale el rol primero.",
            code="cannot_suspend_admin",
        )
    if target.suspended_at is not None:
        raise Conflict("La cuenta ya está suspendida.", code="already_suspended")
    target.suspended_at = clock.now()
    revoked = _revoke_sessions(db, target)
    _audit(
        db,
        actor_id=actor.id,
        actor_email=actor.email,
        action=ACTION_SUSPEND,
        target=target,
        details={"reason": reason, "sessions_revoked": revoked},
    )
    db.commit()
    return get_user(db, user_id)


def reactivate_user(db: Session, actor: User, user_id: uuid.UUID) -> AdminUserOut:
    target = _lock_target(db, actor, user_id)
    if target.suspended_at is None:
        raise Conflict("La cuenta no está suspendida.", code="not_suspended")
    target.suspended_at = None
    _audit(db, actor_id=actor.id, actor_email=actor.email, action=ACTION_REACTIVATE, target=target)
    db.commit()
    return get_user(db, user_id)


def revoke_user_sessions(db: Session, actor: User, user_id: uuid.UUID) -> AdminUserOut:
    _reject_self(
        actor, user_id, "Para cerrar tus propias sesiones usa Configuración o cierra sesión."
    )
    target = _lock_target(db, actor, user_id)
    revoked = _revoke_sessions(db, target)
    _audit(
        db,
        actor_id=actor.id,
        actor_email=actor.email,
        action=ACTION_REVOKE_SESSIONS,
        target=target,
        details={"sessions_revoked": revoked},
    )
    db.commit()
    return get_user(db, user_id)


def send_password_reset(db: Session, actor: User, user_id: uuid.UUID) -> tuple[str, str]:
    """Emite un enlace de restablecimiento. Devuelve (correo, enlace) SOLO para enviar el correo:
    el enlace nunca va en la respuesta HTTP ni en la bitácora."""
    target = _lock_target(db, actor, user_id)
    if target.suspended_at is not None:
        raise Conflict(
            "La cuenta está suspendida. Reactívala antes de enviar un enlace.",
            code="user_suspended",
        )
    link = auth_service.issue_password_reset(db, target)
    _audit(
        db,
        actor_id=actor.id,
        actor_email=actor.email,
        action=ACTION_PASSWORD_RESET,
        target=target,
    )
    db.commit()
    return target.email, link


def _apply_role(target: User, role: Role) -> str:
    if target.role == role:
        raise Conflict("El usuario ya tiene ese rol.", code="role_unchanged")
    if role == ROLE_ADMIN and target.suspended_at is not None:
        raise Conflict(
            "No se puede nombrar administrador a una cuenta suspendida.", code="user_suspended"
        )
    previous = target.role
    target.role = role
    return previous


def set_role(db: Session, actor: User, user_id: uuid.UUID, role: Role) -> AdminUserOut:
    # Nadie cambia su propio rol: así siempre queda al menos un administrador.
    _reject_self(actor, user_id, "No puedes cambiar tu propio rol.")
    target = _lock_target(db, actor, user_id)
    previous = _apply_role(target, role)
    _audit(
        db,
        actor_id=actor.id,
        actor_email=actor.email,
        action=ACTION_ROLE_CHANGE,
        target=target,
        details={"from": previous, "to": role},
    )
    db.commit()
    return get_user(db, user_id)


def set_role_by_email(db: Session, email: str, role: Role) -> User:
    """Cambio de rol desde la línea de comandos (`python -m app.cli`); autor `cli`."""
    target = db.scalar(
        select(User).where(func.lower(User.email) == email.strip().lower()).with_for_update()
    )
    if target is None:
        raise NotFound(f"No existe una cuenta con el correo {email.strip()}.")
    previous = _apply_role(target, role)
    _audit(
        db,
        actor_id=None,
        actor_email=CLI_ACTOR,
        action=ACTION_ROLE_CHANGE,
        target=target,
        details={"from": previous, "to": role},
    )
    db.commit()
    return target
