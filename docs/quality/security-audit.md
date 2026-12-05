# Auditoría de seguridad del backend de Horbit

Auditor independiente. Alcance: `backend/app` (FastAPI + SQLAlchemy + PostgreSQL). Método: revisión de código y pruebas dinámicas contra una instancia propia (puerto 8100, base `horbit_audit`, ya eliminada). No se confió en la documentación del repositorio.

## Resumen

No se encontró ningún defecto de aislamiento entre usuarios ni de inyección. Los hallazgos confirmados son de severidad Media o inferior:

| # | Severidad | Ubicación | Resumen |
|---|-----------|-----------|---------|
| 1 | Media | `backend/app/modules/auth/service.py:71-72` | Bloqueo de login por correo: un atacante deja fuera a la víctima (DoS de cuenta) |
| 2 | Media | `backend/app/modules/auth/service.py:139-163` | El token de restablecimiento se puede usar varias veces en peticiones concurrentes |
| 3 | Media | `backend/app/modules/auth/service.py:166-173` | `/auth/password/change` sin límite de intentos |
| 4 | Baja | `backend/app/core/schemas.py` y `backend/app/modules/auth/schemas.py` (todos los textos) | El byte NUL en un texto provoca un 500 |
| 5 | Baja | `backend/app/modules/tasks/router.py:24` | `offset` sin tope superior provoca un 500 |
| 6 | Baja | `backend/app/modules/dashboard/service.py:44-47`, `time_entries/service.py:148-156` | Rangos de fechas sin validar provocan 500 o cierre de conexión |
| 7 | Baja | `backend/app/core/config.py:13,21` | Configuración insegura por defecto: `ENVIRONMENT=development` y cookie sin `Secure` |
| 8 | Baja | `backend/app/modules/auth/service.py:86-96` | Las sesiones caducadas y los tokens de restablecimiento no se purgan |
| 9 | Informativa | varios | Enumeración de correos en el registro, límite de tasa en memoria, falta de HSTS y otros |

## Hallazgos CONFIRMADOS (reproducidos)

### 1. Media: bloqueo de cuenta por terceros (DoS) en el login
- Archivo: `backend/app/modules/auth/service.py:71-72`. `login_failures.check(ip, email)` se evalúa antes de verificar la contraseña, y el contador de la clave `email:` se incrementa con cada fallo de cualquier origen.
- Escenario:
  1. Se registra una víctima.
  2. Se hacen 10 logins fallidos con su correo desde 10 IP de origen distintas (`127.0.0.10` a `127.0.0.19`, vía `httpx.HTTPTransport(local_address=...)`).
  3. Se hace un login con la contraseña correcta desde una IP limpia (`127.0.0.99`).
- Respuesta observada: `429 {"error":{"code":"rate_limited",...}}`. La víctima queda bloqueada 15 minutos. El atacante puede repetirlo indefinidamente.
- Recomendación:
  - Limitar por la pareja (correo, IP), o aplicar una espera progresiva por correo en lugar de un bloqueo total.
  - Dejar pasar al dispositivo que ya tiene una sesión o cookie de confianza.
  - Añadir un CAPTCHA tras N fallos.

### 2. Media: el token de restablecimiento no es de un solo uso bajo concurrencia (TOCTOU)
- Archivo: `backend/app/modules/auth/service.py:142-163`. Se lee el registro (`select`), se comprueba `used_at` y se escribe sin bloqueo (`FOR UPDATE`) ni `UPDATE ... WHERE used_at IS NULL`.
- Escenario: se solicita un restablecimiento (el enlace se leyó de Mailpit) y se envían 6 `POST /auth/password/reset` simultáneos con el mismo token y contraseñas distintas.
- Respuesta observada: `[204, 204, 204, 204, 204, 204]`. Las seis peticiones tuvieron éxito. Una petición posterior con el mismo token dio 422, como se espera.
- Impacto: un atacante que obtenga el token (por ejemplo, de un historial de navegación o de un registro) puede competir con el usuario legítimo, y la última escritura gana. Requiere conocer el token.
- Recomendación: marcar el token con una operación atómica, `UPDATE password_reset_tokens SET used_at=now() WHERE token_hash=:h AND used_at IS NULL AND expires_at>now() RETURNING user_id`, y continuar solo si devuelve una fila. Alternativa: `select(...).with_for_update()`.

### 3. Media: `/auth/password/change` permite adivinar la contraseña actual sin límite
- Archivo: `backend/app/modules/auth/service.py:166-173`. No usa ningún `RateLimiter`.
- Escenario: con una sesión robada o abierta, 40 peticiones consecutivas con `current_password` incorrecta.
- Respuesta observada: las 40 devolvieron `422 invalid_current_password`, ninguna `429`. Permite confirmar o adivinar la contraseña por fuerza bruta desde una sesión comprometida, y de ahí cambiarla para tomar la cuenta de forma persistente.
- Recomendación: aplicar un limitador por usuario (y por IP), como se hace en el login, y considerar cerrar la sesión tras N fallos.

### 4. Baja: un byte NUL (`\u0000`) en cualquier texto provoca un error 500
- Archivos: los esquemas de entrada no lo rechazan (`backend/app/core/schemas.py`, `RequestModel`; `backend/app/modules/auth/schemas.py:20`). PostgreSQL no admite NUL en texto.
- Reproducción:
  - `POST /tasks {"title":"a\u0000b"}` devuelve 500 (`psycopg.DataError: PostgreSQL text fields cannot contain NUL`).
  - `POST /auth/register {"full_name":"a\u0000b"}` devuelve 500.
  - `GET /tasks?q=a%00b` devuelve 500.
  - `POST /companies {"name":"a\u0000b"}` provocó además un cierre de conexión (`ReadError`).
- Impacto: no hay fuga de datos (el 500 es genérico), pero genera ruido de errores y trazas completas en el registro. No es un vector de ejecución.
- Recomendación: un validador común que rechace `\x00` (y quizá otros caracteres de control) en `RequestModel` y en los parámetros de consulta (`q`, `confirm`).

### 5. Baja: `offset` sin límite superior provoca un 500
- Archivo: `backend/app/modules/tasks/router.py:24` (`Query(ge=0)` sin `le`).
- Reproducción: `GET /tasks?offset=99999999999999999999` devuelve 500 (`bigint out of range`).
- Recomendación: añadir `le=` (por ejemplo, 1_000_000).

### 6. Baja: rangos de fechas sin validar en `/dashboard` y `/time-entries`
- Archivos: `backend/app/modules/dashboard/service.py:44-47` (sin `validated_range`) y `backend/app/modules/time_entries/service.py:148-156` (solo comprueba el orden).
- Reproducción:
  - `GET /time-entries?from=9999-12-30&to=9999-12-31` devuelve 500 (`OverflowError: date value out of range`).
  - `GET /dashboard?from=9999-12-30&to=9999-12-31` y `GET /dashboard?from=0001-01-01&to=9999-12-31` terminan con la excepción sin manejar (conexión reiniciada) y devuelven 500 o `Connection reset`.
  - `/calendar` y `/reports` sí aplican el tope (62 y 366 días, respuesta 422).
- Impacto: errores 500 por entrada controlada. Un rango de décadas en el dashboard puede, en teoría, generar listas diarias enormes (agotamiento de memoria o CPU, no medido).
- Recomendación: usar `periods.validated_range` en todos los endpoints con rango. Acotar las fechas a un intervalo razonable (por ejemplo, 2000-2100).

### 7. Baja: valores por defecto inseguros en la configuración
- Archivo: `backend/app/core/config.py:13,21`. `environment` por defecto es `"development"` (fail-open) y `cookie_secure` por defecto es `False`, sin ninguna coherencia forzada con `production`.
- Observado: la cookie de sesión se emite como `horbit_session=...; HttpOnly; Max-Age=2592000; Path=/; SameSite=lax`, sin `Secure`. Con `ENVIRONMENT` ausente en un despliegue: `/api/docs` responde 200 y `core/mailer.py:21` escribe el cuerpo completo del correo (con el enlace de restablecimiento) en el registro si no hay SMTP.
- Recomendación: que `is_production` exija `cookie_secure=True` (falla al arrancar), que el valor por defecto sea el más restrictivo, y que no se registre nunca el token. Considerar el prefijo `__Host-` para la cookie.

### 8. Baja: sesiones caducadas y tokens de restablecimiento sin purga
- Archivo: `backend/app/modules/auth/service.py:86-96`. Las sesiones caducadas solo se ignoran (no se borran) y no hay límite de sesiones por usuario ni tarea de limpieza (`grep` solo encuentra `delete(AuthSession)` en logout, reset y cambio de contraseña). `PasswordResetToken` usados o vencidos tampoco se limpian.
- Impacto: crecimiento ilimitado de tablas. `/auth/register` está limitado a 20 por hora por IP, pero el login crea una sesión nueva cada vez.
- Recomendación: tarea periódica o borrado oportunista de filas caducadas, y un tope de sesiones por usuario.

## Preocupaciones teóricas / informativas (no explotadas o de bajo impacto)

- Enumeración de correos en `POST /auth/register`: devuelve `409 email_taken` (confirmado con `e2.upper()`). Es un compromiso habitual de UX. Está acotado a 20 registros por hora y por IP. El login y el olvido de contraseña no revelan nada y sus tiempos son equivalentes (login 0,013 s en ambos casos; olvido 0,021 s frente a 0,014 s, diferencia pequeña pero medible con muchas muestras).
- Limitador en memoria (`backend/app/core/rate_limit.py`). *Actualización (L-10): el limitador vive ahora en PostgreSQL (`rate_limit_hits`): sobrevive a reinicios, se comparte entre procesos, poda las filas caducadas en cada escritura y `hit_and_check` es atómico con un bloqueo consultivo. La IP llega del proxy de Cloudflare autenticado con `PROXY_SECRET` (H-01).*
  - El estado se pierde al reiniciar y no se comparte entre procesos.
  - Las claves `email:` son ilimitadas (un atacante puede inflar el diccionario con correos arbitrarios, sin purga de claves vacías).
  - `check` y `hit` no son atómicos entre sí (se podría exceder ligeramente el máximo con concurrencia).
  - Tras un proxy inverso, `request.client.host` sería la IP del proxy: todos los clientes compartirían el contador. Hoy se ignora `X-Forwarded-For` (verificado, no se puede falsear).
- Contraseñas: solo longitud mínima de 8 (se aceptó `11111111`). No hay comprobación de contraseñas filtradas.
- Zona horaria: `timezone="localtime"` se acepta (está en `available_timezones()`). Inocuo.
- Cabeceras: hay `nosniff`, `X-Frame-Options`, `Referrer-Policy` y `Cache-Control: no-store`. No hay HSTS (debería ponerlo el proxy en producción) ni CSP (irrelevante para una API JSON).
- Los reintentos del 500 sin manejar a veces cierran la conexión (comportamiento de Starlette al relanzar la excepción tras el manejador genérico).
- `UPDATE` de un evento ya convertido no se bloquea (sin impacto de seguridad).

## Verificado y correcto

- **Aislamiento entre usuarios (probado con dos usuarios):** con los identificadores de Bob usados por Alice, todas las operaciones devolvieron 404 o listas vacías y los datos de Bob quedaron intactos:
  - lectura, edición y borrado de actividades, empresas, registros y eventos;
  - creación de una actividad en una empresa ajena y mover una actividad a una empresa ajena;
  - creación, cotización y mover un registro propio a una actividad ajena;
  - cronómetro con `task_id` o `company_id` ajenos;
  - eventos con `task_id` o `company_id` ajenos, y conversión de eventos ajenos o con referencias ajenas;
  - filtros `company_id` y `task_id` ajenos en listados;
  - reporte JSON y PDF de empresa ajena.
  - Se revisó en código que todo `get_owned_*`, listado, estadísticas, dashboard, calendario, comprobación de solapes y cronómetro filtra por `user_id`, y que los joins con `Task` están acotados por `TimeEntry.user_id`. Se responde 404 (no 403) para ocultar la existencia.
- **Autenticación:**
  - Contraseñas con Argon2id.
  - Tokens de sesión de 256 bits; solo se guarda el SHA-256 en la base.
  - Cookie `HttpOnly; SameSite=Lax; Path=/`.
  - El logout invalida el token (401 al reutilizarlo).
  - El restablecimiento y el cambio de contraseña revocan las demás sesiones (confirmado: 401 con la sesión antigua).
  - Un token de restablecimiento usado, de un solo uso en serie, da 422.
  - Hash ficticio contra enumeración por tiempo en el login.
  - La respuesta de `/auth/password/forgot` es idéntica exista o no la cuenta.
  - `X-Forwarded-For` no se usa.
- **CSRF:** el middleware rechaza con 403 los orígenes `http://evil.com`, `null` y `http://localhost:4321.evil.com` (no hay coincidencia por prefijo); acepta el origen permitido. CORS rechaza el preflight de un origen ajeno (400). Un cuerpo `text/plain` da 422. Sin `Origin` se admite, pero la cookie `SameSite=Lax` no viaja en peticiones cruzadas no-GET. Ningún GET modifica datos.
- **Validación de entrada:** `extra="forbid"` (no hay asignación masiva: `PATCH /me` con `email` da 422), longitudes máximas, importes `>= 0` con tope (rechaza negativos, `NaN` e `Infinity`), `Literal` para estados y monedas, UUID validados, cuerpo de 5 MB rechazado por límite de campo.
- **Inyección SQL y LIKE:** todo es ORM parametrizado. La búsqueda `q` escapa `%`, `_` y `\`: con `q=%` solo se halla el título con `%`; con `q=_` y `q=\` no hay coincidencias; `' OR 1=1--` no devuelve nada.
- **PDF (ReportLab):** el texto de usuario (nombre, NIT, correo, título, descripción) se pasa por `escape()`. Con cargas con `<font size=200>`, `<img src=file:///etc/passwd/>`, `<img src=http://...>`, `<para>`, `<![CDATA[`, `&bogus;` y `<onDraw>`, el PDF se genera (200) y el texto aparece literal, sin interpretar y sin acceso a archivos ni red. El nombre del archivo del encabezado se normaliza a `[a-z0-9-]`, sin inyección de cabeceras.
- **Errores:** las respuestas 500 son genéricas (sin traza ni SQL). Las 404 de recurso ajeno e inexistente son idénticas. `/api/docs` se desactiva en producción.
- **Secretos:** `backend/.env` no está versionado (`.gitignore` lo excluye; solo se rastrea `.env.example`). `.env.example` solo trae credenciales de desarrollo local.
- **Operaciones destructivas:** el borrado de una empresa exige escribir el nombre exacto (`confirm`) y se hace en cascada solo sobre datos propios. No se probó una restricción de borrado con cronómetro en marcha; el cierre de la actividad en marcha sí se bloquea (`timer_running`).

## Resolución (proceso principal, 2026-12-02)

Tests de regresión en `backend/tests/integration/test_hardening.py`. Suite completa: 174 tests en verde.

| # | Estado | Corrección |
|---|---|---|
| 1 | Corregido | El login limita 10 fallos por pareja correo+IP y 50 por IP. Un atacante desde otras IP ya no bloquea al titular (test `test_login_failures_from_other_ips_do_not_lock_out_the_owner`). |
| 2 | Corregido | `reset_password` lee el token con `SELECT … FOR UPDATE`: con 4 peticiones simultáneas solo una devuelve 204 (test `test_reset_token_is_single_use_under_concurrency`). |
| 3 | Corregido | `/auth/password/change` limita 10 fallos por usuario en 15 min y responde 429 después. |
| 4 | Corregido | `RequestModel` rechaza cualquier texto con NUL con un 422. El parámetro `q` de `/tasks` también. |
| 5 | Corregido | `offset ≤ 100000`. |
| 6 | Corregido | Fechas de consulta limitadas a 2000–2100 en dashboard, calendario, reportes y registros (`periods.validate_date_bounds`). El dashboard ya limitaba el período a 366 días. |
| 7 | Corregido | Por defecto `ENVIRONMENT=production` y `COOKIE_SECURE=true`; el desarrollo local los fija en `.env`. HSTS se activa en producción. |
| 8 | Parcial | Cada login borra las sesiones caducadas del usuario. Los tokens de restablecimiento ya se reemplazan en cada solicitud (uno por usuario). No hay tope de sesiones activas por usuario. |
| Informativas | Aceptadas | El registro responde 409 ante un correo existente: es la experiencia esperada y está mitigado por el límite de registros. El limitador era en memoria; desde L-10 está en PostgreSQL. Contraseña mínima de 8 caracteres (NIST 800-63B). |
