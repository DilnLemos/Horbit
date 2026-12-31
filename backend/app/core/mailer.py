"""Envío de correo por SMTP.

Sin SMTP configurado, el mensaje se escribe en el log (solo en desarrollo).
"""

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import Settings, get_settings

logger = logging.getLogger("horbit.mail")

# Única dirección de contacto publicada; los textos legales la repiten escrita.
CONTACT_EMAIL = "horbitdigital.info@gmail.com"


def send_email(to: str, subject: str, text: str, *, reply_to: str | None = None) -> bool:
    """Devuelve `False` si el correo no salió (SMTP caído, o sin configurar en producción)."""
    settings = get_settings()
    if not settings.smtp_host:
        if settings.is_production:
            logger.error("SMTP no configurado: no se pudo enviar '%s'", subject)
            return False
        logger.warning("SMTP no configurado. Correo para %s — %s\n%s", to, subject, text)
        return True

    message = EmailMessage()
    message["From"] = settings.mail_from
    message["To"] = to
    message["Subject"] = subject
    if reply_to:
        message["Reply-To"] = reply_to
    message.set_content(text)
    sent = False
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_username and settings.smtp_password:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
            sent = True
    except (OSError, smtplib.SMTPException) as exc:
        # Un fallo al cerrar la conexión no anula un mensaje ya aceptado: reintentar lo repetiría.
        if sent:
            return True
        # Solo el tipo: el mensaje y la traza pueden llevar la dirección del destinatario.
        logger.error("No se pudo enviar el correo '%s' (%s)", subject, type(exc).__name__)
        return False
    return True


def configuration_problems(settings: Settings) -> list[str]:
    """Problemas de configuración que harían fallar el envío en producción.

    En los correos de cuenta el envío ocurre en segundo plano y el usuario siempre ve éxito (para
    no revelar qué cuentas existen), así que un correo mal configurado solo se notaría al leer el
    log de un envío fallido. Por eso se comprueba al arrancar. En desarrollo y pruebas no hay nada
    que avisar.
    """
    if not settings.is_production:
        return []
    problems: list[str] = []
    if not settings.smtp_host:
        problems.append("SMTP_HOST no está definido: no se enviará ningún correo.")
    elif not (settings.smtp_username and settings.smtp_password):
        problems.append(
            "Faltan SMTP_USERNAME o SMTP_PASSWORD: el servidor SMTP rechazará los envíos "
            "('Please authenticate first')."
        )
    if settings.mail_from.endswith(".local>") or "@horbit.local" in settings.mail_from:
        problems.append(
            "MAIL_FROM tiene el valor por defecto (horbit.local): define un remitente real."
        )
    return problems
