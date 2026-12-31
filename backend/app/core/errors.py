"""Errores de dominio y su traducción a respuestas HTTP con un formato único.

Formato: {"error": {"code": str, "message": str, "details": [{"field", "message"}]}}
"""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("horbit")


class DomainError(Exception):
    status_code = 400
    code = "bad_request"
    message = "La solicitud no es válida."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        details: list[dict[str, str]] | None = None,
    ) -> None:
        self.message = message or self.message
        self.code = code or self.code
        self.details = details or []
        super().__init__(self.message)


class NotFound(DomainError):
    status_code = 404
    code = "not_found"
    message = "No encontramos el recurso solicitado."


class Conflict(DomainError):
    status_code = 409
    code = "conflict"
    message = "La operación entra en conflicto con datos existentes."


class Unprocessable(DomainError):
    status_code = 422
    code = "validation_error"
    message = "Revisa los datos enviados."


class Unauthorized(DomainError):
    status_code = 401
    code = "not_authenticated"
    message = "Inicia sesión para continuar."


class Forbidden(DomainError):
    status_code = 403
    code = "forbidden"
    message = "No tienes permiso para esta operación."


class RateLimited(DomainError):
    status_code = 429
    code = "rate_limited"
    message = "Demasiados intentos. Espera unos minutos e inténtalo de nuevo."


class ServiceUnavailable(DomainError):
    status_code = 503
    code = "service_unavailable"
    message = "El servicio no está disponible. Inténtalo de nuevo."


def field_error(field: str, message: str, *, code: str = "validation_error") -> Unprocessable:
    return Unprocessable(message, code=code, details=[{"field": field, "message": message}])


def error_body(
    code: str, message: str, details: list[dict[str, str]] | None = None
) -> dict[str, Any]:
    return {"error": {"code": code, "message": message, "details": details or []}}


# Traducción al español de los tipos de error más comunes de Pydantic.
_PYDANTIC_MESSAGES: dict[str, str] = {
    "missing": "Este campo es obligatorio.",
    "string_too_short": "Debe tener al menos {min_length} caracteres.",
    "string_too_long": "Debe tener como máximo {max_length} caracteres.",
    "string_type": "Debe ser un texto.",
    "greater_than_equal": "Debe ser mayor o igual a {ge}.",
    "greater_than": "Debe ser mayor que {gt}.",
    "less_than_equal": "Debe ser menor o igual a {le}.",
    "decimal_parsing": "Debe ser un número válido.",
    "decimal_max_places": "Admite como máximo {decimal_places} decimales.",
    "decimal_max_digits": "El número es demasiado grande.",
    "decimal_whole_digits": "El número es demasiado grande.",
    "int_parsing": "Debe ser un número entero.",
    "bool_parsing": "Debe ser verdadero o falso.",
    "literal_error": "Valor no permitido.",
    "enum": "Valor no permitido.",
    "uuid_parsing": "Identificador inválido.",
    "uuid_type": "Identificador inválido.",
    "datetime_parsing": "Fecha y hora inválidas.",
    "datetime_from_date_parsing": "Fecha y hora inválidas.",
    "datetime_type": "Fecha y hora inválidas.",
    "timezone_aware": "La fecha y hora debe incluir la zona horaria.",
    "date_parsing": "Fecha inválida (usa AAAA-MM-DD).",
    "date_from_datetime_parsing": "Fecha inválida (usa AAAA-MM-DD).",
    "date_type": "Fecha inválida (usa AAAA-MM-DD).",
    "value_error": "{error}",
    "extra_forbidden": "Campo no permitido.",
    "json_invalid": "El cuerpo de la petición no es JSON válido.",
    "model_attributes_type": "Se esperaba un objeto.",
    "dict_type": "Se esperaba un objeto.",
    "list_type": "Se esperaba una lista.",
}


def _translate(err: dict[str, Any]) -> str:
    # email-validator explica el fallo en inglés; al usuario le basta saber qué corregir.
    if str(err.get("msg", "")).startswith("value is not a valid email address"):
        return "Escribe un correo electrónico válido."
    template = _PYDANTIC_MESSAGES.get(err.get("type", ""))
    if template is None:
        return str(err.get("msg", "Valor inválido."))
    ctx = dict(err.get("ctx") or {})
    if "error" in ctx:
        ctx["error"] = str(ctx["error"])
    try:
        return template.format(**ctx)
    except (KeyError, IndexError):
        return str(err.get("msg", "Valor inválido."))


def _field_name(loc: tuple[Any, ...]) -> str:
    parts = [str(p) for p in loc if p not in ("body", "query", "path")]
    return ".".join(parts) or "body"


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def _domain(_: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(error_body(exc.code, exc.message, exc.details), exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        details = [
            {"field": _field_name(tuple(e.get("loc", ()))), "message": _translate(e)}
            for e in exc.errors()
        ]
        return JSONResponse(
            error_body("validation_error", "Revisa los campos marcados.", details), 422
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        if exc.status_code == 404:
            return JSONResponse(error_body("not_found", "Ruta no encontrada."), 404)
        if exc.status_code == 405:
            return JSONResponse(error_body("method_not_allowed", "Método no permitido."), 405)
        return JSONResponse(error_body("http_error", str(exc.detail)), exc.status_code)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Error no controlado en %s %s", request.method, request.url.path)
        return JSONResponse(
            error_body("internal_error", "Ocurrió un error inesperado. Inténtalo de nuevo."), 500
        )
