# Arquitectura de seguridad

## Modelo de amenazas (resumen)

| Amenaza | Mitigación |
|---|---|
| Robo de contraseñas en BD | Argon2id (`argon2-cffi`, parámetros por defecto RFC 9106 bajo consumo); nunca texto plano ni logs |
| Robo de sesión por XSS | Cookie `HttpOnly`; React escapa por defecto; sin `dangerouslySetInnerHTML`; CSP en el proxy de producción |
| Robo de token en BD | Se guarda `sha256(token)`; el token en claro solo existe en la cookie |
| CSRF | `SameSite=Lax`, verificación de `Origin` en POST/PUT/PATCH/DELETE, cuerpos solo JSON (un formulario cruzado no puede enviar `application/json` sin *preflight*) |
| IDOR / acceso a datos ajenos | Cada consulta filtra por `user_id` de la sesión; `get_owned_or_404`; referencias cruzadas (p. ej. `task_id` en un registro) también se verifican contra el usuario |
| Enumeración de cuentas | "Olvidé mi contraseña" responde siempre igual; login con mensaje genérico; tiempo similar (hash ficticio si el usuario no existe) |
| Fuerza bruta | Límite en memoria: 10 intentos / 15 min por IP y por correo en login, forgot y reset. Producción con varios procesos → usar almacén compartido (documentado) |
| Inyección SQL | Solo SQLAlchemy con parámetros enlazados |
| Validación de entrada | Pydantic con longitudes máximas, enums, rangos numéricos, zona IANA válida; `extra="forbid"` en cuerpos |
| Manipulación de identificadores | UUID no secuenciales + verificación de propiedad (404) |
| Operaciones destructivas | Borrar empresa exige `?confirm=<nombre>`; la UI pide confirmación en toda eliminación |
| Exposición de errores | Manejador global: errores internos → `500 {"code":"internal_error"}` sin traza; la traza solo en el log |
| Secretos | Solo variables de entorno (`.env` ignorado por git, `.env.example` sin valores reales) |
| Cabeceras | `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY` en la API |
| Restablecimiento de contraseña | Token de 256 bits, hash en BD, un solo uso, 60 min, invalida tokens anteriores y todas las sesiones |

## Sesiones

- Creación: login/registro/reset → `secrets.token_urlsafe(32)`.
- Cookie: `horbit_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=30 días`, `Secure` si `COOKIE_SECURE=true`.
- Validación: búsqueda por hash + `expires_at > now()`. `last_seen_at` se actualiza como máximo una vez por hora.
- Cierre: borra la fila y la cookie. Cambio de contraseña: borra las demás sesiones del usuario.

## Autorización

Recurso único de autorización: el usuario dueño. No hay roles en el MVP. Toda tabla de negocio tiene `user_id` y ningún endpoint acepta `user_id` en la entrada.

## Configuración por entorno

| Variable | Producción |
|---|---|
| `DATABASE_URL` | credenciales reales, nunca en el repositorio |
| `COOKIE_SECURE` | `true` |
| `ALLOWED_ORIGINS` | dominio público exacto |
| `ENVIRONMENT` | `production` (oculta `/api/docs`) |
| `SMTP_*` | proveedor real |

## Pruebas de seguridad

Ver `tests/integration/test_security.py`: acceso sin sesión, acceso cruzado entre usuarios a cada recurso (lectura, edición, borrado), referencias cruzadas en cuerpos, `Origin` no permitido, sesión expirada/revocada, reutilización de token de reset.
