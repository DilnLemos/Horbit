"""Registro, sesiones y recuperación de contraseña (auth.spec.md)."""

import logging
from datetime import timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock, mailer, security
from app.core.config import get_settings
from app.core.errors import Conflict, Forbidden, Unauthorized, field_error
from app.core.rate_limit import (
    email_verification_resends,
    login_failures,
    login_ip_failures,
    password_change_failures,
    password_reset_attempts,
    password_reset_requests,
    registrations,
)
from app.modules.auth.legal import TERMS_VERSION
from app.modules.auth.models import AuthSession, EmailVerificationToken, PasswordResetToken
from app.modules.auth.schemas import ChangePasswordIn, LoginIn, RegisterIn, ResetPasswordIn
from app.modules.users.models import DEFAULT_PREFERENCES, DEFAULT_TIMEZONE, User

logger = logging.getLogger("horbit.auth")

EMAIL_VERIFICATION_TTL = timedelta(hours=24)
SESSION_TOUCH_INTERVAL = timedelta(hours=1)
SUSPENDED_MESSAGE = (
    f"Tu cuenta está suspendida. Si crees que es un error, escríbenos a {mailer.CONTACT_EMAIL}."
)


def _find_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email.lower()))


def create_session(db: Session, user: User, user_agent: str | None) -> str:
    """Crea una sesión y devuelve el token en claro (solo viaja en la cookie)."""
    token = security.new_token()
    now = clock.now()
    db.add(
        AuthSession(
            user_id=user.id,
            token_hash=security.hash_token(token),
            expires_at=now + timedelta(days=get_settings().session_ttl_days),
            last_seen_at=now,
            user_agent=(user_agent or "")[:255] or None,
        )
    )
    return token


def register(
    db: Session, data: RegisterIn, ip: str, user_agent: str | None
) -> tuple[User, str, str]:
    """Crea la cuenta y devuelve (usuario, token de sesión, enlace de verificación)."""
    registrations.hit_and_check(f"ip:{ip}")
    if _find_user_by_email(db, data.email) is not None:
        raise Conflict("Ya existe una cuenta con este correo.", code="email_taken")
    now = clock.now()
    user = User(
        email=data.email,
        password_hash=security.hash_password(data.password),
        full_name=data.full_name,
        timezone=DEFAULT_TIMEZONE,
        preferences=dict(DEFAULT_PREFERENCES),
        terms_accepted_at=now,
        terms_version=TERMS_VERSION,
        last_seen_at=now,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:  # carrera: dos registros simultáneos con el mismo correo
        db.rollback()
        raise Conflict("Ya existe una cuenta con este correo.", code="email_taken") from exc
    token = create_session(db, user, user_agent)
    link = issue_email_verification(db, user)
    db.commit()
    return user, token, link


def login(db: Session, data: LoginIn, ip: str, user_agent: str | None) -> tuple[User, str]:
    pair = f"{data.email.lower()}|{ip}"
    ip_key = f"ip:{ip}"
    login_failures.check(pair)
    login_ip_failures.check(ip_key)
    user = _find_user_by_email(db, data.email)
    if not security.verify_password(user.password_hash if user else None, data.password):
        login_failures.hit(pair)
        login_ip_failures.hit(ip_key)
        raise Unauthorized("Correo o contraseña incorrectos.", code="invalid_credentials")
    assert user is not None
    login_failures.clear(pair)
    # Solo tras la contraseña correcta: con una incorrecta la respuesta es la misma que para
    # cualquier otra cuenta, así no se revela qué cuentas están suspendidas.
    if user.suspended_at is not None:
        raise Forbidden(SUSPENDED_MESSAGE, code="account_suspended")
    if security.needs_rehash(user.password_hash):
        user.password_hash = security.hash_password(data.password)
    now = clock.now()
    user.last_seen_at = now
    # Limpieza oportunista: las sesiones caducadas del usuario no sirven para nada.
    db.execute(
        delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.expires_at <= now)
    )
    token = create_session(db, user, user_agent)
    db.commit()
    return user, token


def resolve_session(db: Session, token: str) -> AuthSession | None:
    session = db.scalar(
        select(AuthSession).where(AuthSession.token_hash == security.hash_token(token))
    )
    now = clock.now()
    if session is None or session.expires_at <= now:
        return None
    if now - session.last_seen_at >= SESSION_TOUCH_INTERVAL:
        # El mismo toque horario actualiza la última actividad de la cuenta: sin escrituras extra.
        session.last_seen_at = now
        session.user.last_seen_at = now
        db.commit()
    return session


def logout(db: Session, token: str) -> None:
    db.execute(delete(AuthSession).where(AuthSession.token_hash == security.hash_token(token)))
    db.commit()


def issue_password_reset(db: Session, user: User) -> str:
    """Sustituye los tokens de restablecimiento del usuario por uno nuevo y devuelve el enlace.

    No confirma la transacción: la confirma quien llama (el flujo público o el de administración,
    que escribe la bitácora en la misma transacción). El enlace solo debe ir al correo.
    """
    settings = get_settings()
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id))
    token = security.new_token()
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=security.hash_token(token),
            expires_at=clock.now() + timedelta(minutes=settings.password_reset_ttl_minutes),
        )
    )
    return f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"


def request_password_reset(db: Session, email: str, ip: str) -> tuple[str, str] | None:
    """Crea un token de restablecimiento. Devuelve (correo, enlace) solo si la cuenta existe."""
    password_reset_requests.hit_and_check(f"ip:{ip}", f"email:{email}")
    user = _find_user_by_email(db, email)
    if user is None:
        return None
    link = issue_password_reset(db, user)
    db.commit()
    return user.email, link


def send_password_reset_email(to: str, link: str) -> None:
    minutes = get_settings().password_reset_ttl_minutes
    mailer.send_email(
        to,
        "Restablece tu contraseña de Horbit",
        "Hola,\n\n"
        "Recibimos una solicitud para restablecer la contraseña de tu cuenta de Horbit.\n"
        f"Abre este enlace para elegir una nueva (válido durante {minutes} minutos):\n\n"
        f"{link}\n\n"
        "Si no fuiste tú, ignora este correo: tu contraseña no cambiará.\n\n"
        "— Horbit · Every hour has value.",
    )


def reset_password(db: Session, data: ResetPasswordIn, ip: str) -> None:
    password_reset_attempts.hit_and_check(f"ip:{ip}")
    now = clock.now()
    # FOR UPDATE serializa peticiones simultáneas con el mismo token: solo una lo consume.
    record = db.scalar(
        select(PasswordResetToken)
        .where(PasswordResetToken.token_hash == security.hash_token(data.token))
        .with_for_update()
    )
    if record is None or record.used_at is not None or record.expires_at <= now:
        raise field_error(
            "token",
            "El enlace no es válido o ya expiró. Solicita uno nuevo.",
            code="invalid_reset_token",
        )
    user = db.get(User, record.user_id)
    assert user is not None
    user.password_hash = security.hash_password(data.password)
    record.used_at = now
    db.execute(
        delete(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id, PasswordResetToken.id != record.id
        )
    )
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
    db.commit()


def change_password(db: Session, user: User, data: ChangePasswordIn, current_token: str) -> None:
    key = f"user:{user.id}"
    password_change_failures.check(key)
    if not security.verify_password(user.password_hash, data.current_password):
        password_change_failures.hit(key)
        raise field_error(
            "current_password",
            "La contraseña actual no es correcta.",
            code="invalid_current_password",
        )
    password_change_failures.clear(key)
    user.password_hash = security.hash_password(data.new_password)
    db.execute(
        delete(AuthSession).where(
            AuthSession.user_id == user.id,
            AuthSession.token_hash != security.hash_token(current_token),
        )
    )
    db.commit()


def issue_email_verification(db: Session, user: User) -> str:
    """Sustituye los enlaces de verificación del usuario por uno nuevo y devuelve el enlace.

    No confirma la transacción: la confirma quien llama. El enlace solo debe ir al correo.
    """
    db.execute(delete(EmailVerificationToken).where(EmailVerificationToken.user_id == user.id))
    token = security.new_token()
    db.add(
        EmailVerificationToken(
            user_id=user.id,
            token_hash=security.hash_token(token),
            expires_at=clock.now() + EMAIL_VERIFICATION_TTL,
        )
    )
    return f"{get_settings().frontend_url.rstrip('/')}/verify-email?token={token}"


def send_verification_email(to: str, link: str) -> None:
    mailer.send_email(
        to,
        "Confirma tu correo de Horbit",
        "Hola,\n\n"
        "Para confirmar que este correo es tuyo, abre este enlace (válido durante 24 horas):\n\n"
        f"{link}\n\n"
        "Si no creaste una cuenta en Horbit, ignora este correo.\n\n"
        "— Horbit · Every hour has value.",
    )


def confirm_email(db: Session, token: str) -> None:
    """Verifica el correo de la cuenta dueña del token, con o sin sesión."""
    now = clock.now()
    # FOR UPDATE: con dos clics simultáneos solo uno consume el token.
    record = db.scalar(
        select(EmailVerificationToken)
        .where(EmailVerificationToken.token_hash == security.hash_token(token))
        .with_for_update()
    )
    if record is None or record.used_at is not None or record.expires_at <= now:
        raise field_error(
            "token",
            "El enlace no es válido o ya expiró. Solicita uno nuevo.",
            code="invalid_verification_token",
        )
    user = db.get(User, record.user_id)
    assert user is not None
    if user.email_verified_at is None:
        user.email_verified_at = now
    record.used_at = now
    db.commit()


def resend_email_verification(db: Session, user: User) -> tuple[str, str]:
    """Emite un enlace nuevo para la cuenta de la sesión. Devuelve (correo, enlace)."""
    if user.email_verified_at is not None:
        raise Conflict("Tu correo ya está verificado.", code="email_already_verified")
    email_verification_resends.hit_and_check(f"user:{user.id}")
    link = issue_email_verification(db, user)
    db.commit()
    return user.email, link
