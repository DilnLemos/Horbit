"""Envío de correo por SMTP.

Sin SMTP configurado, el mensaje se escribe en el log (solo en desarrollo).
"""

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger("horbit.mail")


def send_email(to: str, subject: str, text: str) -> None:
    settings = get_settings()
    if not settings.smtp_host:
        if settings.is_production:
            logger.error("SMTP no configurado: no se pudo enviar '%s'", subject)
            return
        logger.warning("SMTP no configurado. Correo para %s — %s\n%s", to, subject, text)
        return

    message = EmailMessage()
    message["From"] = settings.mail_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
            if settings.smtp_use_tls:
                smtp.starttls()
            if settings.smtp_username and settings.smtp_password:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        # El envío ocurre en segundo plano: se registra el fallo sin exponerlo al cliente.
        logger.exception("No se pudo enviar el correo '%s'", subject)
