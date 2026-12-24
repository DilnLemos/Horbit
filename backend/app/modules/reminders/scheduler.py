"""Hilo que duerme hasta el próximo recordatorio o enlace por vencer (F1-21).

Sin pendientes no consulta la base de datos (R9).

La base y el SMTP son síncronos: un hilo no bloquea el event loop.
"""

import logging
import threading
from datetime import timedelta
from typing import Any

from sqlalchemy import event
from sqlalchemy.orm import Session

from app.core import clock
from app.core.db import SessionLocal
from app.modules.reminders import service
from app.modules.reports import shares
from app.modules.reports.models import ReportShare
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import User

# Una sola repetición tras arrancar: recoge lo que atendió la instancia vieja en un despliegue.
RECHECK_AFTER_START = timedelta(minutes=10)
RETRY_MIN_SECONDS = 60
RETRY_MAX_SECONDS = 3600
STOP_TIMEOUT_SECONDS = 12
_CHANGED = "reminders_changed"

logger = logging.getLogger("horbit.reminders")


class ReminderScheduler:
    def __init__(self) -> None:
        self._wake = threading.Event()
        self._stopping = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        self._stopping.clear()
        for name, listener in self._listeners():
            event.listen(SessionLocal, name, listener)
        # daemon: un SMTP colgado no impide que el proceso termine.
        self._thread = threading.Thread(target=self._run, name="reminders", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        if self._thread is None:
            return
        for name, listener in self._listeners():
            event.remove(SessionLocal, name, listener)
        self._stopping.set()
        self.wake()
        self._thread.join(STOP_TIMEOUT_SECONDS)
        self._thread = None

    def wake(self) -> None:
        self._wake.set()

    def _listeners(self) -> tuple[tuple[str, Any], ...]:
        return (
            ("after_flush", self._after_flush),
            ("after_commit", self._after_commit),
            ("after_rollback", self._after_rollback),
        )

    def _after_flush(self, session: Session, _context: Any) -> None:
        changed = (*session.new, *session.dirty, *session.deleted)
        if any(isinstance(item, TimeEntry | User | ReportShare) for item in changed):
            session.info[_CHANGED] = True

    def _after_commit(self, session: Session) -> None:
        if session.info.pop(_CHANGED, False):
            self.wake()

    def _after_rollback(self, session: Session) -> None:
        session.info.pop(_CHANGED, None)

    def _run(self) -> None:
        recheck_at = clock.now() + RECHECK_AFTER_START
        retry = RETRY_MIN_SECONDS
        while True:
            self._wake.clear()
            if self._stopping.is_set():
                return
            timeout: float | None
            try:
                started = clock.now()
                dues = (service.run_due(), shares.purge_expired())
            except Exception:
                logger.exception(
                    "Fallaron los recordatorios o el borrado de enlaces; se reintenta en %s s",
                    retry,
                )
                timeout, retry = retry, min(retry * 2, RETRY_MAX_SECONDS)
            else:
                retry = RETRY_MIN_SECONDS
                pending = [due for due in dues if due]
                if started < recheck_at:
                    pending.append(recheck_at)
                timeout = None
                if pending:
                    timeout = max((min(pending) - clock.now()).total_seconds(), 1.0)
            self._wake.wait(timeout)
