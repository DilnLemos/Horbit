"""tasks.spec.md — AC-TASK-01…09 y 11…13."""

import contextlib
import threading
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, text

from app.core.db import engine
from app.main import app
from tests.helpers import (
    API,
    PASSWORD,
    at,
    create_company,
    create_entry,
    create_task,
    error_code,
)


def test_create_task_defaults(user_client: TestClient) -> None:  # AC-TASK-01
    company = create_company(user_client, default_hourly_rate="45000")
    task = create_task(user_client, company["id"], "Identidad visual", description="Logo y manual")
    assert task["status"] == "pending" and task["hourly_rate"] is None
    assert task["effective_hourly_rate"] == "45000.00"
    assert task["tracked_seconds"] == 0 and task["amount"] == "0" and task["entries_count"] == 0
    assert task["company"]["id"] == company["id"]


def test_create_with_initial_entry_is_atomic(user_client: TestClient) -> None:  # AC-TASK-03
    company = create_company(user_client)
    ok = user_client.post(
        f"{API}/tasks",
        json={
            "company_id": company["id"],
            "title": "Landing page",
            "initial_entry": {
                "started_at": at("2026-03-05", "14:00"),
                "ended_at": at("2026-03-05", "15:30"),
            },
        },
    )
    assert ok.status_code == 201
    assert ok.json()["tracked_seconds"] == 5400 and ok.json()["amount"] == "75000"

    bad = user_client.post(
        f"{API}/tasks",
        json={
            "company_id": company["id"],
            "title": "No debe existir",
            "initial_entry": {
                "started_at": at("2026-03-05", "15:00"),
                "ended_at": at("2026-03-05", "16:00"),
            },
        },
    )
    assert bad.status_code == 409 and error_code(bad) == "time_overlap"
    titles = [t["title"] for t in user_client.get(f"{API}/tasks").json()["items"]]
    assert titles == ["Landing page"]


def test_status_lifecycle_timestamps(user_client: TestClient) -> None:  # AC-TASK-04
    task = create_task(user_client, create_company(user_client)["id"])
    delivered = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "delivered"}).json()
    assert delivered["status"] == "delivered"
    assert delivered["delivered_at"] is not None and delivered["completed_at"] is not None
    reopened = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "in_progress"}).json()
    assert reopened["delivered_at"] is None and reopened["completed_at"] is None
    bad = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "archivada"})
    assert bad.status_code == 422


def test_totals_count_only_finished_billable_entries(
    user_client: TestClient,
) -> None:  # AC-TASK-05, AC-TIME-10
    task = create_task(user_client, create_company(user_client)["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    create_entry(user_client, task["id"], at("2026-03-05", "11:00"), at("2026-03-05", "11:20"))
    create_entry(
        user_client,
        task["id"],
        at("2026-03-05", "12:00"),
        at("2026-03-05", "13:00"),
        billable=False,
    )
    body = user_client.get(f"{API}/tasks/{task['id']}").json()
    assert body["tracked_seconds"] == 4800  # 1 h + 20 min (sin la no facturable)
    assert body["amount"] == str(50000 + 16667)
    assert body["entries_count"] == 3
    assert body["first_started_at"].startswith("2026-03-05T14:00")
    assert body["last_ended_at"].startswith("2026-03-05T18:00")


def test_task_rate_override_and_explicit_rerate(user_client: TestClient) -> None:  # AC-TASK-06
    task = create_task(user_client, create_company(user_client, default_hourly_rate="50000")["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    changed = user_client.patch(f"{API}/tasks/{task['id']}", json={"hourly_rate": "70000"}).json()
    assert changed["effective_hourly_rate"] == "70000.00"
    assert changed["amount"] == "50000"  # sin re-tarificar
    rerated = user_client.patch(
        f"{API}/tasks/{task['id']}", json={"hourly_rate": "70000", "apply_rate_to_entries": True}
    ).json()
    assert rerated["amount"] == "70000"
    inherited = user_client.patch(f"{API}/tasks/{task['id']}", json={"hourly_rate": None}).json()
    assert inherited["hourly_rate"] is None and inherited["effective_hourly_rate"] == "50000.00"
    assert inherited["amount"] == "70000"


def test_filters(user_client: TestClient) -> None:  # AC-TASK-07
    a = create_company(user_client, "A")
    b = create_company(user_client, "B")
    create_task(user_client, a["id"], "Edición de video promocional")
    create_task(user_client, a["id"], "Reunión con cliente", status="completed")
    create_task(user_client, b["id"], "Corrección de piezas 100%", status="in_progress")

    def titles(query: str) -> set[str]:
        return {t["title"] for t in user_client.get(f"{API}/tasks?{query}").json()["items"]}

    assert titles(f"company_id={a['id']}") == {
        "Edición de video promocional",
        "Reunión con cliente",
    }
    assert titles("status=completed&status=in_progress") == {
        "Reunión con cliente",
        "Corrección de piezas 100%",
    }
    assert titles("q=VIDEO") == {"Edición de video promocional"}
    assert titles("q=100%25") == {"Corrección de piezas 100%"}  # % se escapa
    assert titles("q=%25") == {"Corrección de piezas 100%"}
    page = user_client.get(f"{API}/tasks?limit=2").json()
    assert page["total"] == 3 and len(page["items"]) == 2


def test_delete_task_cascades_entries(user_client: TestClient) -> None:  # AC-TASK-08
    task = create_task(user_client, create_company(user_client)["id"])
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    assert user_client.delete(f"{API}/tasks/{task['id']}").status_code == 204
    assert user_client.get(f"{API}/time-entries").json()["items"] == []


def test_cancelled_task_rejects_time(user_client: TestClient) -> None:  # AC-TASK-09
    task = create_task(user_client, create_company(user_client)["id"], status="cancelled")
    res = user_client.post(
        f"{API}/time-entries",
        json={
            "task_id": task["id"],
            "started_at": at("2026-03-05", "09:00"),
            "ended_at": at("2026-03-05", "10:00"),
        },
    )
    assert res.status_code == 422 and error_code(res) == "task_cancelled"


def test_cannot_cancel_task_with_running_timer(user_client: TestClient) -> None:
    task = create_task(user_client, create_company(user_client)["id"])
    user_client.post(f"{API}/timer/start", json={"task_id": task["id"]})
    res = user_client.patch(f"{API}/tasks/{task['id']}", json={"status": "cancelled"})
    assert res.status_code == 409


def test_move_task_to_other_company(user_client: TestClient) -> None:
    a = create_company(user_client, "A")
    b = create_company(user_client, "B")
    task = create_task(user_client, a["id"])
    moved = user_client.patch(f"{API}/tasks/{task['id']}", json={"company_id": b["id"]}).json()
    assert moved["company"]["id"] == b["id"]


# ── Prioridad y orden (F1-14) ────────────────────────────────────────────────


def seed_ordered(client: TestClient, *specs: tuple[str, str]) -> dict[str, str]:
    """Crea, en orden, actividades (título, prioridad) de una misma empresa; devuelve sus ids."""
    company = create_company(client)["id"]
    return {
        title: create_task(client, company, title, priority=priority)["id"]
        for title, priority in specs
    }


def add(client: TestClient, title: str, priority: str) -> str:
    company = client.get(f"{API}/companies").json()["items"][0]["id"]
    return str(create_task(client, company, title, priority=priority)["id"])


def order(client: TestClient, query: str = "") -> list[str]:
    res = client.get(f"{API}/tasks?{query}")
    assert res.status_code == 200, res.text
    return [t["title"] for t in res.json()["items"]]


def patch(client: TestClient, task_id: str, **body: object) -> None:
    res = client.patch(f"{API}/tasks/{task_id}", json=body)
    assert res.status_code == 200, res.text


def move(client: TestClient, task_id: str, target_id: str, side: str = "before") -> Any:
    return client.post(f"{API}/tasks/{task_id}/move", json={"target_id": target_id, "side": side})


def moved_ok(client: TestClient, task_id: str, target_id: str, side: str = "before") -> None:
    res = move(client, task_id, target_id, side)
    assert res.status_code == 204, res.text


@pytest.mark.parametrize("priority", ["high", "medium", "low"])
def test_priority_is_returned_on_create_list_and_detail(  # AC-TASK-11
    user_client: TestClient, priority: str
) -> None:
    task = create_task(user_client, create_company(user_client)["id"], priority=priority)
    assert task["priority"] == priority
    assert user_client.get(f"{API}/tasks").json()["items"][0]["priority"] == priority
    assert user_client.get(f"{API}/tasks/{task['id']}").json()["priority"] == priority


def test_priority_defaults_to_medium_and_can_be_edited(user_client: TestClient) -> None:
    # AC-TASK-11
    task = create_task(user_client, create_company(user_client)["id"])
    assert task.get("priority") == "medium"
    res = user_client.patch(f"{API}/tasks/{task['id']}", json={"priority": "low"})
    assert res.status_code == 200, res.text
    assert res.json()["priority"] == "low"
    assert user_client.get(f"{API}/tasks/{task['id']}").json()["priority"] == "low"


def test_invalid_priority_is_rejected_and_nothing_is_saved(user_client: TestClient) -> None:
    # AC-TASK-11, E10
    company = create_company(user_client)["id"]
    task = create_task(user_client, company, "Original", priority="high")
    created = user_client.post(
        f"{API}/tasks", json={"company_id": company, "title": "Mala", "priority": "urgente"}
    )
    assert created.status_code == 422 and error_code(created) == "validation_error"
    edited = user_client.patch(
        f"{API}/tasks/{task['id']}", json={"title": "Cambiada", "priority": "urgente"}
    )
    assert edited.status_code == 422 and error_code(edited) == "validation_error"
    [only] = user_client.get(f"{API}/tasks").json()["items"]
    assert (only["title"], only["priority"]) == ("Original", "high")


def test_list_is_ordered_by_priority_and_new_ones_close_their_group(  # AC-TASK-12, E1
    user_client: TestClient,
) -> None:
    seed_ordered(user_client, ("B", "low"), ("A", "high"), ("M", "medium"))
    assert order(user_client) == ["A", "M", "B"]
    add(user_client, "M2", "medium")
    assert order(user_client) == ["A", "M", "M2", "B"]


def test_moved_task_keeps_its_place_and_reprioritizing_releases_it(  # AC-TASK-12/13, E2-E5
    user_client: TestClient,
) -> None:
    ids = seed_ordered(user_client, ("A", "high"), ("M", "medium"), ("B", "low"))
    ids["M2"] = add(user_client, "M2", "medium")
    moved_ok(user_client, ids["B"], ids["A"])  # E2
    assert order(user_client) == ["B", "A", "M", "M2"]
    assert order(user_client) == ["B", "A", "M", "M2"]  # se mantiene al volver a pedir

    add(user_client, "A2", "high")  # E3
    assert order(user_client) == ["B", "A", "A2", "M", "M2"]
    patch(user_client, ids["B"], priority="low")  # misma prioridad: no se mueve
    assert order(user_client) == ["B", "A", "A2", "M", "M2"]
    patch(user_client, ids["M2"], priority="high")  # E4
    assert order(user_client) == ["B", "A", "A2", "M2", "M"]
    patch(user_client, ids["M2"], priority="medium")
    assert order(user_client) == ["B", "A", "A2", "M", "M2"]

    patch(user_client, ids["B"], priority="medium")  # E5
    assert order(user_client) == ["A", "A2", "M", "M2", "B"]
    add(user_client, "M3", "medium")  # B ya no cuenta como movida: la nueva va detrás
    assert order(user_client) == ["A", "A2", "M", "M2", "B", "M3"]


def test_new_one_follows_its_own_group_before_moved_higher_ones(  # AC-TASK-12, regla 1
    user_client: TestClient,
) -> None:
    ids = seed_ordered(user_client, ("M1", "medium"), ("H", "high"))
    moved_ok(user_client, ids["H"], ids["M1"], "after")
    add(user_client, "M2", "medium")
    assert order(user_client) == ["M1", "M2", "H"]


def test_moved_task_does_not_anchor_new_ones_of_its_priority(  # AC-TASK-12
    user_client: TestClient,
) -> None:
    ids = seed_ordered(user_client, ("A", "high"), ("L", "low"))
    moved_ok(user_client, ids["L"], ids["A"])
    add(user_client, "L2", "low")
    assert order(user_client) == ["L", "A", "L2"]


def test_end_of_group_goes_before_first_unmoved_lower_priority(  # AC-TASK-12, regla 2
    user_client: TestClient,
) -> None:
    ids = seed_ordered(user_client, ("A", "high"), ("L", "low"))
    moved_ok(user_client, ids["A"], ids["L"], "after")
    assert order(user_client) == ["L", "A"]
    add(user_client, "M", "medium")
    assert order(user_client) == ["M", "L", "A"]


def test_end_of_group_goes_after_last_equal_or_higher_even_if_moved(  # AC-TASK-12, regla 3
    user_client: TestClient,
) -> None:
    ids = seed_ordered(user_client, ("A", "high"), ("B", "high"))
    moved_ok(user_client, ids["A"], ids["B"], "after")
    add(user_client, "M", "medium")
    assert order(user_client) == ["B", "A", "M"]


def test_end_of_group_falls_back_to_the_top(user_client: TestClient) -> None:
    # AC-TASK-12, regla 4: no hay de prioridad igual o mayor y todas las menores están movidas
    ids = seed_ordered(user_client, ("L1", "low"), ("L2", "low"))
    moved_ok(user_client, ids["L2"], ids["L1"])
    moved_ok(user_client, ids["L1"], ids["L2"])
    add(user_client, "H", "high")
    assert order(user_client) == ["H", "L1", "L2"]


def test_closed_tasks_go_last_and_return_to_their_place(user_client: TestClient) -> None:
    # AC-TASK-12
    ids = seed_ordered(user_client, ("A", "high"), ("M", "medium"), ("B", "low"))
    patch(user_client, ids["A"], status="delivered")
    patch(user_client, ids["M"], status="cancelled")
    assert order(user_client) == ["B", "A", "M"]
    patch(user_client, ids["A"], status="completed")  # «En aprobación» sigue entre las abiertas
    assert order(user_client) == ["A", "B", "M"]
    patch(user_client, ids["M"], status="pending")
    assert order(user_client) == ["A", "M", "B"]


def test_editing_fields_or_logging_time_keeps_the_order(user_client: TestClient) -> None:
    # AC-TASK-12
    ids = seed_ordered(user_client, ("A", "high"), ("M", "medium"), ("M2", "medium"), ("B", "low"))
    patch(user_client, ids["M"], title="M", due_date="2026-04-01")  # primera de su grupo
    patch(user_client, ids["B"], description="x", due_date="2026-04-01", status="in_progress")
    create_entry(user_client, ids["M"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    patch(user_client, ids["B"], status="completed")
    assert order(user_client) == ["A", "M", "M2", "B"]


def test_tasks_without_position_go_after_open_ones_until_the_next_change(  # AC-TASK-12
    user_client: TestClient,
) -> None:
    ids = seed_ordered(user_client, ("A", "high"), ("M", "medium"), ("B", "low"), ("D", "high"))
    patch(user_client, ids["D"], status="delivered")
    # Lo que inserta el backend anterior durante el despliegue: sin posición (no se puede por API).
    with engine.begin() as conn:
        conn.execute(text("UPDATE tasks SET position = NULL WHERE id = :i"), {"i": ids["M"]})
    assert order(user_client) == ["A", "B", "M", "D"]
    add(user_client, "M2", "medium")
    assert order(user_client) == ["A", "M", "M2", "B", "D"]


def positions() -> list[int]:
    with engine.connect() as conn:
        return list(conn.scalars(text("SELECT position FROM tasks ORDER BY position")))


def run_together(statement_prefix: str, *calls: Callable[[TestClient], Any]) -> list[Any]:
    """Lanza las peticiones a la vez y retiene a cada una antes de su primera escritura
    `statement_prefix` hasta que llegue la otra. Con el bloqueo por cuenta, la segunda no llega
    (espera el bloqueo) y la barrera vence; sin él, las dos escriben habiendo leído lo mismo.
    """
    barrier = threading.Barrier(len(calls))
    local = threading.local()

    def hold(_conn: Any, _cursor: Any, statement: str, *_: Any) -> None:
        if statement.startswith(statement_prefix) and not getattr(local, "held", False):
            local.held = True
            with contextlib.suppress(threading.BrokenBarrierError):
                barrier.wait(timeout=1)

    clients = [TestClient(app) for _ in calls]
    for c in clients:
        res = c.post(f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD})
        assert res.status_code == 200, res.text
    event.listen(engine, "before_cursor_execute", hold)
    try:
        with ThreadPoolExecutor(max_workers=len(calls)) as pool:
            futures = [pool.submit(call, c) for call, c in zip(calls, clients, strict=True)]
            return [f.result(timeout=30) for f in futures]
    finally:
        event.remove(engine, "before_cursor_execute", hold)


def test_simultaneous_creations_get_different_positions(user_client: TestClient) -> None:
    # AC-TASK-12
    company = create_company(user_client)["id"]
    create_task(user_client, company, "A")
    results = run_together(
        "INSERT INTO tasks",
        lambda c: c.post(f"{API}/tasks", json={"company_id": company, "title": "B"}),
        lambda c: c.post(f"{API}/tasks", json={"company_id": company, "title": "C"}),
    )
    assert [r.status_code for r in results] == [201, 201]
    found = positions()
    assert len(found) == 3 and len(set(found)) == 3, found


def test_simultaneous_moves_do_not_use_a_stale_position(user_client: TestClient) -> None:
    # AC-TASK-13: el primero queda retenido tras leer su destino; el segundo, que desplaza ese
    # destino, tiene que esperar. Sin el bloqueo por cuenta, el primero escribe un puesto viejo.
    ids = seed_ordered(user_client, *((t, "medium") for t in "ABCDEFG"))
    held, second_done = threading.Event(), threading.Event()

    def hold(_conn: Any, _cursor: Any, statement: str, *_: Any) -> None:
        if statement.startswith("UPDATE tasks") and not held.is_set():
            held.set()
            second_done.wait(timeout=1)

    first, second = TestClient(app), TestClient(app)
    for c in (first, second):
        res = c.post(f"{API}/auth/login", json={"email": "laura@horbit.co", "password": PASSWORD})
        assert res.status_code == 200, res.text
    event.listen(engine, "before_cursor_execute", hold)
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            one = pool.submit(move, first, ids["G"], ids["E"])
            assert held.wait(timeout=10)
            two = pool.submit(move, second, ids["F"], ids["A"])
            two.add_done_callback(lambda _: second_done.set())
            assert [one.result(timeout=30).status_code, two.result(timeout=30).status_code] == [
                204,
                204,
            ]
    finally:
        event.remove(engine, "before_cursor_execute", hold)
    assert order(user_client) == ["F", "A", "B", "C", "D", "G", "E"]


def test_move_places_next_to_target_without_touching_the_rest(user_client: TestClient) -> None:
    # AC-TASK-13
    ids = seed_ordered(user_client, *((t, "medium") for t in "ABCD"))
    create_entry(user_client, ids["D"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    before = user_client.get(f"{API}/tasks/{ids['D']}").json()
    displaced = user_client.get(f"{API}/tasks/{ids['B']}").json()["updated_at"]
    moved_ok(user_client, ids["D"], ids["B"], "before")
    assert order(user_client) == ["A", "D", "B", "C"]
    # Desplazarse no es modificar la actividad.
    assert user_client.get(f"{API}/tasks/{ids['B']}").json()["updated_at"] == displaced
    moved_ok(user_client, ids["A"], ids["B"], "after")
    assert order(user_client) == ["D", "B", "A", "C"]
    after = user_client.get(f"{API}/tasks/{ids['D']}").json()
    for field in ("priority", "status", "tracked_seconds", "amount"):
        assert after[field] == before[field], field


def test_move_with_filter_keeps_hidden_tasks_in_order(user_client: TestClient) -> None:
    # AC-TASK-13, E6
    x = create_company(user_client, "X")["id"]
    y = create_company(user_client, "Y")["id"]
    ids = {
        title: create_task(user_client, company, title)["id"]
        for title, company in (("X1", x), ("Y1", y), ("X2", x), ("Y2", y))
    }
    moved_ok(user_client, ids["X2"], ids["X1"])
    assert order(user_client, f"company_id={x}") == ["X2", "X1"]
    assert order(user_client) == ["X2", "X1", "Y1", "Y2"]


def test_move_across_pages(user_client: TestClient) -> None:  # AC-TASK-13, E7
    ids = seed_ordered(user_client, *((t, "medium") for t in "ABCD"))
    moved_ok(user_client, ids["C"], ids["B"])  # la primera de la página 2 sube un puesto
    assert order(user_client, "limit=2") == ["A", "C"]
    assert order(user_client, "limit=2&offset=2") == ["B", "D"]


def test_move_to_itself_or_unknown_task_is_rejected(user_client: TestClient) -> None:
    # AC-TASK-13, E8, E11
    ids = seed_ordered(user_client, ("A", "medium"), ("B", "medium"))
    moved_ok(user_client, ids["B"], ids["A"])
    same = move(user_client, ids["A"], ids["A"])
    assert same.status_code == 422 and error_code(same) == "validation_error"
    ghost = str(uuid.uuid4())
    for task_id, target_id in ((ghost, ids["A"]), (ids["A"], ghost), (ghost, ghost)):
        res = move(user_client, task_id, target_id)
        assert res.status_code == 404 and error_code(res) == "not_found", res.text
    assert order(user_client) == ["B", "A"]


@pytest.mark.parametrize("closed", ["delivered", "cancelled"])
def test_closed_tasks_cannot_be_moved_or_used_as_target(  # AC-TASK-13
    user_client: TestClient, closed: str
) -> None:
    ids = seed_ordered(user_client, ("A", "medium"), ("B", "medium"), ("C", "medium"))
    patch(user_client, ids["C"], status=closed)
    moved_ok(user_client, ids["B"], ids["A"])
    for task_id, target_id in ((ids["C"], ids["A"]), (ids["A"], ids["C"])):
        res = move(user_client, task_id, target_id)
        assert res.status_code == 422 and error_code(res) == "validation_error", res.text
    patch(user_client, ids["C"], status="pending")
    assert order(user_client) == ["B", "A", "C"]
