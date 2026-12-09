"""Tareas de administración por línea de comandos.

Uso (desde backend/, con DATABASE_URL apuntando a la base deseada):

    uv run python -m app.cli grant-admin persona@correo.co
    uv run python -m app.cli revoke-admin persona@correo.co

Es la vía para nombrar al primer administrador (docs/deployment.md). Cada cambio queda en la
bitácora `admin_audit_log` con autor `cli`.
"""

import argparse
import sys
from collections.abc import Sequence

import app.models  # noqa: F401  # registra todos los modelos (relaciones entre tablas)
from app.core.db import SessionLocal
from app.core.errors import DomainError
from app.modules.admin import service
from app.modules.admin.schemas import Role

COMMANDS: dict[str, Role] = {"grant-admin": "admin", "revoke-admin": "user"}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m app.cli",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("grant-admin", help="Da el rol de administrador.").add_argument("email")
    commands.add_parser("revoke-admin", help="Quita el rol de administrador.").add_argument("email")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    role = COMMANDS[args.command]
    with SessionLocal() as db:
        try:
            user = service.set_role_by_email(db, args.email, role)
        except DomainError as exc:
            db.rollback()
            if exc.code == "role_unchanged":
                print(f"Sin cambios: {args.email} ya tiene el rol '{role}'.")
                return 0
            print(f"Error: {exc.message}", file=sys.stderr)
            return 1
    print(f"Listo: {user.email} ahora tiene el rol '{role}'.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
