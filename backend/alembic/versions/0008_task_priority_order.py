"""prioridad de las actividades y orden manual

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-26 00:00:00

Solo expande (F1-14): tres columnas en `tasks`. Numera las filas existentes para que conserven
el orden que tenían (por `updated_at`), sin tocar `updated_at`: es un relleno de datos reales,
lanza el workflow `backup` antes de publicar (deployment.md §0.5).
"""
from collections.abc import Sequence
from typing import Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '0008'
down_revision: Union[str, Sequence[str], None] = '0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('tasks', sa.Column('priority', sa.String(length=8), server_default='medium', nullable=False))
    op.add_column('tasks', sa.Column('moved', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('tasks', sa.Column('position', sa.Integer(), nullable=True))
    op.create_check_constraint(op.f('ck_tasks_priority'), 'tasks', "priority IN ('high', 'medium', 'low')")
    op.execute(
        """
        UPDATE tasks SET position = ranked.n
        FROM (
            SELECT id, row_number() OVER (PARTITION BY user_id ORDER BY updated_at DESC, id) AS n
            FROM tasks
        ) AS ranked
        WHERE tasks.id = ranked.id
        """
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f('ck_tasks_priority'), 'tasks', type_='check')
    op.drop_column('tasks', 'position')
    op.drop_column('tasks', 'moved')
    op.drop_column('tasks', 'priority')
