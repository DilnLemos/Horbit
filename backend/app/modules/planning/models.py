import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, TimestampMixin, new_id
from app.modules.companies.models import Company
from app.modules.tasks.models import Task


class PlannedEvent(TimestampMixin, Base):
    """Bloque de tiempo planificado. Nunca suma horas ni importes."""

    __tablename__ = "planned_events"
    __table_args__ = (
        CheckConstraint("ends_at > starts_at", name="valid_range"),
        Index("ix_planned_events_user_starts", "user_id", "starts_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    company_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("companies.id", ondelete="SET NULL"), index=True
    )
    task_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("tasks.id", ondelete="SET NULL"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    notes: Mapped[str | None] = mapped_column(Text)
    starts_at: Mapped[datetime]
    ends_at: Mapped[datetime]
    converted_entry_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("time_entries.id", ondelete="SET NULL")
    )
    # Ya salió en un correo de bloques sin registrar: no se vuelve a avisar.
    reminded_at: Mapped[datetime | None]

    company: Mapped[Company | None] = relationship(lazy="joined")
    task: Mapped[Task | None] = relationship(lazy="joined")
