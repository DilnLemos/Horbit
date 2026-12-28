"""Migración 0008 (tasks.spec.md, AC-TASK-12): las actividades existentes quedan en `medium`,
conservan el orden que tenían y su `updated_at`.

Baja y sube la base de pruebas; siempre la deja en `head`.
"""

from datetime import UTC, datetime, timedelta

from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text

from alembic import command
from app.core.db import engine
from tests.conftest import BACKEND_DIR
from tests.helpers import API, create_company, create_task


def test_existing_tasks_keep_their_order_and_timestamps(
    user_client: TestClient, other_client: TestClient
) -> None:  # AC-TASK-12
    assert str(engine.url.database).endswith("_test") and engine.url.host in (
        "localhost",
        "127.0.0.1",
    ), "Esta prueba baja la migración: solo sobre la base de pruebas local."
    # Sin alembic.ini: así env.py no reconfigura el logging de la suite.
    config = Config()
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))

    base = datetime(2026, 1, 10, tzinfo=UTC)
    stamps: dict[str, datetime] = {}
    for client, prefix in ((user_client, "L"), (other_client, "M")):
        company = create_company(client)["id"]
        # (título, días después de `base`, estado): el orden de hoy es por updated_at descendente.
        for name, days, status in (
            ("vieja", 1, "pending"),
            ("reciente", 4, "pending"),
            ("entregada", 3, "delivered"),
            ("media", 2, "in_progress"),
        ):
            task = create_task(client, company, f"{prefix} {name}", status=status)
            stamps[task["id"]] = base + timedelta(days=days)

    try:
        command.downgrade(config, "0007")
        with engine.begin() as conn:
            for task_id, stamp in stamps.items():
                conn.execute(
                    text("UPDATE tasks SET updated_at = :u WHERE id = :i"),
                    {"u": stamp, "i": task_id},
                )
        command.upgrade(config, "head")
    finally:
        command.upgrade(config, "head")
        engine.dispose()

    for client, prefix in ((user_client, "L"), (other_client, "M")):
        items = client.get(f"{API}/tasks").json()["items"]
        assert [t["title"] for t in items] == [
            f"{prefix} {name}" for name in ("reciente", "media", "vieja", "entregada")
        ]
        assert [t["priority"] for t in items] == ["medium"] * 4
        assert [datetime.fromisoformat(t["updated_at"]) for t in items] == [
            stamps[t["id"]] for t in items
        ]
    with engine.connect() as conn:
        rows = conn.execute(
            text("SELECT user_id, position, moved FROM tasks ORDER BY user_id, position")
        ).all()
    assert [r.position for r in rows] == [1, 2, 3, 4] * 2  # numeración propia de cada cuenta
    assert [r.moved for r in rows] == [False] * 8
