"""Hilo de recordatorios: AC-TIME-13, AC-TIME-14 y R9 (sin sondeo de la base de datos).

`_wake` se sustituye por un doble que anota cada espera y adelanta el reloj: sin esperas reales.
"""

import threading
from collections.abc import Callable, Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, text

from app.core.db import engine
from app.main import app
from tests.helpers import API, create_company, create_task

T0 = datetime(2026, 3, 4, 13, 0, tzinfo=UTC)


class FakeWake:
    """Imita el `threading.Event` del hilo. Con `advance`, una espera con plazo no espera."""

    def __init__(self, advance: Callable[[float], None] | None = None) -> None:
        self.event = threading.Event()
        self.idle = threading.Event()
        self.waits: list[float | None] = []
        self.sets = 0
        self.advance = advance

    def set(self) -> None:
        self.sets += 1
        self.event.set()

    def clear(self) -> None:
        self.event.clear()

    def is_set(self) -> bool:
        return self.event.is_set()

    def wait(self, timeout: float | None = None) -> bool:
        self.waits.append(timeout)
        if timeout is not None and self.advance and not self.event.is_set():
            self.advance(timeout)
            return False
        if timeout is None:
            self.idle.set()
        return self.event.wait(5)


@pytest.fixture
def clock_at(freeze_now: Any) -> Iterator[dict[str, datetime]]:
    state = {"now": T0}
    freeze_now(T0)
    from app.core import clock

    clock.now = lambda: state["now"]  # freeze_now restaura el original al terminar
    yield state


@pytest.fixture
def queries() -> Iterator[list[str]]:
    seen: list[str] = []

    def record(_conn: Any, _cursor: Any, statement: str, *_: Any) -> None:
        if threading.current_thread() is not threading.main_thread():
            seen.append(statement)

    event.listen(engine, "before_cursor_execute", record)
    yield seen
    event.remove(engine, "before_cursor_execute", record)


@pytest.fixture
def make_scheduler() -> Iterator[Callable[[FakeWake], Any]]:
    created: list[Any] = []

    def make(wake: FakeWake) -> Any:
        from app.modules.reminders.scheduler import ReminderScheduler

        scheduler = ReminderScheduler()
        scheduler._wake = wake  # type: ignore[assignment]
        created.append(scheduler)
        scheduler.start()
        return scheduler

    yield make
    for scheduler in created:
        scheduler.stop()


def advancing(state: dict[str, datetime]) -> Callable[[float], None]:
    def advance(seconds: float) -> None:
        state["now"] += timedelta(seconds=seconds)

    return advance


def test_without_pending_reminders_it_stops_querying(  # AC-TIME-13, R9
    clock_at: dict[str, datetime],
    queries: list[str],
    make_scheduler: Callable[[FakeWake], Any],
) -> None:
    per_wait: list[int] = []
    wake = FakeWake()

    def advance(seconds: float) -> None:
        per_wait.append(len(queries))
        advancing(clock_at)(seconds)

    wake.advance = advance
    make_scheduler(wake)
    assert wake.idle.wait(5)
    assert wake.waits == [pytest.approx(600, abs=1), None]
    # Consulta al arrancar y a los 10 min; después, ninguna.
    assert 0 < per_wait[0] < len(queries)
    total = len(queries)
    assert not threading.Event().wait(0.05)
    assert len(queries) == total


def test_change_from_another_instance_is_picked_up_at_10_minutes(  # AC-TIME-13
    user_client: TestClient,
    outbox: list[dict[str, str]],
    clock_at: dict[str, datetime],
    make_scheduler: Callable[[FakeWake], Any],
) -> None:
    task = create_task(user_client, create_company(user_client)["id"])
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET email_verified_at = now()"))
    outbox.clear()
    wake = FakeWake()

    def advance(seconds: float) -> None:
        if len(wake.waits) == 1:  # cambio sin eventos de esta instancia
            with engine.begin() as conn:
                conn.execute(
                    text(
                        "INSERT INTO time_entries "
                        "(id, user_id, task_id, started_at, hourly_rate, billable, source) "
                        "SELECT gen_random_uuid(), user_id, id, :start, 0, true, 'timer' "
                        "FROM tasks WHERE id = :task"
                    ),
                    {"start": T0 - timedelta(minutes=125), "task": task["id"]},
                )
        advancing(clock_at)(seconds)

    wake.advance = advance
    make_scheduler(wake)
    assert wake.idle.wait(5)
    assert [m["to"] for m in outbox] == ["laura@horbit.co"]


def test_errors_retry_from_1_minute_doubling_up_to_1_hour(  # AC-TIME-13
    monkeypatch: pytest.MonkeyPatch,
    make_scheduler: Callable[[FakeWake], Any],
) -> None:
    from app.modules.reminders import scheduler as scheduler_module
    from app.modules.reminders import service

    calls = 0
    done = threading.Event()

    def broken() -> None:
        nonlocal calls
        calls += 1
        if calls > 8:
            done.set()
            return None
        raise RuntimeError("base de datos caída")

    monkeypatch.setattr(service, "run_due", broken)
    if hasattr(scheduler_module, "run_due"):
        monkeypatch.setattr(scheduler_module, "run_due", broken)
    wake = FakeWake(advance=lambda _seconds: None)
    make_scheduler(wake)
    assert done.wait(5)
    assert wake.waits[:8] == [60, 120, 240, 480, 960, 1920, 3600, 3600]


def test_changes_that_affect_reminders_wake_the_thread(  # AC-TIME-13, AC-TIME-14
    user_client: TestClient,
    admin_client: TestClient,
    outbox: list[dict[str, str]],
    freeze_now: Any,
    make_scheduler: Callable[[FakeWake], Any],
) -> None:
    freeze_now(T0)
    company = create_company(user_client)
    task = create_task(user_client, company["id"])
    res = user_client.post(f"{API}/auth/email/resend")
    assert res.status_code == 202, res.text
    token = outbox[-1]["body"].split("/verify-email?token=")[1].split()[0]
    laura = user_client.get(f"{API}/auth/me").json()["id"]
    res = admin_client.post(f"{API}/admin/users/{laura}/suspend", json={"reason": "prueba"})
    assert res.status_code == 200, res.text

    wake = FakeWake()  # sin `advance`: el hilo solo espera
    scheduler = make_scheduler(wake)

    def wakes(action: str, call: Callable[[], Any]) -> Any:
        before = wake.sets
        result = call()
        assert result.status_code < 300, f"{action}: {result.text}"
        assert wake.sets > before, action
        return result

    wakes(
        "reactivar",
        lambda: admin_client.post(f"{API}/admin/users/{laura}/reactivate"),
    )
    anonymous = TestClient(app)
    wakes(
        "verificar",
        lambda: anonymous.post(f"{API}/auth/email/verify", json={"token": token}),
    )
    # La suspensión cerró la sesión.
    login = user_client.post(
        f"{API}/auth/login", json={"email": "laura@horbit.co", "password": "Orbita-segura-2026"}
    )
    assert login.status_code == 200, login.text

    entry = wakes(
        "iniciar",
        lambda: user_client.post(f"{API}/timer/start", json={"task_id": task["id"]}),
    ).json()
    wakes(
        "editar el inicio",
        lambda: user_client.patch(
            f"{API}/time-entries/{entry['id']}", json={"started_at": "2026-03-04T12:30:00Z"}
        ),
    )
    wakes("sigo trabajando", lambda: user_client.post(f"{API}/timer/continue"))
    wakes(
        "preferencias",
        lambda: user_client.patch(
            f"{API}/me", json={"preferences": {"timer_reminder_minutes": 180}}
        ),
    )
    wakes(
        "zona",
        lambda: user_client.patch(f"{API}/me", json={"timezone": "America/Mexico_City"}),
    )
    assert user_client.post(f"{API}/timer/discard").status_code == 204
    block = user_client.post(
        f"{API}/planned-events",
        json={
            "title": "Bloque",
            "starts_at": "2026-03-04T11:00:00Z",
            "ends_at": "2026-03-04T12:00:00Z",
            "task_id": task["id"],
        },
    ).json()
    wakes(
        "convertir en cronómetro",
        lambda: user_client.post(
            f"{API}/planned-events/{block['id']}/convert", json={"mode": "start_timer"}
        ),
    )

    scheduler.stop()
    before = wake.sets
    assert user_client.patch(f"{API}/me", json={"full_name": "Laura"}).status_code == 200
    assert wake.sets == before  # al parar se quitan los eventos


def test_expired_share_is_deleted_without_any_request(  # Retención del enlace (reports.spec.md)
    user_client: TestClient,
    clock_at: dict[str, datetime],
    make_scheduler: Callable[[FakeWake], Any],
) -> None:
    company = create_company(user_client)
    wake = FakeWake()
    make_scheduler(wake)
    before = wake.sets
    share = {"company_id": company["id"], "from": "2026-03-01", "to": "2026-03-31"}
    res = user_client.post(f"{API}/reports/shares", json={**share, "expires_in_minutes": 30})
    assert res.status_code == 201, res.text
    assert wake.sets > before  # crear despierta el hilo para que anote el vencimiento

    stored: list[tuple[datetime, int]] = []

    def advance(seconds: float) -> None:
        with engine.connect() as conn:
            count = conn.execute(text("SELECT count(*) FROM report_shares")).scalar_one()
        stored.append((clock_at["now"], count))
        advancing(clock_at)(seconds)

    wake.advance = advance
    wake.set()
    assert wake.idle.wait(5)
    assert stored[-1] == (T0 + timedelta(minutes=10), 1)  # sigue hasta vencer
    with engine.connect() as conn:
        assert conn.execute(text("SELECT count(*) FROM report_shares")).scalar_one() == 0
    assert clock_at["now"] == T0 + timedelta(minutes=30)


def test_app_lifespan_starts_and_stops_the_thread(  # AC-TIME-13
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.modules.reminders.scheduler import ReminderScheduler

    calls: list[str] = []
    for name in ("start", "stop"):
        original = getattr(ReminderScheduler, name)

        def spy(self: Any, name: str = name, original: Any = original) -> None:
            calls.append(name)
            original(self)

        monkeypatch.setattr(ReminderScheduler, name, spy)
    with TestClient(app):
        assert calls == ["start"]
    assert calls == ["start", "stop"]
