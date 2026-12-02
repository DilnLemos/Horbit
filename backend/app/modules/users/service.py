"""Perfil y preferencias del usuario (settings.spec.md)."""

from sqlalchemy.orm import Session

from app.modules.users.models import User
from app.modules.users.schemas import UserUpdate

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
        user.preferences = {**user.effective_preferences, **updates}
    db.commit()
    db.refresh(user)
    return user
