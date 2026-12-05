"""Configuración de la aplicación, leída exclusivamente de variables de entorno (o `.env`)."""

from functools import lru_cache
from typing import Literal, Self

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_PROXY_SECRET_LENGTH = 32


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

    # Secreto compartido con el proxy (Cloudflare Pages Function, ADR de despliegue). Si está
    # definido, solo se atienden peticiones que lo traen en `X-Horbit-Proxy-Secret` y la IP del
    # cliente se toma de `X-Horbit-Client-IP`. Obligatorio en producción.
    proxy_secret: str | None = None
    # DSN de Sentry. Sin definir, no se envía ningún error a Sentry.
    sentry_dsn: str | None = None

    @field_validator("proxy_secret", "sentry_dsn", mode="before")
    @classmethod
    def _empty_as_unset(cls, value: object) -> object:
        # `PROXY_SECRET=` en el entorno equivale a no configurarlo.
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @model_validator(mode="after")
    def _require_proxy_secret_in_production(self) -> Self:
        # Sin el secreto, cualquiera podría llamar al backend público e inventar su IP para
        # esquivar los límites de intentos (H-01): mejor no arrancar.
        if self.is_production and (
            self.proxy_secret is None or len(self.proxy_secret) < MIN_PROXY_SECRET_LENGTH
        ):
            raise ValueError(
                "PROXY_SECRET es obligatorio en producción y debe tener al menos "
                f"{MIN_PROXY_SECRET_LENGTH} caracteres."
            )
        return self

    @property
    def allowed_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # los valores vienen del entorno
