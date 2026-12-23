"""Texto plano de los recordatorios. El asunto no lleva nombres: se ve con la pantalla bloqueada."""

from datetime import datetime

from app.core.config import get_settings
from app.domain import periods
from app.modules.planning.models import PlannedEvent
from app.modules.time_entries.models import TimeEntry
from app.modules.users.models import User

# Sin `locale`: depende de lo instalado en el servidor y es global al proceso.
WEEKDAYS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
MONTHS = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)


def _day(moment: datetime) -> str:
    return f"{WEEKDAYS[moment.weekday()]} {moment.day} de {MONTHS[moment.month - 1]}"


def _time(moment: datetime, user: User) -> str:
    if user.effective_preferences["time_format"] == "24h":
        return f"{moment:%H:%M}"
    suffix = "a. m." if moment.hour < 12 else "p. m."
    return f"{moment.hour % 12 or 12}:{moment:%M} {suffix}"


def _duration(seconds: float) -> str:
    hours, minutes = divmod(int(seconds // 60), 60)
    parts = [f"{hours} h" if hours else "", f"{minutes} min" if minutes or not hours else ""]
    return " ".join(p for p in parts if p)


def _site(path: str) -> str:
    return f"{get_settings().frontend_url.rstrip('/')}{path}"


def _footer(lead: str) -> str:
    return f"""{lead} en Configuración → Recordatorios:
{_site("/app/settings#recordatorios")}

— Horbit · Every hour has value.
"""


def timer_email(user: User, entry: TimeEntry, now: datetime) -> tuple[str, str]:
    started = entry.started_at.astimezone(periods.get_zone(user.timezone))
    # "p. m." ya trae el punto final.
    start_time = _time(started, user).removesuffix(".")
    body = f"""Hola,

Tu cronómetro lleva {_duration((now - entry.started_at).total_seconds())} en marcha:

{entry.task.title} · {entry.task.company.name}
Empezó el {_day(started)} a las {start_time}.

Si ya terminaste, abre Horbit para detenerlo. Si sigues trabajando, responde «Sigo trabajando» \
en el aviso:

{_site("/app/dashboard")}

Mientras no respondas, no te enviaremos otro correo por este cronómetro.

{_footer("Puedes cambiar o desactivar este aviso")}"""
    return "Tu cronómetro de Horbit sigue encendido", body


def _block_line(user: User, block: PlannedEvent) -> str:
    zone = periods.get_zone(user.timezone)
    start, end = block.starts_at.astimezone(zone), block.ends_at.astimezone(zone)
    company = block.company or (block.task.company if block.task else None)
    line = (
        f"- {_day(start).capitalize()}, {_time(start, user)} a {_time(end, user)} · {block.title}"
    )
    return f"{line} · {company.name}" if company else line


def blocks_email(user: User, blocks: list[PlannedEvent]) -> tuple[str, str]:
    noun = "bloque planificado" if len(blocks) == 1 else "bloques planificados"
    lines = "\n".join(_block_line(user, b) for b in blocks)
    body = f"""Hola,

Estos bloques ya terminaron y no tienen horas registradas:

{lines}

Si los trabajaste, ábrelos en el calendario y elige «Registrar como trabajado»:

{_site("/app/calendar")}

Si no los trabajaste, no tienes que hacer nada: lo planificado nunca se cobra \
y no volveremos a avisarte de estos bloques.

{_footer("Puedes cambiar la hora o desactivar este correo")}"""
    return f"Tienes {len(blocks)} {noun} sin registrar", body
