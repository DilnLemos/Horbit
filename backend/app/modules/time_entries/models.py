import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, TimestampMixin, new_id
from app.domain import billing, timecalc
from app.modules.tasks.models import Task

ENTRY_SOURCES = ("manual", "timer", "planned")

# La restricción de exclusión que impide solapes por usuario se crea en la migración
# 0001 (EXCLUDE USING gist … tstzrange …) porque depende de la extensión btree_gist.
OVERLAP_CONSTRAINT = "ex_time_entries_no_overlap"
RUNNING_INDEX = "uq_time_entries_one_running_per_user"


class TimeEntry(TimestampMixin, Base):
    __tablename__ = "time_entries"
    __table_args__ = (
        CheckConstraint("ended_at IS NULL OR ended_at > started_at", name="valid_range"),
        CheckConstraint("hourly_rate >= 0", name="rate_non_negative"),
        CheckConstraint("source IN ('manual', 'timer', 'planned')", name="source"),
        Index(RUNNING_INDEX, "user_id", unique=True, postgresql_where=text("ended_at IS NULL")),
        Index("ix_time_entries_user_started", "user_id", "started_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    task_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tasks.id", ondelete="CASCADE"), index=True
    )
    started_at: Mapped[datetime]
    ended_at: Mapped[datetime | None]
    hourly_rate: Mapped[Decimal]  # tarifa congelada al crear el registro (ADR-006)
    billable: Mapped[bool] = mapped_column(default=True)
    notes: Mapped[str | None] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(16), default="manual")
    # Recordatorio del cronómetro: última respuesta «Sigo trabajando» y correo ya enviado.
    timer_confirmed_at: Mapped[datetime | None]
    timer_reminded_at: Mapped[datetime | None]

    task: Mapped[Task] = relationship(lazy="joined")

    @property
    def is_running(self) -> bool:
        return self.ended_at is None

    @property
    def duration_seconds(self) -> int | None:
        if self.ended_at is None:
            return None
        return timecalc.duration_seconds(self.started_at, self.ended_at)

    @property
    def amount(self) -> Decimal | None:
        seconds = self.duration_seconds
        if seconds is None:
            return None
        return billing.entry_amount(self.hourly_rate, seconds, self.task.company.currency)

    @property
    def counts_for_billing(self) -> bool:
        """Terminado, facturable y de una actividad no cancelada."""
        return self.ended_at is not None and self.billable and self.task.status != "cancelled"
