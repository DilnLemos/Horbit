import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Literal, get_args

from sqlalchemy import CheckConstraint, ForeignKey, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base, TimestampMixin, new_id
from app.modules.companies.models import Company

TaskStatus = Literal["pending", "in_progress", "completed", "delivered", "cancelled"]
TASK_STATUSES: tuple[str, ...] = get_args(TaskStatus)
OPEN_STATUSES: tuple[str, ...] = ("pending", "in_progress")
# Van al final de la lista y no se mueven a mano.
CLOSED_STATUSES: tuple[str, ...] = ("delivered", "cancelled")

TaskPriority = Literal["high", "medium", "low"]
TASK_PRIORITIES: tuple[str, ...] = get_args(TaskPriority)  # de mayor a menor


class Task(TimestampMixin, Base):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'in_progress', 'completed', 'delivered', 'cancelled')",
            name="status",
        ),
        CheckConstraint("priority IN ('high', 'medium', 'low')", name="priority"),
        CheckConstraint("hourly_rate IS NULL OR hourly_rate >= 0", name="rate_non_negative"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("companies.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="pending")
    priority: Mapped[str] = mapped_column(String(8), default="medium", server_default="medium")
    # Puesto en el orden de la cuenta; nulo solo en filas que insertó un backend anterior.
    position: Mapped[int | None]
    moved: Mapped[bool] = mapped_column(default=False, server_default=false())
    hourly_rate: Mapped[Decimal | None]
    due_date: Mapped[date | None]
    completed_at: Mapped[datetime | None]
    delivered_at: Mapped[datetime | None]

    company: Mapped[Company] = relationship(lazy="joined")

    @property
    def effective_hourly_rate(self) -> Decimal:
        """Tarifa que se congelará en el próximo registro de tiempo."""
        return (
            self.hourly_rate if self.hourly_rate is not None else self.company.default_hourly_rate
        )
