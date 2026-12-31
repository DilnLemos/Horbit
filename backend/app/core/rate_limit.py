"""Limitador de intentos con ventana deslizante, guardado en PostgreSQL (L-10).

Cada intento es una fila de `rate_limit_hits`. Al vivir en la base de datos, los límites
sobreviven a reinicios del proceso (Render free los reinicia a menudo) y se comparten entre
procesos o réplicas.

Los intentos se escriben en una transacción propia, independiente de la sesión de la petición:
un inicio de sesión fallido lanza un error y la sesión de la petición se revierte, pero el
intento debe quedar contado. Un bloqueo consultivo por limitador+clave serializa las peticiones
concurrentes sobre la misma clave para que `hit_and_check` no deje pasar más intentos de la cuenta.

El tiempo sale de `app.core.clock` (no de `now()` de PostgreSQL) para poder fijarlo en pruebas.
"""

from datetime import datetime, timedelta

from sqlalchemy import (
    BigInteger,
    Column,
    Connection,
    DateTime,
    Engine,
    Identity,
    Index,
    Table,
    Text,
    delete,
    func,
    insert,
    select,
)

from app.core import clock
from app.core.db import Base, engine
from app.core.errors import RateLimited

# Filas caducadas que se borran como máximo en cada escritura (de cualquier clave del limitador).
SWEEP_BATCH = 200

rate_limit_hits = Table(
    "rate_limit_hits",
    Base.metadata,
    Column("id", BigInteger, Identity(), primary_key=True),
    Column("limiter", Text, nullable=False),
    Column("key", Text, nullable=False),
    Column("hit_at", DateTime(timezone=True), nullable=False),
    Index("ix_rate_limit_hits_limiter_key_hit_at", "limiter", "key", "hit_at"),
)


class RateLimiter:
    def __init__(
        self, name: str, *, max_hits: int, window_seconds: int, db: Engine | None = None
    ) -> None:
        self.name = name
        self.max_hits = max_hits
        self.window = timedelta(seconds=window_seconds)
        self._engine = db or engine

    def _cutoff(self) -> datetime:
        # Cuenta un intento mientras now - hit_at <= ventana (igual que la versión en memoria).
        return clock.now() - self.window

    def _over_limit(self, conn: Connection, keys: tuple[str, ...], cutoff: datetime) -> bool:
        t = rate_limit_hits
        counts = conn.execute(
            select(func.count())
            .where(t.c.limiter == self.name, t.c.key.in_(keys), t.c.hit_at >= cutoff)
            .group_by(t.c.key)
        ).scalars()
        return any(n >= self.max_hits for n in counts)

    def _lock(self, conn: Connection, keys: tuple[str, ...]) -> None:
        # Orden fijo para que dos transacciones con varias claves no se bloqueen mutuamente.
        for key in sorted(set(keys)):
            conn.execute(
                select(func.pg_advisory_xact_lock(func.hashtextextended(f"{self.name}:{key}", 0)))
            )

    def _record(self, conn: Connection, keys: tuple[str, ...], now: datetime) -> None:
        t = rate_limit_hits
        conn.execute(insert(t), [{"limiter": self.name, "key": k, "hit_at": now} for k in keys])
        # Poda sin trabajos en segundo plano: cada escritura borra un lote de filas caducadas del
        # limitador. SKIP LOCKED evita esperas y bloqueos mutuos entre podas concurrentes.
        expired = (
            select(t.c.id)
            .where(t.c.limiter == self.name, t.c.hit_at < now - self.window)
            .limit(SWEEP_BATCH)
            .with_for_update(skip_locked=True)
        )
        conn.execute(delete(t).where(t.c.id.in_(expired.scalar_subquery())))

    def check(self, *keys: str) -> None:
        """Lanza RateLimited si alguna clave ya alcanzó el máximo en la ventana."""
        if not keys:
            return
        with self._engine.connect() as conn:
            if self._over_limit(conn, keys, self._cutoff()):
                raise RateLimited()

    def hit(self, *keys: str) -> None:
        if not keys:
            return
        now = clock.now()
        with self._engine.begin() as conn:
            self._lock(conn, keys)
            self._record(conn, keys, now)

    def hit_and_check(self, *keys: str) -> None:
        """Comprueba y cuenta el intento de forma atómica; si se rechaza, no se cuenta."""
        if not keys:
            return
        now = clock.now()
        with self._engine.begin() as conn:
            self._lock(conn, keys)
            if self._over_limit(conn, keys, now - self.window):
                raise RateLimited()
            self._record(conn, keys, now)

    def clear(self, *keys: str) -> None:
        if not keys:
            return
        t = rate_limit_hits
        with self._engine.begin() as conn:
            conn.execute(delete(t).where(t.c.limiter == self.name, t.c.key.in_(keys)))

    def reset(self) -> None:
        with self._engine.begin() as conn:
            conn.execute(delete(rate_limit_hits).where(rate_limit_hits.c.limiter == self.name))


FIFTEEN_MINUTES = 15 * 60

# Fallos de inicio de sesión por pareja correo+IP: un atacante en otra IP no bloquea al titular.
login_failures = RateLimiter("login_failures", max_hits=10, window_seconds=FIFTEEN_MINUTES)
# Fallos por IP contra cualquier cuenta (relleno de credenciales desde un mismo origen).
login_ip_failures = RateLimiter("login_ip_failures", max_hits=50, window_seconds=FIFTEEN_MINUTES)
password_reset_requests = RateLimiter(
    "password_reset_requests", max_hits=5, window_seconds=FIFTEEN_MINUTES
)
password_reset_attempts = RateLimiter(
    "password_reset_attempts", max_hits=10, window_seconds=FIFTEEN_MINUTES
)
password_change_failures = RateLimiter(
    "password_change_failures", max_hits=10, window_seconds=FIFTEEN_MINUTES
)
registrations = RateLimiter("registrations", max_hits=20, window_seconds=60 * 60)
# Reenvíos del correo de verificación, por cuenta (3 por hora; auth.spec.md AC-AUTH-20).
email_verification_resends = RateLimiter(
    "email_verification_resends", max_hits=3, window_seconds=60 * 60
)
# Acciones de administración que modifican datos, por administrador (admin.spec.md).
admin_actions = RateLimiter("admin_actions", max_hits=120, window_seconds=60 * 60)

# Enlaces temporales creados, por cuenta (reports.spec.md AC-REP-08). Abrir no lleva límite.
# Ninguno dura más que la ventana, así que tampoco hay más de 10 copias vigentes por cuenta.
report_shares = RateLimiter("report_shares", max_hits=10, window_seconds=24 * 60 * 60)

# Reportes de errores y sugerencias, por cuenta: protege la cuota de correo (AC-FEED-04).
feedback_reports = RateLimiter("feedback_reports", max_hits=10, window_seconds=24 * 60 * 60)
# Tope de toda la app: crear cuentas no agota la cuota de correo de recuperación y recordatorios.
feedback_total = RateLimiter("feedback_total", max_hits=50, window_seconds=24 * 60 * 60)

ALL_LIMITERS = (
    login_failures,
    login_ip_failures,
    password_reset_requests,
    password_reset_attempts,
    password_change_failures,
    registrations,
    email_verification_resends,
    admin_actions,
    report_shares,
    feedback_reports,
    feedback_total,
)
