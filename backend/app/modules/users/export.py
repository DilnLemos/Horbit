"""Exportación de los datos del usuario (settings.spec.md, AC-SET-09…10; roadmap L-09).

Un ZIP en memoria con un CSV por tabla. Cada CSV va en UTF-8 con BOM para que Excel abra bien
las tildes, con encabezados en español, dinero como decimal con punto (ADR-006) y cada instante
dos veces: en ISO-8601 UTC y en la zona horaria del usuario (ADR-007). Solo se exportan filas
del usuario; nunca el hash de la contraseña ni tokens de sesión o de restablecimiento.
"""

import csv
import io
import zipfile
from collections.abc import Callable, Iterable, Iterator, Sequence
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import Select, select
from sqlalchemy.orm import Session

from app.core import clock
from app.modules.companies.models import Company
from app.modules.planning.models import PlannedEvent
from app.modules.tasks.models import Task
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import User

# Lotes moderados: la consulta se recorre sin cargar todas las filas a la vez.
_BATCH = 500
# Excel ejecuta como fórmula un texto que empieza por estos caracteres (inyección CSV): a los
# textos libres se les antepone un apóstrofo, que Excel muestra como texto literal.
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")

TASK_STATUS_LABELS = {
    "pending": "Pendiente",
    "in_progress": "En progreso",
    "completed": "En aprobación",
    "delivered": "Entregada",
    "cancelled": "Cancelada",
}
TASK_PRIORITY_LABELS = {"high": "Alta", "medium": "Media", "low": "Baja"}
COMPANY_STATUS_LABELS = {"active": "Activa", "archived": "Archivada"}
SOURCE_LABELS = {"manual": "Manual", "timer": "Cronómetro", "planned": "Planificado"}
TIME_FORMAT_LABELS = {"24h": "24 horas", "12h": "12 horas"}
WEEKDAY_LABELS = {"monday": "Lunes", "sunday": "Domingo"}
VIEW_LABELS = {"month": "Mes", "week": "Semana", "day": "Día"}


def export_filename(user: User) -> str:
    today = clock.now().astimezone(ZoneInfo(user.timezone)).date()
    return f"horbit-datos-{today.isoformat()}.zip"


def build_export_zip(db: Session, user: User) -> bytes:
    zone = ZoneInfo(user.timezone)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name, header, rows in (
            _profile(user, zone),
            _companies(db, user, zone),
            _tasks(db, user, zone),
            _entries(db, user, zone),
            _planned(db, user, zone),
        ):
            archive.writestr(name, _csv(header, rows))
    return buffer.getvalue()


# ---------- Formato de celdas ----------


def _text(value: str | None) -> str:
    if not value:
        return ""
    return f"'{value}" if value.startswith(_FORMULA_PREFIXES) else value


def _yes_no(value: bool) -> str:
    return "Sí" if value else "No"


def _money(value: Decimal | None) -> str:
    return "" if value is None else format(value, "f")


def _utc(value: datetime | None) -> str:
    return "" if value is None else value.astimezone(UTC).isoformat()


def _local(value: datetime | None, zone: ZoneInfo) -> str:
    return "" if value is None else value.astimezone(zone).isoformat()


def _day(value: date | None) -> str:
    return "" if value is None else value.isoformat()


def _id(value: Any) -> str:
    return "" if value is None else str(value)


def _instant(label: str, zone: ZoneInfo) -> list[str]:
    return [f"{label} (UTC)", f"{label} ({zone.key})"]


def _both(value: datetime | None, zone: ZoneInfo) -> list[str]:
    return [_utc(value), _local(value, zone)]


def _csv(header: Sequence[str], rows: Iterable[Sequence[str]]) -> bytes:
    text = io.StringIO()
    writer = csv.writer(text)
    writer.writerow(header)
    writer.writerows(rows)
    return text.getvalue().encode("utf-8-sig")


def _stream[T](db: Session, stmt: Select[T]) -> Iterator[T]:
    yield from db.scalars(stmt.execution_options(yield_per=_BATCH))


Table = tuple[str, list[str], Iterable[list[str]]]


def _table[T](
    name: str, header: list[str], items: Iterable[T], row: Callable[[T], list[str]]
) -> Table:
    return name, header, (row(item) for item in items)


# ---------- Tablas ----------


def _profile(user: User, zone: ZoneInfo) -> Table:
    prefs = user.effective_preferences
    header = [
        "ID",
        "Correo",
        "Nombre completo",
        "Documento de identidad",
        "Tarifa por hora predeterminada",
        "Moneda",
        "Zona horaria",
        "Formato de hora",
        "La semana empieza el",
        "Vista inicial del calendario",
        *_instant("Cuenta creada", zone),
        *_instant("Política y términos aceptados", zone),
        "Versión de la política y los términos",
        "Aviso de cronómetro encendido",
        "Minutos para el aviso del cronómetro",
        "Campana del aviso",
        "Correo diario de bloques sin registrar",
        "Hora del correo diario",
    ]
    row = [
        _id(user.id),
        _text(user.email),
        _text(user.full_name),
        _text(user.document_id),
        _money(user.default_hourly_rate),
        user.currency,
        user.timezone,
        TIME_FORMAT_LABELS.get(prefs["time_format"], prefs["time_format"]),
        WEEKDAY_LABELS.get(prefs["week_starts_on"], prefs["week_starts_on"]),
        VIEW_LABELS.get(prefs["calendar_view"], prefs["calendar_view"]),
        *_both(user.created_at, zone),
        *_both(user.terms_accepted_at, zone),
        _text(user.terms_version),
        _yes_no(prefs["timer_reminder_enabled"]),
        str(prefs["timer_reminder_minutes"]),
        _yes_no(prefs["timer_chime_enabled"]),
        _yes_no(prefs["blocks_reminder_enabled"]),
        prefs["blocks_reminder_time"],
    ]
    return "perfil.csv", header, [row]


def _companies(db: Session, user: User, zone: ZoneInfo) -> Table:
    header = [
        "ID",
        "Nombre",
        "NIT o documento",
        "Correo",
        "Descripción",
        "Tarifa por hora",
        "Moneda",
        "Color",
        "Estado",
        *_instant("Archivada", zone),
        *_instant("Creada", zone),
    ]
    stmt = (
        select(Company).where(Company.user_id == user.id).order_by(Company.created_at, Company.id)
    )

    def row(c: Company) -> list[str]:
        return [
            _id(c.id),
            _text(c.name),
            _text(c.tax_id),
            _text(c.email),
            _text(c.description),
            _money(c.default_hourly_rate),
            c.currency,
            c.color,
            COMPANY_STATUS_LABELS.get(c.status, c.status),
            *_both(c.archived_at, zone),
            *_both(c.created_at, zone),
        ]

    return _table("empresas.csv", header, _stream(db, stmt), row)


def _tasks(db: Session, user: User, zone: ZoneInfo) -> Table:
    header = [
        "ID",
        "Título",
        "Descripción",
        "Estado",
        "ID de empresa",
        "Empresa",
        "Tarifa por hora propia",
        "Moneda",
        "Fecha de entrega",
        *_instant("En aprobación", zone),
        *_instant("Entregada", zone),
        *_instant("Creada", zone),
        "Prioridad",
    ]
    stmt = select(Task).where(Task.user_id == user.id).order_by(Task.created_at, Task.id)

    def row(t: Task) -> list[str]:
        return [
            _id(t.id),
            _text(t.title),
            _text(t.description),
            TASK_STATUS_LABELS.get(t.status, t.status),
            _id(t.company_id),
            _text(t.company.name),
            _money(t.hourly_rate),
            t.company.currency,
            _day(t.due_date),
            *_both(t.completed_at, zone),
            *_both(t.delivered_at, zone),
            *_both(t.created_at, zone),
            TASK_PRIORITY_LABELS.get(t.priority, t.priority),
        ]

    return _table("actividades.csv", header, _stream(db, stmt), row)


def _entries(db: Session, user: User, zone: ZoneInfo) -> Table:
    header = [
        "ID",
        "ID de actividad",
        "Actividad",
        "ID de empresa",
        "Empresa",
        *_instant("Inicio", zone),
        *_instant("Fin", zone),
        "Duración (segundos)",
        "Tarifa por hora",
        "Moneda",
        "Importe",
        "Facturable",
        "Origen",
        "Notas",
        *_instant("Creado", zone),
    ]
    stmt = (
        select(TimeEntry)
        .where(TimeEntry.user_id == user.id)
        .order_by(TimeEntry.started_at, TimeEntry.id)
    )

    def row(e: TimeEntry) -> list[str]:
        seconds = e.duration_seconds
        return [
            _id(e.id),
            _id(e.task_id),
            _text(e.task.title),
            _id(e.task.company_id),
            _text(e.task.company.name),
            *_both(e.started_at, zone),
            *_both(e.ended_at, zone),
            "" if seconds is None else str(seconds),
            _money(e.hourly_rate),
            e.task.company.currency,
            _money(e.amount),
            _yes_no(e.billable),
            SOURCE_LABELS.get(e.source, e.source),
            _text(e.notes),
            *_both(e.created_at, zone),
        ]

    return _table("registros.csv", header, _stream(db, stmt), row)


def _planned(db: Session, user: User, zone: ZoneInfo) -> Table:
    header = [
        "ID",
        "Título",
        "Notas",
        "ID de empresa",
        "Empresa",
        "ID de actividad",
        "Actividad",
        *_instant("Inicio", zone),
        *_instant("Fin", zone),
        "ID del registro convertido",
        *_instant("Creado", zone),
    ]
    stmt = (
        select(PlannedEvent)
        .where(PlannedEvent.user_id == user.id)
        .order_by(PlannedEvent.starts_at, PlannedEvent.id)
    )

    def row(p: PlannedEvent) -> list[str]:
        return [
            _id(p.id),
            _text(p.title),
            _text(p.notes),
            _id(p.company_id),
            _text(p.company.name if p.company else None),
            _id(p.task_id),
            _text(p.task.title if p.task else None),
            *_both(p.starts_at, zone),
            *_both(p.ends_at, zone),
            _id(p.converted_entry_id),
            *_both(p.created_at, zone),
        ]

    return _table("planificados.csv", header, _stream(db, stmt), row)
