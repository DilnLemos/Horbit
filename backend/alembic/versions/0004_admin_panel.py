"""admin: rol, suspensión y última actividad en users; bitácora admin_audit_log

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-09 00:00:00

Solo expande, segura sobre datos reales:
- `users.role` NOT NULL con valor por defecto constante: en PostgreSQL 11+ no reescribe la tabla.
  Todas las cuentas existentes quedan como 'user'; el primer administrador se nombra con
  `python -m app.cli grant-admin <correo>` (docs/deployment.md).
- `users.suspended_at` y `users.last_seen_at` nullable. `last_seen_at` se rellena con la última
  actividad de las sesiones abiertas (un único UPDATE … FROM); sin sesiones queda en NULL.
- Tabla nueva `admin_audit_log` (admin.spec.md, ADR-015).
"""
from collections.abc import Sequence
from typing import Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0004'
down_revision: Union[str, Sequence[str], None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('users', sa.Column('role', sa.Text(), server_default='user', nullable=False))
    op.create_check_constraint(op.f('ck_users_role'), 'users', "role IN ('user', 'admin')")
    op.add_column('users', sa.Column('suspended_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=True))
    op.execute(
        """
        UPDATE users AS u
        SET last_seen_at = s.last_seen
        FROM (
            SELECT user_id, max(last_seen_at) AS last_seen
            FROM sessions
            GROUP BY user_id
        ) AS s
        WHERE s.user_id = u.id
        """
    )

    op.create_table(
        'admin_audit_log',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('actor_id', sa.UUID(), nullable=True),
        sa.Column('actor_email', sa.Text(), nullable=False),
        sa.Column('action', sa.Text(), nullable=False),
        sa.Column('target_user_id', sa.UUID(), nullable=True),
        sa.Column(
            'details',
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ['actor_id'],
            ['users.id'],
            name=op.f('fk_admin_audit_log_actor_id_users'),
            ondelete='SET NULL',
        ),
        sa.ForeignKeyConstraint(
            ['target_user_id'],
            ['users.id'],
            name=op.f('fk_admin_audit_log_target_user_id_users'),
            ondelete='SET NULL',
        ),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_admin_audit_log')),
    )
    op.create_index(
        op.f('ix_admin_audit_log_created_at'), 'admin_audit_log', ['created_at'], unique=False
    )
    op.create_index(
        op.f('ix_admin_audit_log_target_user_id'),
        'admin_audit_log',
        ['target_user_id'],
        unique=False,
    )
    # También por autor: ON DELETE SET NULL lo recorre cada vez que se borra una cuenta.
    op.create_index(
        op.f('ix_admin_audit_log_actor_id'), 'admin_audit_log', ['actor_id'], unique=False
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_admin_audit_log_actor_id'), table_name='admin_audit_log')
    op.drop_index(op.f('ix_admin_audit_log_target_user_id'), table_name='admin_audit_log')
    op.drop_index(op.f('ix_admin_audit_log_created_at'), table_name='admin_audit_log')
    op.drop_table('admin_audit_log')
    op.drop_column('users', 'last_seen_at')
    op.drop_column('users', 'suspended_at')
    op.drop_constraint(op.f('ck_users_role'), 'users', type_='check')
    op.drop_column('users', 'role')
