"""Configuración de la aplicación, leída exclusivamente de variables de entorno (o `.env`)."""

from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Por defecto, producción: sin configurar no se expone /api/docs ni la cookie sin Secure.
    environment: Literal["development", "test", "production"] = "production"
    database_url: str = Field(
        description="URL de SQLAlchemy, p. ej. postgresql+psycopg://usuario:clave@host:5433/horbit"
    )
    # Orígenes del navegador autorizados a enviar peticiones que modifican datos (CSRF).
    allowed_origins: str = "http://localhost:4321,http://127.0.0.1:4321"
    frontend_url: str = "http://localhost:4321"

    cookie_secure: bool = True
    session_ttl_days: int = 30
    password_reset_ttl_minutes: int = 60

    smtp_host: str | None = None
    smtp_port: int = 1025
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_use_tls: bool = False
    mail_from: str = "Horbit <no-reply@horbit.local>"

    @property
    def allowed_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # los valores vienen del entorno
