"""Limitador de intentos en memoria con ventana deslizante.

Suficiente para un único proceso. Con varios procesos o réplicas, sustituir el almacén por uno
compartido (p. ej. Redis) manteniendo esta misma interfaz (ver security-architecture.md).
"""

import threading
import time
from collections import defaultdict, deque

from app.core.errors import RateLimited


class RateLimiter:
    def __init__(self, max_hits: int, window_seconds: int) -> None:
        self.max_hits = max_hits
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        hits = self._hits[key]
        while hits and now - hits[0] > self.window:
            hits.popleft()
        return hits

    def check(self, *keys: str) -> None:
        """Lanza RateLimited si alguna clave ya alcanzó el máximo en la ventana."""
        now = time.monotonic()
        with self._lock:
            for key in keys:
                if len(self._prune(key, now)) >= self.max_hits:
                    raise RateLimited()

    def hit(self, *keys: str) -> None:
        now = time.monotonic()
        with self._lock:
            for key in keys:
                self._prune(key, now).append(now)

    def hit_and_check(self, *keys: str) -> None:
        self.check(*keys)
        self.hit(*keys)

    def clear(self, *keys: str) -> None:
        with self._lock:
            for key in keys:
                self._hits.pop(key, None)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


FIFTEEN_MINUTES = 15 * 60

# Fallos de inicio de sesión por pareja correo+IP: un atacante en otra IP no bloquea al titular.
login_failures = RateLimiter(max_hits=10, window_seconds=FIFTEEN_MINUTES)
# Fallos por IP contra cualquier cuenta (relleno de credenciales desde un mismo origen).
login_ip_failures = RateLimiter(max_hits=50, window_seconds=FIFTEEN_MINUTES)
password_reset_requests = RateLimiter(max_hits=5, window_seconds=FIFTEEN_MINUTES)
password_reset_attempts = RateLimiter(max_hits=10, window_seconds=FIFTEEN_MINUTES)
password_change_failures = RateLimiter(max_hits=10, window_seconds=FIFTEEN_MINUTES)
registrations = RateLimiter(max_hits=20, window_seconds=60 * 60)

ALL_LIMITERS = (
    login_failures,
    login_ip_failures,
    password_reset_requests,
    password_reset_attempts,
    password_change_failures,
    registrations,
)
