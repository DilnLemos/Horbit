"""users: prueba de la autorización de tratamiento de datos (Ley 1581/2012)

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-03 00:00:00

Solo expande: columnas nullable y sin backfill (las cuentas previas no aceptaron la política).
"""
from collections.abc import Sequence
from typing import Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '0002'
down_revision: Union[str, Sequence[str], None] = '0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('users', sa.Column('terms_accepted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('terms_version', sa.Text(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'terms_version')
    op.drop_column('users', 'terms_accepted_at')
