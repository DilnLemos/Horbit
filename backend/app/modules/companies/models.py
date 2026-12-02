import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, TimestampMixin, new_id

CompanyStatus = Literal["active", "archived"]

# Paleta de identificación de empresas (docs/design/design-system.md). Contraste ≥ 3:1 sobre
# la superficie oscura de la app; el texto sobre estos colores usa la tinta oscura.
COMPANY_COLORS: tuple[str, ...] = (
    "#7C9CFF",  # azul órbita
    "#4FD1C5",  # turquesa
    "#F6AD55",  # ámbar
    "#F687B3",  # rosa
    "#9AE66E",  # lima
    "#B794F4",  # violeta
    "#FC8181",  # coral
    "#63B3ED",  # celeste
)


class Company(TimestampMixin, Base):
    __tablename__ = "companies"
    __table_args__ = (
        Index("uq_companies_user_name_lower", "user_id", text("lower(name)"), unique=True),
        CheckConstraint("status IN ('active', 'archived')", name="status"),
        CheckConstraint("default_hourly_rate >= 0", name="rate_non_negative"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=new_id)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(120))
    tax_id: Mapped[str | None] = mapped_column(String(40))
    email: Mapped[str | None] = mapped_column(String(254))
    description: Mapped[str | None] = mapped_column(Text)
    default_hourly_rate: Mapped[Decimal]
    currency: Mapped[str] = mapped_column(String(3))
    color: Mapped[str] = mapped_column(String(7))
    status: Mapped[str] = mapped_column(String(16), default="active")
    archived_at: Mapped[datetime | None]

    @property
    def is_active(self) -> bool:
        return self.status == "active"
