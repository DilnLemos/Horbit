"""rate_limit_hits: límites de intentos en PostgreSQL (L-10)

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-04 00:00:00

Una fila por intento; el índice (limiter, key, hit_at) cubre el conteo de la ventana deslizante,
la poda y `clear`/`reset`. La tabla se mantiene pequeña: cada escritura borra filas caducadas.
Solo expande: tabla nueva, sin tocar datos existentes.
"""
from collections.abc import Sequence
from typing import Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '0003'
down_revision: Union[str, Sequence[str], None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'rate_limit_hits',
        sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column('limiter', sa.Text(), nullable=False),
        sa.Column('key', sa.Text(), nullable=False),
        sa.Column('hit_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_rate_limit_hits')),
    )
    op.create_index(
        'ix_rate_limit_hits_limiter_key_hit_at',
        'rate_limit_hits',
        ['limiter', 'key', 'hit_at'],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ix_rate_limit_hits_limiter_key_hit_at', table_name='rate_limit_hits')
    op.drop_table('rate_limit_hits')
