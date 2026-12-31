"""Reportes de errores y sugerencias (feedback.spec.md): van por correo y no se guardan."""

from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core import clock, mailer
from app.core.errors import RateLimited, ServiceUnavailable
from app.core.rate_limit import feedback_reports, feedback_total
from app.modules.feedback.schemas import FeedbackIn
from app.modules.users.models import User

# Hora de Colombia para todos: la zona de la cuenta sería otro dato suyo (AC-FEED-02).
MAIL_ZONE = ZoneInfo("America/Bogota")
KINDS = {"bug": "Error", "suggestion": "Sugerencia"}
SECTIONS = {
    "dashboard": "Dashboard",
    "activities": "Actividades",
    "calendar": "Calendario",
    "companies": "Empresas",
    "reports": "Reportes",
    "settings": "Configuración",
    "admin": "Administración",
}


def _one_line(value: str) -> str:
    # Nombre y navegador los escribe el cliente: sin saltos de línea no fingen otro dato.
    return " ".join(value.split())


def send(db: Session, user: User, data: FeedbackIn, user_agent: str | None) -> None:
    # El SMTP puede tardar: la petición no retiene una conexión del pool mientras tanto.
    db.commit()
    try:
        feedback_reports.hit_and_check(f"user:{user.id}")
    except RateLimited:
        raise RateLimited(
            "Llegaste al límite de 10 envíos en 24 horas. Si es urgente, copia tu texto y "
            f"escríbenos a {mailer.CONTACT_EMAIL}."
        ) from None
    try:
        feedback_total.hit_and_check("all")
    except RateLimited:
        raise RateLimited(
            "Hoy recibimos demasiados mensajes y no podemos recibir más desde la app. Copia tu "
            f"texto y escríbenos a {mailer.CONTACT_EMAIL}."
        ) from None

    kind, section = KINDS[data.kind], SECTIONS[data.section]
    body = "\n".join(
        [
            f"Tipo: {kind}",
            f"Nombre: {_one_line(user.full_name)}",
            f"Correo: {user.email}",
            f"Sección: {section}",
            f"Navegador: {_one_line((user_agent or '')[:255])}",
            f"Fecha: {clock.now().astimezone(MAIL_ZONE):%d/%m/%Y %H:%M} (hora de Colombia)",
            "",
            "Mensaje:",
            data.message,
        ]
    )
    subject = f"Horbit · {kind} · {section}"
    # Con tildes la cabecera sale codificada y no sirve para responder: queda el correo del cuerpo.
    reply_to = user.email if user.email.isascii() else None
    if not mailer.send_email(mailer.CONTACT_EMAIL, subject, body, reply_to=reply_to):
        raise ServiceUnavailable(
            "No pudimos enviar tu mensaje. No se perdió: inténtalo de nuevo.",
            code="feedback_not_sent",
        )
