"""Middleware ASGI de seguridad: verificación de Origin (CSRF) y cabeceras defensivas."""

import json

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.errors import error_body

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})
SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"same-origin"),
    (b"cache-control", b"no-store"),
]
HSTS_HEADER = (b"strict-transport-security", b"max-age=31536000; includeSubDomains")


class SecurityMiddleware:
    """Rechaza peticiones que modifican datos desde orígenes no permitidos.

    Los navegadores envían `Origin` en toda petición no-GET; si viene y no está en la lista
    permitida, se responde 403. Los clientes que no son navegadores no envían `Origin` ni
    llevan cookies ajenas, por lo que se admiten.
    """

    def __init__(self, app: ASGIApp, allowed_origins: list[str], hsts: bool = False) -> None:
        self.app = app
        self.allowed = {o.rstrip("/") for o in allowed_origins}
        # HSTS solo en producción (HTTPS); en local rompería http://localhost.
        self.headers = [*SECURITY_HEADERS, *([HSTS_HEADER] if hsts else [])]

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        if scope["method"] not in SAFE_METHODS:
            headers = dict(scope["headers"])
            origin = headers.get(b"origin")
            if origin is not None and origin.decode("latin-1").rstrip("/") not in self.allowed:
                body = json.dumps(
                    error_body("forbidden_origin", "Origen de la petición no permitido.")
                ).encode()
                await send(
                    {
                        "type": "http.response.start",
                        "status": 403,
                        "headers": [(b"content-type", b"application/json"), *self.headers],
                    }
                )
                await send({"type": "http.response.body", "body": body})
                return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                existing = {k.lower() for k, _ in message.get("headers", [])}
                extra = [(k, v) for k, v in self.headers if k not in existing]
                message["headers"] = [*message.get("headers", []), *extra]
            await send(message)

        await self.app(scope, receive, send_with_headers)
