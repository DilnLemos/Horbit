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
| H-7 | Resuelto | PDF con Geist TTF incrustada (F1-01). Antes: la cabecera recorta los textos largos con «…» (`_fit`). Con Geist se dibujan acentos, `€` y `→`; los emoji salen como recuadro sin romper el PDF. |
| H-8 | Sin cambios | La zona se valida al guardarla (`is_valid_timezone`), así que el respaldo solo cubre datos corruptos. |
| H-9 | Corregido | `get_db` hace `rollback()` explícito ante cualquier excepción. |


---

# Revisión de código independiente — Frontend Horbit

Revisor: Agente 7 (Code Reviewer), 2026-12-02. Revisión de solo lectura: no se modificó ningún archivo de código.

## Alcance y verificaciones ejecutadas

**Revisado (lectura completa):** `frontend/src/app/**` (cliente HTTP, hooks de TanStack Query, `session.tsx`, `lib/*`, cronómetro, entradas, actividades, empresas, calendario, dashboard, reportes, ajustes, `ui/*`), `src/components/auth/AuthForm.tsx`, `src/layouts/*`, `src/pages/*` (incluida la landing y `[...section].astro`), `src/scripts/landing.ts`, `src/components/landing/DayDial.astro` (animación/reduced-motion), y las pruebas `e2e/*.spec.ts`, `src/**/*.test.ts(x)`. El contrato se contrastó con `backend/app/modules/{time_entries,tasks,companies,planning,dashboard,reports}` y `backend/app/core/errors.py` y `domain/timecalc.py`.

**Ejecutado:**
- `npx astro check`: 0 errores, 0 advertencias, 1 pista (en `invalidateWork`, `hooks.ts:35`).
- `npx vitest run`: 8 archivos, 57 pruebas, todas en verde.
- `npx prettier --check src e2e`: **falla** en `src/styles/global.css` (formato). El resto pasa.
- Prueba desechable (creada y borrada, sin dejar rastro en el repo) para confirmar F-4 con `renderHook` y temporizadores simulados.
- No se ejecutó Playwright ni se levantaron servidores, según lo acordado.

## Veredicto: APROBADO CON CAMBIOS

La arquitectura respeta las reglas clave: ningún importe de dinero se calcula en el cliente (no hay aritmética sobre importes; la vista previa usa `POST /time-entries/quote`), las fechas se manejan como texto `AAAA-MM-DD` con aritmética en UTC y los instantes se convierten con `Intl` en la zona del usuario, el parámetro `next` está acotado a rutas `/app`, no hay `dangerouslySetInnerHTML` ni `target=_blank`, y los tipos del cliente coinciden con los esquemas reales del backend. No hay hallazgos de severidad Alta (ni fallos de seguridad). Los cambios exigidos son: F-1 (editar un registro reescribe silenciosamente su hora exacta), F-2 (hora de fin igual a la de inicio crea un registro de 24 h) y F-3 (bucle de re-render permanente en el diálogo de registro). El resto son mejoras menores.

## Hallazgos

### Severidad Media

**F-1 — Editar un registro (aunque solo sea la nota) trunca sus segundos y fija su tarifa** — CONFIRMADO
- `frontend/src/app/features/entries/EntryDialog.tsx:58-66` y `:108-131`, `lib/interval.ts:8-21`.
- Defecto: el formulario de edición precarga `start`/`end` como `HH:MM` (`localTime`) y al guardar siempre reenvía `started_at`/`ended_at` reconstruidos con `wallInterval`, que pone segundos en 0; además reenvía `hourly_rate` (precargado desde `entry.hourly_rate`) aunque el usuario no lo haya tocado. El backend (`time_entries/service.py:update_entry`) aplica `started_at`/`ended_at` y recalcula duración e importe siempre que vienen en el cuerpo. Los registros creados con el cronómetro sí tienen segundos (`core/clock.py` solo recorta microsegundos).
- Escenario: cronómetro de 10:00:37 a 11:30:12 (1 h 29 min 35 s). El usuario abre «Editar registro» desde el detalle de la actividad, corrige solo la nota y guarda: el registro pasa a 10:00:00–11:30:00 (1 h 30 min), cambian `duration_seconds` y `amount` sin que el usuario lo haya pedido. En zonas con horario de verano, un registro en la hora repetida (segunda ocurrencia) se desplaza una hora, porque `toInstant` elige siempre la primera.
- Corrección: enviar solo los campos modificados (`formState.dirtyFields`); si `date/start/end` no cambiaron, omitir `started_at`/`ended_at`; omitir `hourly_rate` si no cambió. Añadir una prueba que edite solo `notes` y compruebe que el cuerpo PATCH no lleva instantes.

**F-2 — Hora de fin igual a la de inicio crea un registro de 24 horas** — CONFIRMADO
- `frontend/src/app/lib/interval.ts:15` (`end <= start`); usado en `EntryDialog.tsx`, `TaskDialog.tsx:94` y `PlannedDialog.tsx`.
- Defecto: `end <= start` trata el empate como «cruza la medianoche». El backend admite hasta 24 h inclusive (`domain/timecalc.py`: solo rechaza `> 24 h`), de modo que 09:00–09:00 se acepta como un registro de exactamente 24 h (a 90.000/h, $ 2.160.000) si ese intervalo ya transcurrió. El único aviso es la nota «Termina el día siguiente.».
- Escenario: el usuario teclea mal la hora final repitiendo la de inicio; la vista previa muestra 24 h e importe enorme, y un clic en «Registrar» lo guarda. En actividades nuevas con «Registrar ya las horas» el empate se acepta igual.
- Corrección: tratar `end === start` como error de campo («La hora de fin debe ser distinta de la de inicio»); reservar el cruce de medianoche para `end < start`.

**F-3 — El diálogo «Registrar horas» recibe un bucle de re-render cada 350 ms** — CONFIRMADO (prueba desechable)
- `frontend/src/app/features/entries/EntryDialog.tsx:96-106` con `lib/useDebounced.ts`.
- Defecto: `useDebounced(valor)` recibe un objeto literal nuevo en cada render. Tras el primer cambio de un campo, el temporizador dispara `setDebounced(objetoNuevo)` (identidad distinta), eso re-renderiza, se crea otro literal, el efecto reprograma otro temporizador, etc. La prueba con `renderHook` y temporizadores simulados mostró más de 5 renders extra en 10 ticks de 350 ms.
- Escenario: con el diálogo abierto y una actividad e intervalo válidos, todo el formulario (react-hook-form + `useWatch`) se re-renderiza indefinidamente cada ~350 ms: consumo de CPU/batería evitable y riesgo de parpadeos de foco/lector de pantalla en el bloque `aria-live` de la vista previa.
- Corrección: memorizar el cuerpo (`useMemo`) con dependencias primitivas, o depurar solo una clave estable (p. ej. `JSON.stringify`/cadena), o comparar con igualdad estructural dentro de `useDebounced`.

**F-4 — Pulsar el fondo cierra el diálogo al terminar de seleccionar texto fuera de él (pérdida de datos del formulario)** — PLAUSIBLE
- `frontend/src/app/ui/Dialog.tsx:53-55`.
- Defecto: `onClick` cierra si `e.target === ref.current`. Un arrastre que empieza dentro de un `input`/`textarea` y termina sobre el fondo genera un `click` cuyo objetivo es el ancestro común (el `<dialog>`), por lo que se cierra sin confirmación y sin guardar. Ningún formulario protege cambios sin guardar.
- Corrección: cerrar solo si `mousedown` y `mouseup` ocurrieron ambos sobre el fondo (guardar el objetivo en `onPointerDown`), o pedir confirmación si el formulario está sucio.

### Severidad Baja

**F-5 — Los selectores de actividad se cortan en 200 elementos sin avisar** — CONFIRMADO
- `EntryDialog.tsx:53`, `TimerProvider.tsx:120`, `PlannedDialog.tsx:47`, `PlannedDetail.tsx:28` (`useTasks({ limit: 200 })`); el backend ordena por `updated_at desc` (`tasks/service.py:64`).
- Escenario: con más de 200 actividades (o más de 200 pendientes/en curso), las más antiguas no aparecen al registrar horas, iniciar el cronómetro o planificar. En `EntryDialog`, `selectable` solo conserva `defaults.taskId` si venía en esa página, así que «Registrar horas» desde el detalle de una actividad antigua deja el selector sin opción válida.
- Corrección: añadir `defaults.taskId`/`entry.task` fuera de la lista (consultar `useTask`), o un selector con búsqueda (`q`) paginado. Lo mismo, con 500 registros, en `TaskDetail` (`useEntries({ limit: 500 })`): si hay más, se omiten sin avisar.

**F-6 — La vista previa de importe puede mostrar un valor caducado hasta 60 s** — CONFIRMADO
- `api/hooks.ts:251-258` y `:36` (la lista de `invalidateWork` no incluye `'quote'`; `staleTime: 60_000`).
- Escenario: el usuario cambia la tarifa de una actividad (o de la empresa) y enseguida abre «Registrar horas» con la misma actividad e intervalo que cotizó hace menos de un minuto: la vista previa muestra el importe anterior, distinto del que calculará el backend al guardar. Además, al cambiar de cotización el dato anterior desaparece (sin `placeholderData`) y el recuadro parpadea al texto «Completa actividad…».
- Corrección: añadir `'quote'` a `invalidateWork` (o `staleTime: 0`) y `placeholderData: keepPreviousData`.

**F-7 — «¿A qué hora terminaste?» propone una fecha/hora de fin anterior al inicio** — CONFIRMADO
- `TimerProvider.tsx:259-260`.
- Defecto: la fecha inicial es la del inicio, pero la hora es la del inicio más 8 h calculada aparte. Si el cronómetro empezó después de las 16:00 locales, la hora sobrepasa la medianoche y el valor por defecto (misma fecha, hora ya del día siguiente) queda antes del inicio; el backend lo rechaza (`invalid_time_range`).
- Corrección: derivar fecha y hora del mismo instante (`start + 8 h`) con `localDate`/`localTime`.

**F-8 — «Registrar ya las horas» descarta las horas en silencio si la fecha está vacía** — CONFIRMADO
- `TaskDialog.tsx:30-33` (el esquema solo exige inicio/fin) y `:94-95` (`if (iv) body.initial_entry = …`).
- Escenario: el usuario borra la fecha del campo (los `input type=date` lo permiten), `wallInterval` devuelve `null`, la actividad se crea sin registro y aparece «Actividad creada.» como si todo hubiera ido bien.
- Corrección: exigir `log_date` en `superRefine` cuando `log_now` es verdadero.

**F-9 — El cronómetro re-renderiza cada segundo a todos los consumidores del contexto** — CONFIRMADO
- `features/timer/TimerProvider.tsx:68-89`.
- Defecto: `elapsed` (cambia cada segundo) va dentro del mismo valor de contexto que las acciones; además `startMutation` y `stopMutation` (objetos nuevos en cada render) están en las dependencias de `useMemo`/`useCallback`, que por eso nunca memoizan. Mientras corre un cronómetro, `DashboardPage` (barras, franja de efemérides), `ActivitiesPage`, `TaskBody`, `PlannedDetail` y `AppShell`, que solo necesitan `openStart`/`running`, se re-renderizan cada segundo.
- Corrección: separar un contexto estable (`running`, acciones, con `mutate`/`mutateAsync` que sí son estables) de un contexto o hook de `elapsed` que solo usen `TimerBlock`/`MobileTimerBar`/`TimerScreen`.

**F-10 — «Ingresos del período» sin datos muestra siempre `$ 0` en COP** — CONFIRMADO
- `DashboardPage.tsx:196` (`formatMoney('0', 'COP')`).
- Escenario: un usuario con moneda USD o EUR y sin horas ve «$ 0» en pesos. Debe usar `user.currency` (`usePrefs().currency`).

**F-11 — Reportes: si falla la carga de empresas, la pantalla queda en un esqueleto indefinido** — CONFIRMADO
- `ReportsPage.tsx:24-27, 79-89`.
- Defecto: `companies.isError` no se trata; `companyId` queda en `null`, el reporte nunca se habilita y `!report.data` muestra `Skeleton` para siempre, sin mensaje ni reintento.
- Corrección: mostrar `ErrorState` con `companies.refetch` cuando `companies.isError`.

**F-12 — Parámetros de URL sin validar producen errores genéricos o pantallas engañosas** — CONFIRMADO
- `ActivitiesPage.tsx:27` y `:161-179`, `ReportsPage.tsx:22-23`, `DashboardPage.tsx:32-33`, `CompaniesPage.tsx:25`.
- Escenarios: `?page=99` sobre un listado sin filtros muestra «Aún no tienes actividades» (cuando solo se pasó de página) sin forma de volver; `?page=1.5` envía un `offset` no entero (422); `?from=abc`, `?status=x` envían valores que el backend rechaza y se ve «Revisa los campos marcados.».
- Corrección: validar y normalizar (`Number.isInteger`, regex de fecha, lista de estados) y, en paginación, corregir `page` al máximo disponible o mostrar un vacío específico.

**F-13 — `TaskSelect` agrupa por `company.id` pero usa el nombre como `key`** — CONFIRMADO
- `features/tasks/TaskSelect.tsx:14, 23`.
- Escenario: dos empresas con el mismo nombre (el backend no impide nombres repetidos) generan claves duplicadas de React y dos grupos indistinguibles en el selector. Usar `key={company.id}`.

**F-14 — Avisos (toasts): doble anuncio y descarte temporizado** — PLAUSIBLE
- `ui/Toast.tsx:37, 59-65`.
- Defecto: el contenedor es `aria-live="polite"` y los avisos de error además llevan `role="alert"` (anidados: los lectores pueden anunciarlos dos veces o con prioridad incoherente); los errores desaparecen a los 7 s sin pausa al pasar el ratón/foco (WCAG 2.2.1 y 1.4.13). Los temporizadores tampoco se cancelan al descartar a mano.
- Corrección: dejar `role` en los hijos y quitar `aria-live` del contenedor (o a la inversa); pausar el temporizador en `hover`/`focus`.

**F-15 — Pruebas que no cubren los riesgos principales** — CONFIRMADO
- `src/components/auth/AuthForm.test.tsx`, `e2e/*.spec.ts`, ausencia de pruebas de hooks/cronómetro.
- No hay prueba de edición de registros (habría detectado F-1), ni de que `end === start` se rechace (F-2), ni de `invalidateWork`/estado de caché tras mutaciones, ni de `TimerProvider` (error `entry_too_long`, `no_running_timer`). `safeNext` no se prueba con `/application`, `/app/../..` ni con caracteres de control; `safeNext('/appx')` devuelve la ruta (inocuo, mismo origen, pero lleva a una página inexistente); conviene exigir `raw === '/app' || raw.startsWith('/app/')`. Todas las pruebas E2E corren con `timezoneId: 'America/Bogota'`, que coincide con la zona por defecto del usuario, por lo que **ninguna** detecta una mezcla entre la zona del navegador y la del usuario (la regla central de fechas); basta una prueba con `timezoneId` distinto y usuario en Bogotá. La prueba `AC-SET-05` espera cualquier `PATCH` correcto (`waitForResponse` genérico). Hay que corregir también el formato de `global.css` para que `prettier --check` pase.

## Resumen de lo revisado sin hallazgos

- **Dinero**: no hay `parseFloat`/`Number`/`toFixed` ni aritmética sobre importes en el cliente; `format.ts` solo agrupa y presenta cadenas del backend; reportes, dashboard y tarjetas usan los valores devueltos; la cotización la hace el backend.
- **Zonas y fechas**: `zoned.ts` (conversión pared↔instante por `Intl`, hora inexistente y repetida, aritmética UTC sobre `AAAA-MM-DD`) es correcto y está probado; el calendario, la rejilla y la franja de efemérides usan la zona del usuario (`usePrefs`) y reparten los registros que cruzan la medianoche en dos días.
- **Seguridad**: `safeNext` evita redirección abierta (rutas `/app…` mismo origen, sin `//` ni `\`); sin `dangerouslySetInnerHTML`, sin `innerHTML` en la app; el JSON-LD se serializa desde datos estáticos; sin datos sensibles en `localStorage`/consola; el token de restablecimiento solo se lee de la URL y se envía en el cuerpo; `credentials: same-origin` con protección CSRF por origen del backend.
- **Contrato cliente ↔ API**: campos, nombres de parámetros (`from`/`to`/`status` repetido), códigos de error (`entry_too_long`, `no_running_timer`, `timer_already_running`, `currency_locked`, `currency_mismatch`, `confirmation_mismatch`) y forma `{error:{code,message,details[{field,message}]}}` coinciden con `backend/app` y `core/errors.py`.
- **Caché de TanStack Query**: las mutaciones invalidan `tasks/task/entries/timer/calendar/dashboard/report/companies/company`; `StatusSelect` actualiza la fila en sitio y marca la lista obsoleta sin reordenarla; `useMe` más el efecto de `SessionGate` cubre la caducidad de sesión por 401; la carrera `useQuote` se acota con `signal`.
- **Accesibilidad y movimiento**: `<dialog>` nativo con foco devuelto, `aria-pressed` en los controles segmentados, campos con `aria-invalid`/`aria-describedby`, tablas con `scope`, `role="timer"`, salto al contenido, foco al cambiar de ruta; la pausa de la landing se oculta con `prefers-reduced-motion` y GSAP se registra bajo `matchMedia` (sin animación con movimiento reducido).
- **Landing/SEO**: `noindex` en la app y las cuentas, `robots.txt` y sitemap coherentes, canónica y Open Graph presentes.

## Resolución (proceso principal, 2026-12-02)

Cada corrección de comportamiento lleva su prueba de regresión. La nueva `src/app/features/entries/EntryDialog.test.tsx` cubre F-1, F-2 y F-3. Se verificó que la prueba de F-3 falla al reintroducir el objeto nuevo en cada render. Resultados: `vitest` 66/66, `astro check` sin errores, `prettier --check src` limpio y Playwright 13/13 (8 criterios de aceptación y 5 auditorías axe).

| Hallazgo | Estado | Corrección |
|---|---|---|
| F-1 | Corregido | Al editar, `EntryDialog` envía solo los campos que cambiaron. Si no se tocaron las horas, conserva los instantes exactos del registro, también en la vista previa. La tarifa solo viaja si se cambió. El backend ya trataba el `PATCH` como parcial (`model_fields_set`). |
| F-2 | Corregido | `wallInterval` devuelve `null` si inicio y fin son iguales. Los esquemas de registro, planificación y «Registrar ya las horas» muestran «La hora de fin no puede ser igual a la de inicio.». |
| F-3 | Corregido | El cuerpo de la vista previa se memoriza con dependencias de tipo cadena antes de pasar por el debounce, y el bucle de renders desaparece. |
| F-4 | Corregido | `Dialog` solo se cierra si el clic empieza y termina en el fondo (`pointerdown` y `click`). |
| F-5 | Corregido | Los selectores piden 500 actividades, el máximo de la API. Si la lista queda recortada, se avisa con una opción deshabilitada. El detalle de la actividad indica cuándo muestra solo los 500 registros más recientes. |
| F-6 | Corregido | `invalidateWork` también invalida `quote`. |
| F-7 | Corregido | La propuesta de «¿A qué hora terminaste?» toma la fecha y la hora del mismo instante (inicio + 8 h), así que nunca queda antes del inicio. |
| F-8 | Corregido | Con «Registrar ya las horas» marcado, la fecha es obligatoria. |
| F-9 | Corregido | El tic de cada segundo sale del contexto: `useTimerElapsed()` lo usan solo las vistas del cronómetro. El contexto expone `skewMs`. |
| F-10 | Corregido | Sin datos, «Ingresos del período» muestra el cero en la moneda del usuario. |
| F-11 | Corregido | Reportes muestra `ErrorState`, con reintento, si falla la carga de empresas. |
| F-12 | Corregido | `periodFromParams` valida `from`/`to`: fechas reales y `from ≤ to`; si no, usa el período predeterminado. Tiene pruebas. El estado de empresas se limita a `active`, `archived` y `all`. Si la página de actividades queda fuera de rango, se ofrece «Ir a la primera página». |
| F-13 | Corregido | Los grupos de `TaskSelect` usan como clave el id de la empresa. |
| F-14 | Corregido | Hay dos regiones vivas hermanas, `status` y `alert`, siempre montadas y sin roles anidados. Los errores se quedan hasta que se cierran (WCAG 2.2.1) y los avisos de éxito se van a los 4 s. |
| F-15 | Corregido en parte | Se añadieron pruebas de edición de registros, de inicio igual a fin, del bucle de renders, de `periodFromParams` y de `safeNext`. `safeNext` ya no acepta `/application`, `/appx` ni segmentos `..`, y `global.css` quedó formateado. Siguen pendientes las pruebas de `TimerProvider` y de cachés, y un E2E con una zona del navegador distinta a la del usuario. Quedan anotadas en `PROJECT_STATUS.md`. |
