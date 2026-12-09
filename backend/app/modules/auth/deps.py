"""Dependencias de autenticación para los routers."""

from typing import Annotated

from fastapi import Depends, Request, Response

from app.core.config import get_settings
from app.core.db import DbSession
from app.core.errors import Forbidden, Unauthorized
from app.modules.auth import service
from app.modules.users.models import ROLE_ADMIN, User

SESSION_COOKIE = "horbit_session"


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def set_session_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_ttl_days * 24 * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        SESSION_COOKIE, path="/", httponly=True, secure=settings.cookie_secure, samesite="lax"
    )


def session_token(request: Request) -> str:
    token = request.cookies.get(SESSION_COOKIE)
    if not token or len(token) > 200:
        raise Unauthorized()
    return token


def get_current_user(db: DbSession, token: Annotated[str, Depends(session_token)]) -> User:
    session = service.resolve_session(db, token)
    if session is None:
        raise Unauthorized("Tu sesión expiró. Inicia sesión de nuevo.")
    # Suspender borra las sesiones; esta comprobación cubre cualquier sesión que quedara.
    if session.user.suspended_at is not None:
        raise Unauthorized(service.SUSPENDED_MESSAGE, code="account_suspended")
    return session.user


CurrentUser = Annotated[User, Depends(get_current_user)]
SessionToken = Annotated[str, Depends(session_token)]


def get_current_admin(user: CurrentUser) -> User:
    """Usuario autenticado, no suspendido y con rol de administrador (admin.spec.md)."""
    if user.role != ROLE_ADMIN:
        raise Forbidden("Esta sección es solo para administradores.", code="admin_required")
    return user


CurrentAdmin = Annotated[User, Depends(get_current_admin)]
