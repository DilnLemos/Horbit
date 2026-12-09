import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import ForeignKey, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, new_id

# Acciones registradas en la bitácora (admin.spec.md).
ACTION_SUSPEND = "suspend"
ACTION_REACTIVATE = "reactivate"
ACTION_REVOKE_SESSIONS = "revoke_sessions"
ACTION_PASSWORD_RESET = "password_reset"  # noqa: S105  # nombre de acción, no una clave
ACTION_ROLE_CHANGE = "role_change"
ACTIONS = (
    ACTION_SUSPEND,
    ACTION_REACTIVATE,
    ACTION_REVOKE_SESSIONS,
    ACTION_PASSWORD_RESET,
    ACTION_ROLE_CHANGE,
)
# Autor de las entradas escritas desde la línea de comandos (`python -m app.cli`).
CLI_ACTOR = "cli"


class AdminAuditLog(Base):
    """Bitácora de acciones de administración (ADR-015).

    Del autor se guarda una copia del correo (solo administradores o `cli`), para que la entrada
    siga siendo legible si su cuenta se borra. Del usuario afectado solo se guarda el id, que pasa a
    NULL si borra su cuenta: tras la supresión no debe quedar identificable (Ley 1581).
    """

    __tablename__ = "admin_audit_log"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    actor_email: Mapped[str] = mapped_column(Text)
    action: Mapped[str] = mapped_column(Text)
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True
    )
    details: Mapped[dict[str, Any]] = mapped_column(
        JSONB, default=dict, server_default=text("'{}'::jsonb")
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now(), index=True)
