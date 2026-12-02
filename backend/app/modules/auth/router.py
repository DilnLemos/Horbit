from fastapi import APIRouter, BackgroundTasks, Request, Response, status

from app.core.db import DbSession
from app.modules.auth import service
from app.modules.auth.deps import (
    SESSION_COOKIE,
    CurrentUser,
    SessionToken,
    clear_session_cookie,
    client_ip,
    set_session_cookie,
)
from app.modules.auth.schemas import (
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    MessageOut,
    RegisterIn,
    ResetPasswordIn,
)
from app.modules.users.schemas import UserOut, user_out

router = APIRouter(prefix="/auth", tags=["auth"])

FORGOT_MESSAGE = (
    "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña."
)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, request: Request, response: Response, db: DbSession) -> UserOut:
    user, token = service.register(
        db, data, client_ip(request), request.headers.get("user-agent")
    )
    set_session_cookie(response, token)
    return user_out(user)


@router.post("/login")
def login(data: LoginIn, request: Request, response: Response, db: DbSession) -> UserOut:
    user, token = service.login(db, data, client_ip(request), request.headers.get("user-agent"))
    set_session_cookie(response, token)
    return user_out(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: DbSession) -> None:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        service.logout(db, token)
    clear_session_cookie(response)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return user_out(user)


@router.post("/password/forgot", status_code=status.HTTP_202_ACCEPTED)
def forgot_password(
    data: ForgotPasswordIn, request: Request, background: BackgroundTasks, db: DbSession
) -> MessageOut:
    result = service.request_password_reset(db, data.email, client_ip(request))
    if result is not None:
        # En segundo plano: la respuesta tarda lo mismo exista o no la cuenta.
        background.add_task(service.send_password_reset_email, *result)
    return MessageOut(message=FORGOT_MESSAGE)


@router.post("/password/reset", status_code=status.HTTP_204_NO_CONTENT)
def reset_password(data: ResetPasswordIn, request: Request, db: DbSession) -> None:
    service.reset_password(db, data, client_ip(request))


@router.post("/password/change", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    data: ChangePasswordIn, user: CurrentUser, token: SessionToken, db: DbSession
) -> None:
    service.change_password(db, user, data, token)
