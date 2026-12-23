"""recordatorios: marcas del aviso del cronómetro, del correo diario y de los bloques avisados

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-23 00:00:00

Solo expande (F1-05): cuatro columnas nulas, sin relleno ni UPDATE.
"""
from collections.abc import Sequence
from typing import Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '0006'
down_revision: Union[str, Sequence[str], None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('users', sa.Column('blocks_reminder_cut_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('time_entries', sa.Column('timer_confirmed_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('time_entries', sa.Column('timer_reminded_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('planned_events', sa.Column('reminded_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('planned_events', 'reminded_at')
    op.drop_column('time_entries', 'timer_reminded_at')
    op.drop_column('time_entries', 'timer_confirmed_at')
    op.drop_column('users', 'blocks_reminder_cut_at')
