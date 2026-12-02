"""Reloj de la aplicación. Toda lectura de "ahora" pasa por aquí para poder fijarla en pruebas."""

from datetime import UTC, datetime


def now() -> datetime:
    """Instante actual en UTC, truncado al segundo (precisión de almacenamiento)."""
    return datetime.now(UTC).replace(microsecond=0)
