"""Perfil, preferencias y supresión de la cuenta del usuario (settings.spec.md)."""

import logging
from datetime import time

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core import clock, security
from app.core.errors import field_error
from app.core.rate_limit import password_change_failures
from app.domain import periods
from app.modules.users.models import User
from app.modules.users.schemas import DeleteAccountIn, UserUpdate

logger = logging.getLogger("horbit")

# Campos que no admiten nulo: en la entrada, None significa "sin cambios".
_NON_NULLABLE = {"full_name", "default_hourly_rate", "currency", "timezone"}


def update_profile(db: Session, user: User, data: UserUpdate) -> User:
    changes = data.model_dump(exclude_unset=True, exclude={"preferences"})
    for field, value in changes.items():
        if value is None and field in _NON_NULLABLE:
            continue
        setattr(user, field, value)
    if data.preferences is not None:
        updates = data.preferences.model_dump(exclude_none=True)
        previous = user.effective_preferences
        user.preferences = {**previous, **updates}
        if user.preferences["blocks_reminder_enabled"]:
            now = clock.now()
            at = time.fromisoformat(user.preferences["blocks_reminder_time"])
            zone = periods.get_zone(user.timezone)
            previous_cut = user.blocks_reminder_cut_at
            activated = not previous["blocks_reminder_enabled"]
            # Cambiar la hora solo mueve el corte si la nueva deja un vencimiento ya pasado: así
            # empieza mañana sin perder lo pendiente cuando la hora de hoy aún no llegó.
            overdue = (
                user.preferences["blocks_reminder_time"] != previous["blocks_reminder_time"]
                and previous_cut is not None
                and periods.next_cut(previous_cut, at, zone) <= now
            )
            if activated or overdue:
                # El primer correo cubre las 24 h previas; si la hora de hoy ya pasó, es mañana.
                cut = periods.last_cut(now, at, zone)
                user.blocks_reminder_cut_at = max(previous_cut or cut, cut)
    db.commit()
    db.refresh(user)
    return user


def delete_account(db: Session, user: User, data: DeleteAccountIn) -> None:
    """Borra la cuenta y todos sus datos (Ley 1581, derecho de supresión; AC-SET-06…08).

    Comparte el contador de fallos con el cambio de contraseña: las dos operaciones verifican la
    contraseña actual, así que una sesión robada no suma dos cupos para adivinarla. El contador
    vive en memoria, de modo que el fallo registrado no se pierde con el rollback de la petición.
    """
    key = f"user:{user.id}"
    password_change_failures.check(key)
    if not security.verify_password(user.password_hash, data.password):
        password_change_failures.hit(key)
        raise field_error(
            "password", "La contraseña no es correcta.", code="invalid_current_password"
        )
    password_change_failures.clear(key)
    user_id = user.id
    # Una sola sentencia: las claves foráneas ON DELETE CASCADE de la base de datos borran
    # sesiones, tokens, empresas, actividades, registros y bloques planificados en la misma
    # transacción.
    db.execute(delete(User).where(User.id == user_id))
    db.commit()
    logger.info("Cuenta eliminada a petición del usuario %s", user_id)
