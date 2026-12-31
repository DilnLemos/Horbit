# Arquitectura de seguridad

## Modelo de amenazas (resumen)

| Amenaza | Mitigación |
|---|---|
| Robo de contraseñas en BD | Argon2id (`argon2-cffi`, parámetros por defecto RFC 9106 bajo consumo); nunca texto plano ni logs |
| Robo de sesión por XSS | Cookie `HttpOnly`; React escapa por defecto; sin `dangerouslySetInnerHTML`; CSP en el proxy de producción |
| Robo de token en BD | Se guarda `sha256(token)`; el token en claro solo existe en la cookie |
| CSRF | `SameSite=Lax`, verificación de `Origin` en POST/PUT/PATCH/DELETE, cuerpos solo JSON (un formulario cruzado no puede enviar `application/json` sin *preflight*) |
| IDOR / acceso a datos ajenos | Cada consulta filtra por `user_id` de la sesión; `get_owned_or_404`; referencias cruzadas (p. ej. `task_id` en un registro) también se verifican contra el usuario |
| Enlace temporal del reporte (ADR-018) | Token de 256 bits en el fragmento de la URL (no llega al servidor al abrir la página); viaja a la API en el cuerpo y en la BD solo queda `sha256`. Vence en 24 h como máximo y se puede revocar. Un único `404 share_unavailable` para inexistente, vencido, revocado o cuenta suspendida. La respuesta declara cada campo (sin documento, correos, NIT, notas ni identificadores). 10 creaciones por cuenta cada 24 horas; abrir no lleva límite. Lista y revocación filtradas por `user_id` |
| Reportes de errores y sugerencias (ADR-021) | Con sesión; destinatario fijo en el servidor e identidad tomada de la sesión. 10 envíos por cuenta y 50 entre todas las cuentas cada 24 horas, para no agotar la cuota de correo. `section` es una lista cerrada (sin filtros ni identificadores de la URL). Nombre y navegador se reducen a una línea, el asunto no lleva texto escrito por la persona y `Reply-To` solo usa el correo de la cuenta (se omite si no es ASCII). El reporte no se guarda ni se publica. En producción, el registro del servidor no recibe el mensaje ni el correo: solo el asunto (tipo y sección) y el tipo de fallo; en desarrollo sin SMTP, el correo completo sale en el log |
| Datos sensibles en mensajes de error | El motor usa `hide_parameters=True`: los parámetros SQL (entre ellos nombres y hashes de token) no llegan a las excepciones, a los logs ni a Sentry |
| Enumeración de cuentas | "Olvidé mi contraseña" responde siempre igual; login con mensaje genérico; tiempo similar (hash ficticio si el usuario no existe) |
| Fuerza bruta | Límite en PostgreSQL (tabla `rate_limit_hits`, sobrevive a reinicios y se comparte entre procesos) por ventana deslizante de 15 min: login 10 fallos por pareja correo+IP (un atacante en otra IP no bloquea al titular) y 50 por IP; olvido 5 por IP/correo; reset 10 por IP; cambio de contraseña 10 fallos por usuario; registro 20 por IP y hora. Cada intento se guarda en su propia transacción (persiste aunque la petición se revierta) y `hit_and_check` toma un bloqueo consultivo por limitador+clave, así que es atómico entre peticiones concurrentes. La IP es la de `X-Horbit-Client-IP`, que solo se acepta si la petición trae el secreto del proxy (`X-Horbit-Proxy-Secret`, comparado en tiempo constante); sin él, el backend responde 403 `forbidden_proxy` (H-01). Uvicorn arranca con `--no-proxy-headers`: `X-Forwarded-For` se ignora |
| Inyección SQL | Solo SQLAlchemy con parámetros enlazados |
| Validación de entrada | Pydantic con longitudes máximas, enums, rangos numéricos, zona IANA válida; `extra="forbid"` en cuerpos; textos con carácter NUL → 422; fechas de consulta entre 2000 y 2100; `offset` ≤ 100 000 |
| Manipulación de identificadores | UUID no secuenciales + verificación de propiedad (404) |
| Operaciones destructivas | Borrar empresa exige `?confirm=<nombre>`; la UI pide confirmación en toda eliminación |
| Exposición de errores | Manejador global: errores internos → `500 {"code":"internal_error"}` sin traza; la traza solo en el log |
| Secretos | Solo variables de entorno (`.env` ignorado por git, `.env.example` sin valores reales) |
| Cabeceras | `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, `Cache-Control: no-store` en la API; `Strict-Transport-Security` en producción |
| Restablecimiento de contraseña | Token de 256 bits, hash en BD, un solo uso (fila bloqueada con `FOR UPDATE`, también ante peticiones simultáneas), 60 min, invalida tokens anteriores y todas las sesiones |
| Verificación del correo | Token de 256 bits, hash en BD (`email_verification_tokens`), un solo uso (`FOR UPDATE`), 24 h; un reenvío invalida los anteriores. Reenvío con sesión, 3 por cuenta y hora; la confirmación no lleva límite (el token no se adivina) y solo depende del token, no revela qué correos existen. No bloquea el uso (ADR-016) |
| Configuración por defecto | Sin variables, `ENVIRONMENT=production` y `COOKIE_SECURE=true`: un despliegue mal configurado falla del lado seguro. El desarrollo local las fija en `.env` |

## Sesiones

- Creación: login/registro/reset → `secrets.token_urlsafe(32)`.
- Cookie: `horbit_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=30 días`, `Secure` salvo `COOKIE_SECURE=false` (solo desarrollo local).
- Limpieza: cada login borra las sesiones caducadas del usuario.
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
| `PROXY_SECRET` | obligatorio, al menos 32 caracteres (sin él la app no arranca); el mismo valor en el proxy de Cloudflare Pages |
| `SENTRY_DSN` | opcional; sin cuerpos, cookies, IPs, variables locales ni trazas de rendimiento |

## Pruebas de seguridad

Ver `tests/integration/test_security.py`: acceso sin sesión, acceso cruzado entre usuarios a cada recurso (lectura, edición, borrado), referencias cruzadas en cuerpos, `Origin` no permitido, sesión expirada/revocada, reutilización de token de reset.
