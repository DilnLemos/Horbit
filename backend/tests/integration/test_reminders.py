"""Recordatorios por correo: AC-TIME-13, AC-TIME-14 y AC-CAL-09.

El reloj se mueve con `freeze_now` y se llama a `run_due()`: sin esperas reales.
"""

import contextlib
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, text

from app.core import mailer
from app.core.db import SessionLocal, engine
from tests.helpers import API, at, create_company, create_entry, create_task

DAY = "2026-03-04"  # miércoles
T0 = datetime(2026, 3, 4, 13, 0, tzinfo=UTC)  # 08:00 en Bogotá
TIMER_SUBJECT = "Tu cronómetro de Horbit sigue encendido"
LAURA = "laura@horbit.co"


def run_due() -> datetime | None:
    from app.modules.reminders import service

    return service.run_due()


def run_twice_at_once() -> None:
    """Dos «instancias» a la vez: se retiene el primer commit hasta que llegue la otra.

    Si la fila no está bloqueada, las dos llegan al commit habiendo leído «sin avisar».
    """
    barrier = threading.Barrier(2)

    def hold(_session: Any) -> None:
        with contextlib.suppress(threading.BrokenBarrierError):
            barrier.wait(timeout=0.5)

    event.listen(SessionLocal, "before_commit", hold)
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            for future in [pool.submit(run_due) for _ in range(2)]:
                future.result(timeout=20)
    finally:
        event.remove(SessionLocal, "before_commit", hold)


def set_user(column: str, value: datetime | None, email: str = LAURA) -> None:
    with engine.begin() as conn:
        conn.execute(
            text(f"UPDATE users SET {column} = :v WHERE email = :e"),  # noqa: S608
            {"v": value, "e": email},
        )


def verify(email: str = LAURA) -> None:
    set_user("email_verified_at", T0, email)


def prefs(client: TestClient, **values: Any) -> None:
    res = client.patch(f"{API}/me", json={"preferences": values})
    assert res.status_code == 200, res.text


def start_timer(client: TestClient, freeze_now: Any) -> dict[str, Any]:
    freeze_now(T0)
    task = create_task(client, create_company(client)["id"])
    res = client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    assert res.status_code == 201, res.text
    return res.json()


def after(minutes: int) -> datetime:
    return T0 + timedelta(minutes=minutes)


@pytest.fixture
def laura(user_client: TestClient, outbox: list[dict[str, str]]) -> TestClient:
    verify()
    outbox.clear()
    return user_client


# ── Cronómetro ──────────────────────────────────────────────────────────────


def test_timer_email_once_at_threshold_plus_10(  # AC-TIME-13 (E2)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    start_timer(laura, freeze_now)

    freeze_now(after(129))
    assert run_due() == after(130)
    assert outbox == []

    freeze_now(after(130))
    assert run_due() is None
    [mail] = outbox
    assert mail["to"] == LAURA and mail["subject"] == TIMER_SUBJECT
    assert "Edición de video · Agencia Nébula" in mail["body"]
    assert "08:00" in mail["body"]
    assert "http://localhost:4321/app/dashboard" in mail["body"]
    assert "http://localhost:4321/app/settings#recordatorios" in mail["body"]

    freeze_now(after(14 * 60))  # sigue encendido hasta la noche
    run_due()
    assert len(outbox) == 1
    assert laura.get(f"{API}/timer").json()["entry"] is not None  # el correo no lo detiene


def test_timer_email_sent_late_if_service_was_down(  # AC-TIME-13 (E5, E10)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    start_timer(laura, freeze_now)
    freeze_now(after(140))
    run_due()
    assert [m["subject"] for m in outbox] == [TIMER_SUBJECT]


def test_timer_email_not_duplicated_by_two_instances(  # AC-TIME-13
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    start_timer(laura, freeze_now)
    freeze_now(after(130))
    run_twice_at_once()
    assert [m["to"] for m in outbox] == [LAURA]


@pytest.mark.parametrize(("column", "value"), [("email_verified_at", None), ("suspended_at", T0)])
def test_timer_email_needs_verified_and_active_account(  # AC-TIME-13
    laura: TestClient,
    outbox: list[dict[str, str]],
    freeze_now: Any,
    column: str,
    value: datetime | None,
) -> None:
    start_timer(laura, freeze_now)
    set_user(column, value)
    freeze_now(after(130))
    run_due()
    assert outbox == []


def test_failed_send_is_not_retried_and_does_not_block_others(  # AC-TIME-13 (S11)
    laura: TestClient,
    other_client: TestClient,
    freeze_now: Any,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    verify("mateo@horbit.co")
    start_timer(laura, freeze_now)
    start_timer(other_client, freeze_now)
    attempts: list[str] = []

    def flaky(to: str, subject: str, body: str) -> None:
        attempts.append(to)
        if len(attempts) == 1:
            raise OSError("SMTP caído")

    monkeypatch.setattr(mailer, "send_email", flaky)
    freeze_now(after(130))
    run_due()
    run_due()
    assert sorted(attempts) == [LAURA, "mateo@horbit.co"]


def test_keep_working_restarts_the_count(  # AC-TIME-14 (E3)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    start_timer(laura, freeze_now)
    freeze_now(after(125))
    assert laura.post(f"{API}/timer/continue").status_code == 200
    for minute in (130, 254):
        freeze_now(after(minute))
        run_due()
    assert outbox == []
    freeze_now(after(255))
    run_due()
    assert [m["subject"] for m in outbox] == [TIMER_SUBJECT]


def test_keep_working_after_email_starts_another_count(  # AC-TIME-14 (E4)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    start_timer(laura, freeze_now)
    freeze_now(after(130))
    run_due()
    freeze_now(after(180))
    assert laura.post(f"{API}/timer/continue").status_code == 200
    freeze_now(after(309))
    run_due()
    assert len(outbox) == 1
    freeze_now(after(310))
    run_due()
    assert len(outbox) == 2


def test_keep_working_during_a_send_keeps_the_next_reminder(  # AC-TIME-14
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    """«Sigo trabajando» llega mientras el hilo marca el correo: la marca no debe sobrevivir."""
    start_timer(laura, freeze_now)
    freeze_now(after(130))
    marking = threading.Event()

    def hold(_session: Any) -> None:
        if threading.current_thread().name.startswith("reminder-run"):
            marking.set()
            time.sleep(0.5)  # con la fila bloqueada, antes de confirmar la marca

    event.listen(SessionLocal, "before_commit", hold)
    try:
        with ThreadPoolExecutor(max_workers=1, thread_name_prefix="reminder-run") as pool:
            running = pool.submit(run_due)
            assert marking.wait(10)
            assert laura.post(f"{API}/timer/continue").status_code == 200
            running.result(timeout=20)
    finally:
        event.remove(SessionLocal, "before_commit", hold)
    assert len(outbox) == 1
    freeze_now(after(260))
    run_due()
    assert len(outbox) == 2


@pytest.mark.parametrize("action", ["stop", "discard", "disable"])
def test_no_timer_email_after_stop_discard_or_disable(  # AC-TIME-14
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any, action: str
) -> None:
    start_timer(laura, freeze_now)
    freeze_now(after(125))
    if action == "disable":
        prefs(laura, timer_reminder_enabled=False)
    else:
        assert laura.post(f"{API}/timer/{action}").status_code in (200, 204)
    freeze_now(after(130))
    assert run_due() is None
    assert outbox == []


def test_new_threshold_applies_to_the_running_timer(  # AC-TIME-13 (S12)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    start_timer(laura, freeze_now)
    prefs(laura, timer_reminder_minutes=180)
    freeze_now(after(130))
    assert run_due() == after(190)
    assert outbox == []
    freeze_now(after(190))
    run_due()
    assert len(outbox) == 1


# ── Bloques sin registrar ───────────────────────────────────────────────────


def moment(day: str, hm: str) -> datetime:
    return datetime.fromisoformat(at(day, hm)).astimezone(UTC)


def block(
    client: TestClient, title: str, start: str, end: str, day: str = DAY, **extra: Any
) -> str:
    res = client.post(
        f"{API}/planned-events",
        json={"title": title, "starts_at": at(day, start), "ends_at": at(day, end), **extra},
    )
    assert res.status_code == 201, res.text
    return str(res.json()["id"])


def enable_blocks(client: TestClient, freeze_now: Any, hm: str = "07:00") -> None:
    freeze_now(moment(DAY, hm))
    prefs(client, blocks_reminder_enabled=True, timer_reminder_enabled=False)


def test_daily_email_once_with_the_finished_block(  # AC-CAL-09 (E12)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)
    event_id = block(laura, "Revisión de contratos", "09:00", "10:00")

    freeze_now(moment(DAY, "17:59"))
    assert run_due() == moment(DAY, "18:00")
    assert outbox == []

    freeze_now(moment(DAY, "18:00"))
    assert run_due() == moment("2026-03-05", "18:00")
    [mail] = outbox
    assert mail["to"] == LAURA
    assert mail["subject"] == "Tienes 1 bloque planificado sin registrar"
    assert "09:00 a 10:00 · Revisión de contratos" in mail["body"]
    assert "Revisión de contratos ·" not in mail["body"]  # sin empresa no hay último « · »
    assert "http://localhost:4321/app/calendar" in mail["body"]
    assert "http://localhost:4321/app/settings#recordatorios" in mail["body"]

    run_due()
    # Un bloque ya avisado no vuelve a salir, ni aunque se mueva al día siguiente.
    moved = laura.patch(
        f"{API}/planned-events/{event_id}",
        json={
            "starts_at": at("2026-03-05", "09:00"),
            "ends_at": at("2026-03-05", "10:00"),
        },
    )
    assert moved.status_code == 200, moved.text
    freeze_now(moment("2026-03-05", "18:00"))
    run_due()
    assert len(outbox) == 1


def test_daily_email_lists_blocks_with_their_company(  # AC-CAL-09
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)
    company = create_company(laura, "Andes Legal")
    block(laura, "Revisión de contratos", "09:00", "10:00", company_id=company["id"])
    block(laura, "Maquetar el pago", "14:00", "16:00", company_id=company["id"])
    freeze_now(moment(DAY, "18:00"))
    run_due()
    [mail] = outbox
    assert mail["subject"] == "Tienes 2 bloques planificados sin registrar"
    assert "09:00 a 10:00 · Revisión de contratos · Andes Legal" in mail["body"]
    assert "14:00 a 16:00 · Maquetar el pago · Andes Legal" in mail["body"]


@pytest.mark.parametrize(
    "reason",
    [
        "converted",
        "overlap",
        "running_timer",
        "cancelled_task",
        "archived_company",
        "archived_task_company",
        "not_finished",
    ],
)
def test_daily_email_exclusions(  # AC-CAL-09 (E13, E14)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any, reason: str
) -> None:
    enable_blocks(laura, freeze_now)
    company = create_company(laura, "Estudio Norte")
    task = create_task(laura, company["id"])
    other = create_task(laura, create_company(laura, "Otra")["id"])
    # Control: debe salir. Un registro que empieza justo al terminar no es solape.
    block(laura, "Bloque control", "07:00", "08:00")
    freeze_now(moment(DAY, "17:00"))
    create_entry(laura, other["id"], at(DAY, "08:00"), at(DAY, "08:30"))

    extra: dict[str, Any] = {}
    if reason in ("converted", "cancelled_task", "archived_task_company"):
        extra = {"task_id": task["id"]}
    elif reason == "archived_company":
        extra = {"company_id": company["id"]}
    times = ("17:30", "18:30") if reason == "not_finished" else ("09:00", "10:00")
    event_id = block(laura, "Bloque excluido", *times, **extra)

    if reason == "converted":
        res = laura.post(f"{API}/planned-events/{event_id}/convert", json={"mode": "log"})
        assert res.status_code == 201, res.text
        # El registro se mueve: ya no solapa, el bloque solo se excluye por estar convertido.
        moved = laura.patch(
            f"{API}/time-entries/{res.json()['entry']['id']}",
            json={"started_at": at(DAY, "11:00"), "ended_at": at(DAY, "12:00")},
        )
        assert moved.status_code == 200, moved.text
    elif reason == "overlap":
        create_entry(laura, other["id"], at(DAY, "09:30"), at(DAY, "11:00"))
    elif reason == "running_timer":
        freeze_now(moment(DAY, "09:30"))
        res = laura.post(f"{API}/timer/start", json={"task_id": other["id"]})
        assert res.status_code == 201, res.text
    elif reason == "cancelled_task":
        res = laura.patch(f"{API}/tasks/{task['id']}", json={"status": "cancelled"})
        assert res.status_code == 200, res.text
    elif reason in ("archived_company", "archived_task_company"):
        assert laura.post(f"{API}/companies/{company['id']}/archive").status_code == 200

    freeze_now(moment(DAY, "18:00"))
    run_due()
    [mail] = outbox
    assert "Bloque control" in mail["body"] and "Bloque excluido" not in mail["body"]
    assert mail["subject"] == "Tienes 1 bloque planificado sin registrar"

    if reason == "not_finished":  # E14: aparece mañana si sigue sin registrar
        freeze_now(moment("2026-03-05", "18:00"))
        run_due()
        assert len(outbox) == 2 and "Bloque excluido" in outbox[1]["body"]


def test_no_daily_email_when_disabled_or_without_blocks(  # AC-CAL-09
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    freeze_now(moment(DAY, "07:00"))
    block(laura, "Revisión", "09:00", "10:00")
    freeze_now(moment(DAY, "18:00"))
    assert run_due() is None  # desactivado por defecto
    assert outbox == []
    # Se activa a las 20:00: el bloque (fin 10:00) queda antes del corte y no hay qué incluir.
    freeze_now(moment(DAY, "20:00"))
    prefs(laura, blocks_reminder_enabled=True, blocks_reminder_time="20:00")
    freeze_now(moment("2026-03-05", "20:00"))
    assert run_due() == moment("2026-03-06", "20:00")  # el corte sí se procesó
    assert outbox == []


def test_first_daily_email_covers_the_previous_24_hours(  # AC-CAL-09
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)  # corte anterior: ayer a las 18:00
    block(laura, "Antes del corte", "17:00", "18:00", day="2026-03-03")
    block(laura, "Anoche", "19:00", "20:00", day="2026-03-03")
    block(laura, "Justo al corte", "17:00", "18:00")
    freeze_now(moment(DAY, "18:00"))
    run_due()
    [mail] = outbox
    assert "Anoche" in mail["body"] and "Justo al corte" in mail["body"]
    assert "Antes del corte" not in mail["body"]


def test_enabling_after_the_hour_starts_tomorrow(  # AC-CAL-09 (S12)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    freeze_now(moment(DAY, "07:00"))
    block(laura, "De la mañana", "09:00", "10:00")
    enable_blocks(laura, freeze_now, "19:00")
    block(laura, "De la noche", "19:00", "19:30")
    freeze_now(moment(DAY, "23:00"))
    run_due()
    assert outbox == []
    freeze_now(moment("2026-03-05", "18:00"))
    run_due()
    [mail] = outbox
    assert "De la noche" in mail["body"] and "De la mañana" not in mail["body"]


def test_moving_the_hour_to_a_past_one_starts_tomorrow(  # AC-CAL-09 (S12)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)  # a las 18:00
    block(laura, "Temprano", "07:30", "08:30")  # saldría hoy si se procesara el corte de las 09:00
    block(laura, "Media mañana", "09:15", "09:45")
    freeze_now(moment(DAY, "10:00"))
    prefs(laura, blocks_reminder_time="09:00")
    assert run_due() == moment("2026-03-05", "09:00")
    assert outbox == []
    freeze_now(moment("2026-03-05", "09:00"))
    run_due()
    [mail] = outbox
    assert "Media mañana" in mail["body"]


def test_moving_the_hour_to_a_later_one_keeps_what_was_pending(  # AC-CAL-09 (S12)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)  # corte anterior: ayer a las 18:00
    block(laura, "Anoche", "18:30", "19:00", day="2026-03-03")
    freeze_now(moment(DAY, "10:00"))
    prefs(laura, blocks_reminder_time="20:00")
    freeze_now(moment(DAY, "20:00"))
    run_due()
    [mail] = outbox
    assert "Anoche" in mail["body"]


def test_changing_the_hour_the_same_day_does_not_duplicate(  # AC-CAL-09 (E15)
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)
    block(laura, "Primero", "09:00", "10:00")
    freeze_now(moment(DAY, "18:00"))
    run_due()
    block(laura, "Segundo", "18:15", "18:30")
    freeze_now(moment(DAY, "19:00"))
    prefs(laura, blocks_reminder_time="20:00")
    freeze_now(moment(DAY, "20:00"))
    assert run_due() == moment("2026-03-05", "20:00")
    assert len(outbox) == 1
    freeze_now(moment("2026-03-05", "20:00"))
    run_due()
    assert len(outbox) == 2 and "Segundo" in outbox[1]["body"]


def test_changing_the_timezone_does_not_send_twice_the_same_day(  # AC-CAL-09, ADR-007
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)
    block(laura, "Primero", "09:00", "10:00")
    freeze_now(moment(DAY, "18:00"))
    run_due()
    block(laura, "Segundo", "18:15", "18:30")
    res = laura.patch(f"{API}/me", json={"timezone": "America/Los_Angeles"})
    assert res.status_code == 200
    freeze_now(datetime(2026, 3, 5, 2, 0, tzinfo=UTC))  # 18:00 del mismo día en Los Ángeles
    run_due()
    assert len(outbox) == 1
    freeze_now(datetime(2026, 3, 6, 2, 0, tzinfo=UTC))
    run_due()
    assert len(outbox) == 2 and "Segundo" in outbox[1]["body"]


@pytest.mark.parametrize(("column", "value"), [("email_verified_at", None), ("suspended_at", T0)])
def test_daily_email_needs_verified_and_active_account(  # AC-CAL-09
    laura: TestClient,
    outbox: list[dict[str, str]],
    freeze_now: Any,
    column: str,
    value: datetime | None,
) -> None:
    enable_blocks(laura, freeze_now)
    block(laura, "Atrasado", "09:00", "10:00")
    set_user(column, value)
    freeze_now(moment(DAY, "18:00"))
    run_due()
    assert outbox == []
    set_user(column, T0 if column == "email_verified_at" else None)
    freeze_now(moment("2026-03-05", "18:00"))
    run_due()
    assert outbox == []  # al verificarse o reactivarse no recibe lo atrasado


def test_daily_email_not_duplicated_by_two_instances(  # AC-CAL-09
    laura: TestClient, outbox: list[dict[str, str]], freeze_now: Any
) -> None:
    enable_blocks(laura, freeze_now)
    block(laura, "Revisión", "09:00", "10:00")
    freeze_now(moment(DAY, "18:00"))
    run_twice_at_once()
    assert len(outbox) == 1
