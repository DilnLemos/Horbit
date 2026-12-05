# Informe del Blind Validator (Agente 8)

Fecha de la validación: 2026-12-02 · Entorno: API de desarrollo `127.0.0.1:8000`, frontend de desarrollo `127.0.0.1:4321`, PostgreSQL local (`horbit-db-1`) y Mailpit (`:8025`).

Método: no se usó `PROJECT_STATUS.md`, mensajes de commit ni las secciones «Resolución» como prueba. Cada criterio se comprobó ejecutando peticiones reales (Python/`requests`, con dos y más cuentas `validator-*@example.com` creadas para la ocasión), consultas SQL de solo lectura/preparación sobre mis propios datos, `pdftotext`/`pdfinfo` sobre los PDF generados y scripts propios de Playwright (Chromium, 375/768/1280/1920 px, `es-CO`, `America/Bogota`). Los valores esperados se calcularon a mano antes de comparar. Los scripts desechables están en el scratchpad (`.../scratchpad/validator/`); no se modificó ningún archivo del repositorio salvo este informe.

## 1. Resumen y veredicto global

**Veredicto: APTO con observaciones menores.** De los 80 criterios AC-… de las nueve especificaciones, **80 CUMPLEN, 0 NO CUMPLEN, 0 NO VERIFICADOS**. No hallé errores críticos ni altos: los cálculos de dinero y tiempo coinciden con el cálculo manual, la atribución por día de inicio en la zona del usuario funciona (incluido cruce de medianoche y de fin de mes), el cronómetro único y los solapes están garantizados por restricciones de BD (probado con 8 peticiones simultáneas), todas las rutas están protegidas y un segundo usuario recibe 404 en todos los recursos del primero (empresas, actividades, registros, eventos, reportes, PDF, cronómetro). Las tres suites existentes pasan (175 + 57 + 13).

Hallazgos: 0 críticos, 0 altos, 2 medios, 4 bajos (sección 3). Los medios son una debilidad de limitación de intentos que depende del despliegue (cabecera `X-Forwarded-For`) y un 500 con fechas extremas.

## 2. Tabla de criterios

Convenciones: «API» = peticiones directas a `/api/v1` con `requests`; «UI» = Playwright propio contra `:4321`; «BD» = `docker exec horbit-db-1 psql`.

### Autenticación (`auth.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-AUTH-01 | CUMPLE | `POST /auth/register` con correo en mayúsculas mixtas: 201, correo devuelto en minúsculas, `Set-Cookie: horbit_session=…; HttpOnly; Max-Age=2592000; SameSite=lax` | Cookie de 30 días como pide la spec |
| AC-AUTH-02 | CUMPLE | Mismo correo y misma capitalización: 409 `email_taken`; correo en mayúsculas: 409 | |
| AC-AUTH-03 | CUMPLE | BD: `password_hash` = `$argon2id$v=19$m=65536,t=3,p=4$…` (97 caracteres), no contiene la contraseña | |
| AC-AUTH-04 | CUMPLE | Login correcto 200 + cookie. Contraseña errónea y correo inexistente: ambos 401 con cuerpo idéntico («Correo o contraseña incorrectos.») | |
| AC-AUTH-05 | CUMPLE | `GET /auth/me` con cookie: 200 con el correo; sin cookie: 401 `not_authenticated` | |
| AC-AUTH-06 | CUMPLE | Logout 204; reutilizar la cookie anterior en `/auth/me`: 401 | |
| AC-AUTH-07 | CUMPLE | `UPDATE sessions SET expires_at = now() - 1 min` sobre mi sesión; `/auth/me`: 401 | |
| AC-AUTH-08 | CUMPLE | Barrido sobre el OpenAPI: 34 operaciones (todas salvo register, login, forgot, reset y health) sin cookie: 33 devuelven 401; `POST /auth/logout` devuelve 204 | Logout sin sesión es idempotente y no expone datos; no se considera fallo |
| AC-AUTH-09 | CUMPLE | `forgot` con correo existente e inexistente: 202 con cuerpo idéntico; Mailpit: 1 correo para el existente, 0 para el inexistente | El enlace apunta a `/reset-password?token=…` |
| AC-AUTH-10 | CUMPLE | Token del correo: reset 204; las dos sesiones previas dan 401; reutilizar el token: 422; login con la nueva contraseña 200, con la antigua 401 | |
| AC-AUTH-11 | CUMPLE | Token inventado: 422 `invalid_reset_token`; token real con `expires_at` forzado al pasado: 422 | |
| AC-AUTH-12 | CUMPLE | Actual errónea: 422 `invalid_current_password` y `/auth/me` sigue 200; correcta: 204, sesión actual 200 y otra sesión 401; 11 fallos seguidos: 10×422 y el 11.º 429 | |
| AC-AUTH-13 | CUMPLE | 12 logins fallidos mismo correo/IP: 10×401 y luego 429; login correcto desde esa IP también 429; el mismo correo con `X-Forwarded-For` distinto: 200 | Ver hallazgo H-01 sobre el origen de la IP |
| AC-AUTH-14 | CUMPLE | `POST /companies` con `Origin: http://evil.example.com`: 403 `forbidden_origin`; con `Origin: http://127.0.0.1:4321`: 201; sin Origin: 201; login con Origin ajeno: 403 | |
| AC-AUTH-15 | CUMPLE | UI: sin sesión `/app/reports` redirige a `/login?next=%2Fapp%2Freports` (también dashboard, calendario, empresas, configuración, `/app`); tras iniciar sesión la URL final es `/app/reports` | |

### Empresas (`companies.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-COMP-01 | CUMPLE | Usuario con tarifa 50 000: crear solo con nombre → 201, tarifa `50000.00`, moneda COP, color `#7C9CFF` | |
| AC-COMP-02 | CUMPLE | «Alfa SAS» y «ALFA sas» mismo usuario: 409 `company_name_taken`; otro usuario: 201 | |
| AC-COMP-03 | CUMPLE | PATCH de nombre, NIT, correo, descripción y color: 200; `updated_at` pasó de `…:48.767Z` a `…:49.911Z` | El color solo admite los 8 de la paleta (otro valor: 422) |
| AC-COMP-04 | CUMPLE | Archivar → `archived`, ausente de `GET /companies`, presente con `?status=archived`; restaurar → `active` y reaparece | |
| AC-COMP-05 | CUMPLE | Empresa archivada: crear tarea, crear registro, iniciar cronómetro con tarea y con tarea nueva: los cuatro 422 `company_archived` | |
| AC-COMP-06 | CUMPLE | DELETE sin `confirm`: 422; `confirm=mal`: 422; correcto: 204; después GET empresa 404, GET tarea 404, 0 filas en `time_entries` para esa tarea (BD) | |
| AC-COMP-07 | CUMPLE | Usuario B sobre empresa de A: GET, PATCH, archive, restore y DELETE → 404 todos; los datos de A quedaron intactos | |
| AC-COMP-08 | CUMPLE | Registro de 1 h a 50 000; empresa pasada a 80 000: el registro sigue con tarifa `50000.00` e importe 50 000 | |
| AC-COMP-09 | CUMPLE | Sembré 2 h en el mes en curso + 1 h del mes anterior + 3 tareas (una completada, una cancelada): `stats` = `{tasks_count:3, open_tasks_count:1, month_seconds:7200, month_amount:"100000"}` | Coincide con 2 h × 50 000 |
| AC-COMP-10 | CUMPLE | UI: «Nueva empresa» → «Cliente UI SAS», tarifa 50000 → recargar: aparece en la lista con $ 50.000 | |
| AC-COMP-11 | CUMPLE | Cambiar moneda a USD con registros: 409 `currency_locked`; empresa sin registros a EUR: 200 | |

### Actividades (`tasks.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-TASK-01 | CUMPLE | Crear con empresa propia: 201, `status: pending`, `effective_hourly_rate: 50000.00` | |
| AC-TASK-02 | CUMPLE | Crear tarea en empresa de otro usuario: 404 `not_found` | |
| AC-TASK-03 | CUMPLE | `initial_entry` válido (2 h, empresa a 80 000): 201, `entries_count 1`, `amount 160000`; `initial_entry` con fin anterior al inicio: 422 y la tarea no existe en el listado | |
| AC-TASK-04 | CUMPLE | `delivered` fija `delivered_at`; `in_progress` lo deja en `null`; `completed` fija `completed_at`; `pending` lo limpia | |
| AC-TASK-05 | CUMPLE | Tarea con 1 h facturable + 2 h no facturable + (antes) cronómetro en curso: `tracked_seconds 3600`, `amount` = importe de la hora facturable; el cronómetro en curso no suma | |
| AC-TASK-06 | CUMPLE | Tarea con dos registros de 1 h (50 000 y 90 000): PATCH `hourly_rate=100000` sin flag → `amount 140000`; con `apply_rate_to_entries:true` → `200000` | |
| AC-TASK-07 | CUMPLE | Filtros: por empresa 3 de 3; `status=completed&status=delivered` 2 de 2; `q=zeta` (minúsculas) 1 de 1; empresa + dos estados 2 de 2 | |
| AC-TASK-08 | CUMPLE | DELETE → 204; `GET /time-entries?task_id=` vacío; 0 filas en BD | |
| AC-TASK-09 | CUMPLE | Tarea cancelada: registro manual 422 `task_cancelled`; cronómetro 422 `task_cancelled`. Cancelar una tarea con registros los excluye del reporte (80 000 → 0 registros) y del dashboard | |
| AC-TASK-10 | CUMPLE | UI: «Nueva actividad» con «Registrar ya las horas» 01:00–02:30 → tras recargar: «1 h 30 min», «$ 75.000» y detalle `02/12/2026 01:00 – 02:30 1:30:00 $ 75.000` | |

### Tiempo y cronómetro (`time-tracking.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-TIME-01 | CUMPLE | 1 h 30 a 50 000 → 5400 s, 75 000; 20 min a 50 000 → 1200 s, **16 667**; 1 s a 36 000 → 10; USD 20 min a 30 → 10,00; quote 20 min a 80 000 → 26 667 | Coinciden con los ejemplos de la spec calculados a mano |
| AC-TIME-02 | CUMPLE | 22:00→02:00 (Bogotá, 15→16 nov): 14 400 s; reporte del 15-nov cuenta 1 registro de 14 400 s y el del 16-nov 0 | Atribuido al día de inicio |
| AC-TIME-03 | CUMPLE | Fin = inicio y fin < inicio: 422 `invalid_time_range`; 30 h y 24 h + 1 s: 422 `entry_too_long`; 24 h exactas: 201; inicio futuro: 422 `entry_in_future`; fin = ahora + 4 min: 201; fin = ahora + 6 min: 422 | Tolerancia de 5 min como en la spec |
| AC-TIME-04 | CUMPLE | Solape interno y de borde: 409 `time_overlap`; registro adyacente: 201; 8 POST idénticos simultáneos → `[201, 409×7]`; la BD tiene `ex_time_entries_no_overlap` (EXCLUDE gist) | |
| AC-TIME-05 | CUMPLE | Iniciar: 201; segundo inicio (con tarea o con empresa+título): 409 `timer_already_running`; `GET /timer` devuelve el mismo id y `server_time`; la tarea pasó de `pending` a `in_progress`. 8 inicios concurrentes → `[201, 409×7]`, 1 fila abierta en BD (índice único parcial) | |
| AC-TIME-06 | CUMPLE | Cronómetro con inicio 2 h 20 min atrás: 8399 s e importe 116 653 (= 8399 × 50 000 / 3600 redondeado); con `ended_at` corregido a +1 h 30 min: 5400 s, 75 000. Corrección anterior al inicio, en el futuro o de > 24 h: 422. Parar un cronómetro de 30 h sin corrección: 422 `entry_too_long` y sigue en marcha; con corrección válida: 200 | |
| AC-TIME-07 | CUMPLE | Discard: 204; `GET /timer` → `entry:null`; el registro no aparece en `/time-entries`; parar sin cronómetro: 404 | |
| AC-TIME-08 | CUMPLE | Con cronómetro activo: reporte de hoy 0 registros, `kpis.today_seconds 0`, tarea `tracked_seconds 0`/`amount 0`; `dashboard.running` lo devuelve | |
| AC-TIME-09 | CUMPLE | Registro a 50 000; luego empresa → 80 000 y tarea → 90 000: el registro previo conserva 50 000/50 000; uno nuevo toma 90 000 | |
| AC-TIME-10 | CUMPLE | 1 h facturable + 2 h no facturable: tarea `tracked_seconds 3600`, `entries_count 2`; reporte y dashboard 3600 s | |
| AC-TIME-11 | CUMPLE | `task_id` ajeno: crear 404, editar (PATCH) 404, `quote` 404, cronómetro 404 | |
| AC-TIME-12 | CUMPLE | UI: iniciar desde el diálogo → 00:00:02; tras recargar 00:00:07 (sigue corriendo); «Detener y guardar» → «Sin actividad en curso» y registro de 9 s, importe 125 (9 × 50 000 / 3600), `source: timer` | |

### Calendario (`calendar.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-CAL-01 | CUMPLE | Crear 201; fin = inicio y fin < inicio: 422; editar título/fin 200; PATCH con fin anterior 422; eventos planificados solapados: permitidos; DELETE 204 | |
| AC-CAL-02 | CUMPLE | Rango de un día: devuelve el registro de A, el registro que cruza la medianoche desde el día anterior y el evento de A; no devuelve el registro ni el evento de B. Rango de 62 días: 200; 63 días: 422 | |
| AC-CAL-03 | CUMPLE | Con un evento planificado de 1 h en el futuro: horas del mes del dashboard 5400 (sin cambio) y reportes sin cambio | |
| AC-CAL-04 | CUMPLE | `log` de un evento pasado de 2 h: 201, `started_at` igual al planificado, 7200 s, 80 000, `converted_entry_id` enlazado; segunda conversión 409 `already_converted`; evento futuro 422 `entry_in_future` | |
| AC-CAL-05 | CUMPLE | `start_timer` con tarea del evento: 201 y `task` correcta; evento sin tarea con empresa: 201 y se crea una tarea con el título del evento (1 coincidencia) | |
| AC-CAL-06 | CUMPLE | Evento sin tarea ni empresa: `log` y `start_timer` → 422 `task_required` | |
| AC-CAL-07 | CUMPLE | `task_id`/`company_id` ajenos al crear, al editar y en `convert`: 404 en los cinco casos | |
| AC-CAL-08 | CUMPLE | UI: «Planificar bloque» crea «Bloque plan UI»; en la semana 30 nov – 6 dic aparecen «Planificado: Bloque plan UI 09:00 – 10:00» (trazo discontinuo) y «Trabajado: Diseño con horas UI 01:00 – 02:30» (sólido azul); «Semana siguiente» cambia a 7 – 13 dic; vista Mes y «Hoy» funcionan; línea de «ahora» y bloque en curso visibles | |

### Dashboard (`dashboard.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-DASH-01 | CUMPLE | Sembrado (Bogotá): hoy 30 min; mar 1-dic 1 h; lun 30-nov 2 h; dom 29-nov 1 h; además 1 h no facturable, 30 min de tarea cancelada y un evento planificado. Esperado hoy 1800, semana 12 600, mes 5400; obtenido `{1800, 12600, 5400}` | Semana con inicio en lunes |
| AC-DASH-02 | CUMPLE | Por empresa del mes: C1 30 000 y C2 10 000, idénticos a los totales de `/reports` de cada una; total COP 40 000 | |
| AC-DASH-03 | CUMPLE | Totales del mes: 5400 s y 2 registros: excluye planificado, no facturable y tarea cancelada (y el cronómetro en curso, ver AC-TIME-08) | |
| AC-DASH-04 | CUMPLE | `daily` 29-nov a 2-dic: `[3600, 7200, 3600, 1800]`; rango sin datos: 3 entradas con 0 | |
| AC-DASH-05 | CUMPLE | 367 días: 422; `from > to`: 422; 366 días inclusivos (2026-01-01 a 2027-01-01) y 365: 200; fechas fuera de 2000-2100: 422 | |
| AC-DASH-06 | CUMPLE | Usuario nuevo: 200, KPIs en 0, `by_company []`, `upcoming []`, `running null`, `tasks_by_status` todo 0; UI muestra «Empieza en tres pasos» y «$ 0» | |

### Reportes (`reports.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-REP-01 | CUMPLE | Septiembre 2026, empresa de 5 registros válidos y 3 de otras empresa/mes: el reporte devuelve exactamente los 5 (incluye el que empieza 30-sep 23:00 Bogotá y termina el 1-oct) | |
| AC-REP-02 | CUMPLE | Excluye no facturable, tarea cancelada, otra empresa y cronómetro en curso; totales: 24 600 s | |
| AC-REP-03 | CUMPLE | Esperado a mano 75 000 + 16 667 + 160 000 + 30 000 + 100 000 = 381 667; `totals.amount` = Σ `entries` = Σ `tasks` = 381 667 | |
| AC-REP-04 | CUMPLE | Tarea con registros a 50 000 y 80 000: `rates ["50000.00","80000.00"]`, importe 251 667 (75 000 + 16 667 + 160 000) | |
| AC-REP-05 | CUMPLE | Registro 30-nov 23:30 → 01-dic 00:30 (Bogotá): aparece en el reporte de noviembre y no en el de diciembre | |
| AC-REP-06 | CUMPLE | Empresa ajena: 404 (JSON y PDF); `from > to`, > 366 días, fecha inválida y sin parámetros: 422. Una empresa archivada sigue reportable (200) | |
| AC-REP-07 | CUMPLE | UI Reportes (dic 2026): «ACTIVIDADES 1 · HORAS 1 h 30 min · TOTAL $ 75.125» y filas $ 75.000 y $ 125 | Coincide con 75 000 + 125 |

### PDF (`pdf-export.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-PDF-01 | CUMPLE | 200 `application/pdf`, `%PDF-`, `Content-Disposition: attachment; filename="horbit-cuenta-de-cobro-reporte-sas-2026-09-01_2026-09-30.pdf"` | |
| AC-PDF-02 | CUMPLE | `pdftotext`: contiene «Ana Reportes», «Reporte SAS», documento «CC 1.234.567», NIT «900.111.222-3», período «01/09/2026 – 30/09/2026», título «Cuenta de cobro — Soporte de actividades» y el aviso legal completo; hora «23:00 → 01:00 (+1 d)» para el cruce | |
| AC-PDF-03 | CUMPLE | JSON 381 667; PDF «Total a cobrar (COP) $ 381.667» | |
| AC-PDF-04 | CUMPLE | 300 registros (2 250 000 en JSON): PDF de 34 páginas, pies «Página 1 de 34» … «Página 34 de 34» consecutivos, total «2.250.000» presente | |
| AC-PDF-05 | CUMPLE | Mes sin registros: 200, PDF válido con «Sin actividades en el período seleccionado.» y total a cobrar «$0» | El importe se imprime «$0», no «$ 0» como el resto de importes: ver H-05 |
| AC-PDF-06 | CUMPLE | UI: el enlace «Exportar cuenta de cobro PDF» (es un `<a download>`) dispara descarga de `horbit-cuenta-de-cobro-cliente-ui-sas-2026-12-01_2026-12-31.pdf` | Robustez extra: nombres con comillas, `<b>`, `&`, acentos y `\` generan PDF y cabecera válidos |

### Configuración (`settings.spec.md`)

| ID | Resultado | Evidencia | Notas |
|---|---|---|---|
| AC-SET-01 | CUMPLE | PATCH de nombre, documento, tarifa (75000.5 → `75000.50`), moneda USD, zona Europe/Madrid y las tres preferencias: 200; releído con otra sesión: todo persistido | |
| AC-SET-02 | CUMPLE | Zona `Mars/Olympus`, tarifa `-1`, moneda `JPY`: 422; además preferencia `13h`, nombre vacío, nombre de 121 y documento de 41 caracteres: 422 | |
| AC-SET-03 | CUMPLE | Tras cambiar tarifa/moneda del usuario, la empresa existente sigue en 60 000 COP; una empresa nueva hereda 75 000,50 USD | |
| AC-SET-04 | CUMPLE | Mismos registros: dashboard 1-2 dic en Bogotá `[3600, 1800]`; en Asia/Tokyo `[7200, 5400]` (los registros se mueven de día); vuelta a Bogotá restablece | |
| AC-SET-05 | CUMPLE | UI: cambiar nombre a «Nombre Cambiado UI» y «Guardar cambios»; tras recargar la barra lateral muestra «NU · Nombre Cambiado UI» | |

**Totales: 80 CUMPLE · 0 NO CUMPLE · 0 NO VERIFICADO.**

### Comprobaciones transversales adicionales

- **Aislamiento entre usuarios (dos cuentas)**: el usuario B probó contra IDs de A: GET/PATCH/DELETE/archive/restore de empresa; GET/PATCH/DELETE de actividad y mover una tarea propia a una empresa ajena; PATCH/DELETE de registro y crear registro en tarea ajena; PATCH/DELETE/convert de evento planificado; reportes JSON y PDF; cronómetro con tarea/empresa ajena. Resultado: 404 en las 19 operaciones; filtros por id ajeno (`/tasks?company_id=`, `/time-entries?task_id=`/`company_id=`) devuelven listas vacías; ni listados, calendario, dashboard ni `/timer` de B contienen datos de A; los datos de A quedaron intactos.
- **Errores 500 / idioma**: ~35 entradas hostiles (UUID inválido, NaN, `1e400`, texto de 10 000 caracteres, byte nulo, JSON mal formado, límites fuera de rango, rutas inexistentes, método no permitido) devolvieron 422/404/405 con mensajes en español. Únicas excepciones: H-02 (500). No se vieron mensajes en inglés en las pantallas ni en la API.
- **Consola y desbordes (UI)**: en 375, 768, 1280 y 1920 px, recorrí `/`, `/login`, `/register` y las seis pantallas de la app con datos: 0 mensajes de consola `error`/`warning`, 0 `pageerror`, sin desbordamiento horizontal y sin textos en inglés. Única entrada de consola observada: el `401` esperado de `/auth/me` al visitar la app sin sesión. La vista móvil (375 px) usa barra inferior y el dashboard es legible.
- **Cálculos extra**: el PDF imprime «Generado: 02/12/2026 06:04» (hora de Bogotá cuando el servidor marca 11:04 UTC); fechas `dd/mm/aaaa`; importes por registro sumados exactamente al total.

## 3. Hallazgos por severidad

### Crítica
Ninguno.

### Alta
Ninguno.

### Media

**H-01 — La limitación de intentos y de registros se puede saltar con la cabecera `X-Forwarded-For` (depende del despliegue).**
- Pasos: (1) hacer 20 registros desde una IP (`POST /auth/register`); el 21.º devuelve 429. (2) Repetir añadiendo `X-Forwarded-For: 10.x.y.z` distinto cada vez: todos devuelven 201. (3) Bloquear un par correo+IP con 11 logins fallidos (429) y repetir el login con `X-Forwarded-For: 203.0.113.9`: 200.
- Esperado: el cliente no puede elegir la IP contra la que se cuenta el límite. Observado: la IP efectiva es la de `X-Forwarded-For` porque `client_ip()` usa `request.client.host` y uvicorn reescribe `client` con las cabeceras de proxy cuando la petición llega desde 127.0.0.1 (confianza por defecto). En producción detrás de un proxy bien configurado que sobrescribe la cabecera es inocuo; si la API queda expuesta directamente o el proxy no la sobrescribe, un atacante evita el límite de fuerza bruta (AC-AUTH-13, AC-AUTH-12) y el de registros.
- Archivo: `backend/app/modules/auth/deps.py` (`client_ip`), arranque de uvicorn (`--forwarded-allow-ips`/`--proxy-headers`). Recomendación: fijar explícitamente los proxies de confianza en el despliegue y documentarlo; limitar además por correo sin IP.
- Nota: los limitadores son en memoria y por proceso (`backend/app/core/rate_limit.py`); con varios workers el límite efectivo se multiplica. *(Resuelto en L-10: ahora están en PostgreSQL.)*

**H-02 — `POST /time-entries` responde 500 con fechas extremas con desplazamiento horario, y no hay cota inferior de fechas.**
- Pasos: con sesión y una tarea propia, `POST /api/v1/time-entries` con `{"task_id":"<id>","started_at":"0001-01-01T00:00:00+14:00","ended_at":"0001-01-01T01:00:00+14:00"}`.
- Esperado: 422 de validación. Observado: `500 {"error":{"code":"internal_error", …}}`. Con `…Z` en el año 1 la API devuelve 201 (se guarda un registro del año 1, que luego aparece en el listado de registros), aunque `dashboard`/`reports` sí limitan a 2000-2100.
- Impacto: bajo (entrada no realista, solo afecta a la propia cuenta), pero es un 500 evitable. Recomendación: validar `started_at`/`ended_at` entre 2000 y 2100 igual que los rangos de consulta. Endpoint: `POST /api/v1/time-entries` (probablemente también `PATCH` y `planned-events`).

### Baja

**H-03 — Formato de importes distinto del contrato.** `docs/architecture/api-contracts.md` fija `Money` como cadena decimal con dos decimales (`"85000.00"`). Los importes derivados en COP salen sin decimales (`"75000"`, `"0"`, `"16667"`), mientras que las tarifas sí salen con dos (`"50000.00"`). Reproducir: crear un registro de 1 h a 75 000 y leer `amount` en `/time-entries`, `/tasks`, `/reports`, `/dashboard` y `stats.month_amount`. Los cálculos son correctos y la UI los formatea bien; es una discrepancia de contrato (o el contrato debe aclarar «decimales de la moneda»).

**H-04 — Sin página 404 propia.** `frontend/src/pages` no tiene `404.astro`; en desarrollo `/app/foo` y `/app/tasks` muestran el 404 genérico de Astro en inglés («404: Not found / Path: …») y no redirigen a login ni al dashboard. (La ruta correcta de actividades es `/app/activities`.) Conviene añadir una 404 en español en la salida estática.

**H-05 — Formato inconsistente del total en un PDF sin actividades.** `GET /reports/pdf` de un período vacío imprime «Total a cobrar (COP) $0» mientras que con datos imprime «$ 381.667» (con espacio, formato `es-CO`). La spec dice «$ 0». Reproducir: pedir el PDF de un mes sin registros y ejecutar `pdftotext -layout`.

**H-06 — Ruido en consola al visitar la app sin sesión.** El guard hace `GET /auth/me`, cuyo 401 el navegador registra como error de red en la consola antes de redirigir a `/login`. Es el comportamiento diseñado (AC-AUTH-15), pero ensucia la consola; se podría evitar sin sondear cuando no hay cookie de sesión visible (no se puede: la cookie es HttpOnly) o aceptándolo.

## 4. Resultado de las suites

| Suite | Comando | Resultado |
|---|---|---|
| Backend (pytest) | `cd backend && uv run pytest -q` | **175 passed**, 1 warning, 40,7 s |
| Frontend (Vitest) | `cd frontend && npx vitest run` | **57 passed** en 8 archivos, 3,8 s |
| E2E (Playwright) | `cd frontend && npx playwright test` | **13 passed** en 41,8 s (accesibilidad axe de 4 páginas públicas y pantallas con datos, AC-AUTH-15, AC-COMP-10, AC-TASK-10, AC-TIME-12, AC-CAL-08, AC-REP-07, AC-PDF-06, AC-SET-05) |

Cada suite se ejecutó una sola vez y en secuencia. Los AC de interfaz (AUTH-15, COMP-10, TASK-10, TIME-12, CAL-08, REP-07, PDF-06, SET-05) se repitieron además con scripts propios sobre `127.0.0.1:4321`, con resultados coincidentes.

## 5. Limitaciones

- La verificación de «otras IP no bloquean al titular» (AC-AUTH-13) se hizo variando `X-Forwarded-For` (no hay otra IP real disponible en local); de ahí H-01.
- La caducidad de sesión y de token de reset se probó adelantando `expires_at` directamente en mi propia fila de BD, no esperando 30 días / 60 min.
- Solo se probó la API de desarrollo y el servidor de desarrollo de Astro (no una compilación estática de producción), por lo que H-04 se infiere del código fuente y del comportamiento en desarrollo.
- Datos de prueba creados: cuentas `validator-*@example.com` y sus empresas/registros (más 300 registros del test de PDF) permanecen en la base de desarrollo; no se tocó `demo@horbit.co`.

## Resolución (proceso principal, 2026-12-02)

Cada corrección de comportamiento lleva su prueba de regresión. Resultados tras las correcciones: `pytest` 182/182, `ruff` y `mypy --strict` limpios; `vitest` 66/66, `astro check` sin errores, `prettier --check` limpio y Playwright 14/14 (8 criterios de aceptación y 6 auditorías axe).

| Hallazgo | Estado | Corrección |
|---|---|---|
| H-01 | Corregido (despliegue) | La IP la resuelve uvicorn: solo acepta `X-Forwarded-For` de las IP de `--forwarded-allow-ips` (por defecto `127.0.0.1,::1`) y toma el último salto que no es de confianza. Detrás de un proxy que añade o reescribe la cabecera, el cliente no puede elegir su IP. La reproducción funcionó porque el validador conectaba desde `127.0.0.1`, que es de confianza. README, `system-architecture.md` y `security-architecture.md` fijan ahora `--forwarded-allow-ips=<IP del proxy>` y prohíben `'*'`. La prueba `test_forwarded_for_cannot_pick_the_rate_limited_ip` monta el middleware real de uvicorn con esa configuración y comprueba que inventar la cabecera no evita el 429, ni a través del proxy ni conectando directamente; con `'*'` falla. No se añadió un límite por correo sin IP: reabriría el bloqueo de cuentas ajenas que corrigió la auditoría de seguridad (hallazgo 1). **Actualización (despliegue Cloudflare Pages + Render):** la URL de Render es pública, así que confiar en cabeceras de proxy ya no basta. Uvicorn arranca con `--no-proxy-headers` y `ProxySecretMiddleware` (`backend/app/core/middleware.py`) exige `X-Horbit-Proxy-Secret` (`PROXY_SECRET`, obligatorio en producción, comparación con `hmac.compare_digest`) en toda petición salvo `GET /api/live`; sin él responde 403 `forbidden_proxy`. Con el secreto, una `X-Horbit-Client-IP` válida sustituye a la IP de la conexión. Las pruebas `test_backend_rejects_requests_without_the_proxy_secret`, `test_proxy_client_ip_header_picks_the_rate_limited_ip`, `test_spoofed_ip_headers_without_the_secret_are_useless`, `test_invalid_proxy_client_ip_is_ignored` y `test_production_requires_a_long_proxy_secret` sustituyen a la anterior. Los limitadores viven ahora en PostgreSQL (L-10). |
| H-02 | Corregido | `timecalc.normalize_instant`, por donde entran todos los instantes (registros, cronómetro, vista previa y planificación), rechaza con 422 «Usa fechas entre el año 2000 y el 2100.» lo que queda fuera de esos años en UTC, también cuando la conversión desborda. Son los mismos límites que las consultas por período, con el mensaje compartido `DATE_BOUNDS_MESSAGE`. Pruebas: `test_timecalc.py` (5 casos) y `test_hardening.py::test_instants_outside_2000_2100_are_rejected_with_422` (el caso exacto del informe, la variante `Z` y un evento planificado). |
| H-03 | Corregido (contrato) | El ADR-006, `time-tracking.spec.md`, el código y las pruebas ya fijaban importes redondeados a la unidad de la moneda. Solo el ejemplo del contrato discrepaba. `api-contracts.md` distingue ahora tarifas, siempre con dos decimales, de importes, con los decimales de la moneda: COP `"75000"`, USD/EUR `"12.50"`. La interfaz ya formateaba igual ambos casos. |
| H-04 | Corregido | Nueva `frontend/src/pages/404.astro` en español sobre `AuthLayout`: etiqueta «Error 404», «Esta página no existe» y las acciones «Ir a mi panel» y «Volver al inicio». Lleva `noindex` y queda fuera del sitemap. El wireframe está en Figma, página App, «404 — Escritorio 1440». Los estilos `.btn` pasan de la portada a `global.css` para compartirlos. El README indica servir `404.html` con estado 404. Prueba E2E: `/app/no-existe` responde 404, muestra la página y pasa axe. |
| H-05 | Sin cambios | El PDF dibuja literalmente `($ 0) Tj`, con el mismo formato que el resto de importes. `pdftotext -layout` pierde el espacio al extraer una cadena tan corta, y pypdf lo conserva: `test_pdf_empty_period` ya comprueba «$ 0». |
| H-06 | Aceptado | Es el 401 esperado del sondeo de sesión (AC-AUTH-15), y lo registra el navegador, no la aplicación. La cookie es `HttpOnly`, así que el cliente no puede saber si existe sin preguntar. Evitarlo exigiría una cookie visible de pista o cambiar el contrato de `/auth/me`, a cambio de una mejora solo cosmética. |
