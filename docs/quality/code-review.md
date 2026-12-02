# Revisión de código independiente — Backend Horbit

Alcance: `backend/app` (FastAPI, SQLAlchemy, Alembic, ReportLab). Fecha de revisión: 2026-12-02.
Verificaciones ejecutadas: `uv run pytest -q` (160 pasan), `uv run mypy app` (sin errores), `uv run ruff check app tests` (sin errores). Se reprodujeron dos hallazgos con scripts desechables.

## Veredicto: RECHAZADO para lanzamiento (condicionado a corregir H-1)

El núcleo de dinero y tiempo es sólido: una única función de redondeo (`billing.entry_amount`, ROUND_HALF_UP una sola vez por registro, totales = suma de importes redondeados), una única definición de "registro facturable" (`queries.billable_condition`) usada por tareas, empresas, dashboard y reportes, intervalos semiabiertos en UTC derivados de la medianoche local (verificado en DST de La Habana, Santiago y Nueva York: día de 23 h correcto), atribución al día de inicio coherente en dashboard, reporte y PDF, y restricciones de BD (exclusión por solape con `tstzrange` y un solo cronómetro por usuario) que cubren las carreras.

Aun así **rechazo** porque H-1 permite cambiar la moneda de una empresa (o mover una actividad/registro a otra empresa) y reinterpretar silenciosamente, en la nueva moneda, todos los importes históricos con la misma cifra de tarifa. Es un error de facturación real con una corrección pequeña. Con H-1 corregido y H-2 resuelto, el resto de hallazgos no bloquea el lanzamiento.

---

## Hallazgos

### H-1 — Cambiar la moneda de una empresa reexpresa todo el histórico sin convertir ni bloquear
- Severidad: **Alta** — CONFIRMADO (traza directa del código)
- Archivos: `app/modules/companies/service.py:105-109` (`update_company`), también `app/modules/tasks/service.py:102-105` (mover actividad a otra empresa) y `app/modules/time_entries/service.py:185-188` (mover registro a otra actividad).
- Defecto: `currency` es editable (`CompanyUpdate.currency`) y `setattr(company, "currency", value)` se aplica sin comprobar si existen registros. El importe de cada registro se calcula siempre en vivo con `task.company.currency` (`models.py:427`, `reports/service.py:50`, `dashboard/service.py:83`), pero `hourly_rate` congelado es solo un número sin moneda.
- Escenario: empresa en COP, 40 h a 50.000 COP/h = 2.000.000 COP ya cobradas. El usuario cambia la moneda a USD: el reporte de ese mismo período pasa a mostrar 2.000.000,00 USD (tarifa "US$ 50.000,00"), y el PDF reimpreso de una cuenta ya emitida cambia de cifras. A la inversa (USD→COP) el importe se cuantiza a 0 decimales y pierde precisión. El mismo efecto ocurre al mover una actividad con registros a una empresa de otra moneda.
- Corrección: bloquear el cambio de moneda cuando la empresa tenga registros (422 `currency_locked`), o guardar la moneda en el registro (`time_entries.currency`) al crearlo y calcular con ella; y rechazar (o exigir confirmación/re-tarificación explícita) el movimiento de actividades/registros entre empresas de distinta moneda. Añadir pruebas.

### H-2 — El PDF muestra la tarifa por hora redondeada con otro modo que el importe
- Severidad: **Media** — CONFIRMADO (reproducido)
- Archivo: `app/modules/reports/formatting.py:13-16` (`money`), usado en `reports/pdf.py:290` y `:306` para tarifas.
- Defecto: `amount.quantize(currency_quantum(currency))` sin `rounding` usa el contexto por defecto (ROUND_HALF_EVEN) y, para COP, descarta los decimales de la tarifa. Los importes ya vienen redondeados, pero las tarifas (2 decimales permitidos por `MoneyIn`) no.
- Escenario: tarifa 50000,50 COP/h, 1 h. Importe correcto 50.001 (half-up). El PDF imprime "Tarifa/h $ 50.000" e "Importe $ 50.001": el documento de soporte no es verificable por el cliente (tarifa × horas ≠ importe). Con 1234,50 muestra 1.234 y con 1235,50 muestra 1.236 (half-even, inconsistente con el resto del sistema).
- Corrección: mostrar tarifas con 2 decimales siempre que tengan fracción (o `ROUND_HALF_UP` y decimales de la tarifa, no de la moneda); reservar el quantum de moneda para importes.

### H-3 — Registrar tiempo manualmente o por conversión "log" no pasa la actividad a `in_progress`
- Severidad: **Baja/Media** — CONFIRMADO (traza)
- Archivos: `app/modules/time_entries/service.py:96-125` (`add_entry`) vs `:253-254` (solo el cronómetro hace `transition`); `app/modules/planning/service.py:160-162`.
- Descripción: la spec (tasks.spec.md línea 11) solo exige el cambio de estado al iniciar cronómetro, así que no es incumplimiento, pero un usuario con 8 h registradas manualmente en una actividad `pending` verá "Pendiente" en `tasks_by_status` del dashboard. Inconsistencia de producto; decidir y documentar en ADR-008.

### H-4 — "Próximos eventos" del dashboard incluye eventos ya convertidos
- Severidad: **Baja** — PLAUSIBLE (spec: "próximos 5 eventos planificados desde ahora")
- Archivo: `app/modules/dashboard/service.py:97-102`.
- Escenario: evento de 14:00-15:00 convertido con "Iniciar cronómetro" a las 14:05; sigue apareciendo como próximo (`ends_at > now`) mientras ya está en curso como trabajo real y ocupa uno de los 5 cupos. Filtrar `converted_entry_id IS NULL` (confirmar con el producto).

### H-5 — Carga de datos sin cota en dashboard y totales de actividades
- Severidad: **Media** (rendimiento) — PLAUSIBLE
- Archivos: `app/modules/dashboard/service.py:61` (carga como objetos ORM todos los registros del período, hasta 366 días, y suma en Python); `app/modules/tasks/service.py:145-158` (`_totals` carga todos los registros de las actividades de la página, `limit` hasta 500); `companies/service.py:165` (mes completo de todas las empresas).
- Escenario: usuario con 15 registros/día durante un año → ~5.500 entidades `TimeEntry` con join de tarea y empresa por cada carga del dashboard; el cálculo se hace en memoria. No hay N+1 (las relaciones son `joined`), pero escala mal.
- Corrección: agregar en SQL (`SUM(EXTRACT(EPOCH ...))` por día/empresa) y calcular el importe por registro solo donde haga falta (el redondeo por registro obliga a traer filas, pero se pueden traer tuplas `(started_at, ended_at, rate, currency)` sin entidades).

### H-6 — Paginación inestable en `/tasks`
- Severidad: **Baja** — PLAUSIBLE
- Archivo: `app/modules/tasks/service.py:64`: orden `updated_at desc, id` con `offset`. Editar una actividad mientras el cliente pagina la mueve al inicio y hace que otra se repita u omita. Aceptable si el contrato lo exige (api-contracts.md línea 114); documentar.

### H-7 — PDF: texto fuera de WinAnsi y nombres largos
- Severidad: **Baja** — PLAUSIBLE
- Archivos: `app/modules/reports/pdf.py` (fuentes Helvetica estándar), cabecera `:162` y `:370`.
- Escenario: nombre de empresa o título de actividad con emoji, "Ł", cirílico o CJK se imprime como cuadros/`?`; un nombre de empresa de 200 caracteres desborda la cabecera (se dibuja con `drawRightString`, sin recorte). Registrar una fuente TTF (p. ej. DejaVu/Noto) y truncar el subtítulo.

### H-8 — Zona horaria inválida se sustituye en silencio por America/Bogota
- Severidad: **Baja** — PLAUSIBLE
- Archivo: `app/domain/periods.py:27-32` (`get_zone`). Si un valor corrupto o retirado de la base de datos llega aquí, los días y reportes se calculan en otra zona sin aviso. Mejor lanzar error/registrar log; la validación de entrada ya existe (`is_valid_timezone`).

### H-9 — Manejo de transacciones y errores (observaciones)
- Severidad: **Baja** — CONFIRMADO como observación, sin fallo reproducible
- `get_db` (`core/db.py:54-56`) no hace rollback explícito; depende del cierre de la sesión (correcto con `autoflush=False`, las excepciones de dominio descartan los cambios pendientes, incluida la actividad creada en `planning.convert` y `start_timer`). Es frágil: cualquier futuro `commit` parcial dentro de un servicio rompería la atomicidad. Recomendable un `try/except: rollback` en el generador.
- `_integrity_error` (`time_entries/service.py:36-44`) relanza `IntegrityError` desconocidos como 500 tras `rollback`; aceptable. `update_task`, `update_event` y `delete_*` no mapean `IntegrityError` (no hay restricciones únicas relevantes allí hoy).
- Convertir el mismo evento dos veces en paralelo responde `time_overlap`/`timer_already_running` en vez de `already_converted` (la restricción de BD protege los datos, el código de error es menos preciso). Baja.

---

## Aspectos revisados sin hallazgos (resumen de evidencia)

- Redondeo: `entry_amount` calcula `tarifa × segundos / 3600` con precisión completa y cuantiza una vez; `sum_amounts` suma importes ya redondeados; reporte, PDF y totales coinciden por construcción (`reports/service.py:59,92`).
- Día/semana/mes: `local_midnight` con huecos de DST (La Habana, Santiago) da 05:00/04:00 UTC correctos; día de 23 h comprobado. Semana domingo/lunes correcta.
- Cruce de medianoche: el registro se atribuye al día de inicio en dashboard (`:82`), reportes y estadísticas de empresa; el PDF añade "(+N d)".
- Exclusión de registros: terminados + facturables + actividad no cancelada en un único predicado (`queries.py:15-21`); cronómetro en curso nunca suma (AC-TIME-08).
- Solapes: comprobación aplicativa más restricción `EXCLUDE ... tstzrange(started_at, COALESCE(ended_at,'infinity'), '[)')`; los registros contiguos están permitidos; el cronómetro abierto bloquea registros que lo crucen (verificado también al editar `started_at` de un registro en curso).
- Cronómetro: `stop` con `ended_at` explícito valida 24 h y futuro; sin `ended_at` da mensajes específicos; `discard` elimina; segundo inicio devuelve 409.
- Conversión de planificado: `log` exige evento terminado y crea un registro con el horario planificado; `converted_entry_id` con `ON DELETE SET NULL` permite reconvertir si se borra el registro.
- Contrato: rutas, parámetros y códigos de error revisados contra `api-contracts.md`; no se encontraron discrepancias de forma. Dinero serializado como string.

## Menores agrupados
- `reports/service.py:57` usa `assert` para un invariante de datos (se elimina con `python -O`); preferir comprobación explícita.
- `update_entry` ejecuta validación completa de intervalo y consulta de solape incluso cuando solo cambian `notes`/`billable`; un registro antiguo con datos heredados inválidos no podría editarse.
- `update_task` permite pasar a `completed`/`delivered` con cronómetro en marcha en esa actividad (solo se bloquea `cancelled`).
- `quote` no comprueba solapes (aceptable para una cotización, pero la UI puede ofrecer un importe de un registro que luego se rechaza).
- Importes de actividades (`tasks/service.py:156-158`) incluyen registros de actividades canceladas, a diferencia de dashboard/reportes (coherente con la spec, que solo excluye en dashboard y reportes; conviene indicarlo en la UI).

## Resolución (proceso principal, 2026-12-02)

Cada corrección lleva su test de regresión en `backend/tests/integration/test_hardening.py` o `backend/tests/unit/test_formatting.py`. Suite completa: 174 tests en verde, `mypy --strict` y `ruff` limpios.

| Hallazgo | Estado | Corrección |
|---|---|---|
| H-1 | Corregido | Cambiar la moneda de una empresa con registros → `409 currency_locked`. Mover una actividad con registros a una empresa con otra moneda → `409 currency_mismatch`. Mover un registro a una actividad con otra moneda → `422 currency_mismatch`. Se eligió bloquear en vez de guardar la moneda por registro: así una empresa nunca mezcla monedas en su cuenta de cobro. |
| H-2 | Corregido | `formatting.money` redondea con `ROUND_HALF_UP`, igual que `billing.entry_amount`. Las tarifas usan el nuevo `formatting.rate`, que conserva los centavos si los hay (`$ 50.000,50`). |
| H-3 | Corregido | Registrar horas o convertir un evento con modo `log` en una actividad `pending` la pasa a `in_progress`, igual que el cronómetro. Spec de tareas actualizada. |
| H-4 | Corregido | Los próximos eventos excluyen `converted_entry_id IS NOT NULL`. |
| H-5 | Aceptado | El volumen por usuario y año, del orden de miles de registros, es manejable. Se vigilará la sustitución por agregados SQL si se miden tiempos altos. |
| H-6 | Sin cambios | El orden ya usa `id` como desempate. Que una actividad editada cambie de página es el comportamiento esperado al ordenar por `updated_at`. |
| H-7 | Parcial | La cabecera recorta los textos largos con «…» (`_fit`). Los caracteres fuera de WinAnsi (emoji) siguen sin soporte con Helvetica: queda como limitación conocida en `PROJECT_STATUS.md`. |
| H-8 | Sin cambios | La zona se valida al guardarla (`is_valid_timezone`), así que el respaldo solo cubre datos corruptos. |
| H-9 | Corregido | `get_db` hace `rollback()` explícito ante cualquier excepción. |
