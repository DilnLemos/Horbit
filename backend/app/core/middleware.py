"""Middleware ASGI de seguridad: secreto del proxy, verificación de Origin (CSRF) y cabeceras
defensivas."""

import hmac
import ipaddress
import json
import logging

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import error_body

logger = logging.getLogger("horbit")

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"same-origin"),
    (b"cache-control", b"no-store"),
]
HSTS_HEADER = (b"strict-transport-security", b"max-age=31536000; includeSubDomains")

PROXY_SECRET_HEADER = b"x-horbit-proxy-secret"
CLIENT_IP_HEADER = b"x-horbit-client-ip"
# Sonda de vida (Render y monitor externo): no lleva el secreto ni toca la base de datos.
LIVENESS_PATH = "/api/live"
LIVENESS_METHODS = frozenset({"GET", "HEAD"})


def security_headers(hsts: bool) -> list[tuple[bytes, bytes]]:
    # HSTS solo en producción (HTTPS); en local rompería http://localhost.
    return [*SECURITY_HEADERS, *([HSTS_HEADER] if hsts else [])]


async def send_json_error(
    send: Send,
    status: int,
    code: str,
    message: str,
    headers: list[tuple[bytes, bytes]],
) -> None:
    """Responde directamente desde el middleware con el formato de error común."""
    body = json.dumps(error_body(code, message)).encode()
    await send(
        {
            "type": "http.response.start",
            "status": status,
            "headers": [(b"content-type", b"application/json"), *headers],
        }
    )
    await send({"type": "http.response.body", "body": body})


def _parse_ip(raw: bytes) -> str | None:
    try:
        return str(ipaddress.ip_address(raw.decode("latin-1").strip()))
    except ValueError:
        return None


class ProxySecretMiddleware:
    """Solo atiende peticiones que llegan a través del proxy de Cloudflare (H-01).

    La URL de Render es pública: sin esta verificación cualquiera podría llamar al backend
    directamente e inventar la IP con la que se cuentan los límites de intentos. El proxy añade
    `X-Horbit-Proxy-Secret` y `X-Horbit-Client-IP` (la IP real del navegador); si el secreto
    coincide, esa IP sustituye a la de la conexión en `scope["client"]`. Sin secreto configurado
    (desarrollo y pruebas) no hace nada. El secreto nunca se registra ni llega a la aplicación.
    """

    def __init__(self, app: ASGIApp, secret: str | None, hsts: bool = False) -> None:
        self.app = app
        self.secret = secret.encode() if secret else None
        self.headers = security_headers(hsts)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if self.secret is None or scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        if scope["path"] == LIVENESS_PATH and scope["method"] in LIVENESS_METHODS:
            await self.app(scope, receive, send)
            return

        provided: list[bytes] = []
        client_ips: list[bytes] = []
        forwarded: list[tuple[bytes, bytes]] = []
        for name, value in scope["headers"]:
            if name == PROXY_SECRET_HEADER:
                provided.append(value)
            elif name == CLIENT_IP_HEADER:
                client_ips.append(value)
            else:
                forwarded.append((name, value))

        if len(provided) != 1 or not hmac.compare_digest(provided[0], self.secret):
            await send_json_error(
                send,
                403,
                "forbidden_proxy",
                "Esta API solo acepta peticiones a través de la aplicación web de Horbit.",
                self.headers,
            )
            return

        scope = dict(scope)
        # El secreto no sigue hacia la aplicación (ni a registros ni a Sentry).
        scope["headers"] = forwarded
        ip = _parse_ip(client_ips[0]) if len(client_ips) == 1 else None
        if ip is None:
            logger.warning("Petición del proxy sin X-Horbit-Client-IP válida; se usa la conexión")
        else:
            scope["client"] = (ip, 0)
        await self.app(scope, receive, send)


class SecurityMiddleware:
    """Rechaza peticiones que modifican datos desde orígenes no permitidos.

    Los navegadores envían `Origin` en toda petición no-GET; si viene y no está en la lista
    permitida, se responde 403. Los clientes que no son navegadores no envían `Origin` ni
    llevan cookies ajenas, por lo que se admiten.
    """

    def __init__(self, app: ASGIApp, allowed_origins: list[str], hsts: bool = False) -> None:
        self.app = app
        self.allowed = {o.rstrip("/") for o in allowed_origins}
        self.headers = security_headers(hsts)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        if scope["method"] not in SAFE_METHODS:
            headers = dict(scope["headers"])
            origin = headers.get(b"origin")
            if origin is not None and origin.decode("latin-1").rstrip("/") not in self.allowed:
                await send_json_error(
                    send,
                    403,
                    "forbidden_origin",
                    "Origen de la petición no permitido.",
                    self.headers,
                )
                return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                existing = {k.lower() for k, _ in message.get("headers", [])}
                extra = [(k, v) for k, v in self.headers if k not in existing]
                message["headers"] = [*message.get("headers", []), *extra]
            await send(message)

        await self.app(scope, receive, send_with_headers)
