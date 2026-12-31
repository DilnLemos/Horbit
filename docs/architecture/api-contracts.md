# Contratos de la API — v1

Base: `/api/v1`. JSON UTF-8. Autenticación por cookie `horbit_session` (ver `security-architecture.md`). La documentación interactiva OpenAPI se sirve en `/api/docs` (solo si `ENVIRONMENT != production`).

## Convenciones

- **Dinero**: string decimal, nunca `number`. Las **tarifas** llevan siempre dos decimales (`"85000.00"`). Los **importes** (de registro, de actividad, totales) van redondeados a la unidad de la moneda y se expresan con sus decimales: COP sin decimales (`"75000"`, `"0"`), USD y EUR con dos (`"12.50"`) (ADR-006).
- **Duraciones**: enteros en segundos (`duration_seconds`).
- **Instantes**: ISO 8601 con zona (`2026-03-05T14:00:00-05:00` en la entrada; `…Z` en la salida). El servidor trunca a segundos.
- **Fechas de calendario**: `YYYY-MM-DD`, interpretadas en la zona del usuario. Rangos `from`/`to` **inclusivos**.
- **Atribución**: un registro pertenece al día en que inició, en la zona del usuario (ADR-007).
- **Recurso ajeno o inexistente** → `404`.

### Errores

```json
{ "error": { "code": "validation_error", "message": "Revisa los campos marcados.",
             "details": [ { "field": "ended_at", "message": "Debe ser posterior al inicio." } ] } }
```

| HTTP | `code` típicos |
|---|---|
| 400 | `bad_request` |
| 401 | `not_authenticated`, `invalid_credentials` |
| 403 | `forbidden_origin` |
| 403 | `forbidden_proxy` (petición sin el secreto del proxy cuando `PROXY_SECRET` está configurado) |
| 404 | `not_found`, `no_running_timer`, `share_unavailable` |
| 409 | `conflict`, `email_taken`, `email_already_verified`, `company_name_taken`, `timer_already_running`, `time_overlap`, `timer_running`, `already_converted`, `currency_locked`, `currency_mismatch` |
| 422 | `validation_error`, `invalid_time_range`, `entry_in_future`, `entry_too_long`, `task_cancelled`, `company_archived`, `confirmation_mismatch`, `invalid_current_password`, `invalid_verification_token`, `currency_mismatch`, `task_required` |
| 429 | `rate_limited` |
| 503 | `feedback_not_sent` |

## Tipos

```ts
type Money = string;            // tarifa "85000.00"; importe COP "75000", USD/EUR "12.50"
type Currency = 'COP' | 'USD' | 'EUR';
type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'delivered' | 'cancelled';
type TaskPriority = 'high' | 'medium' | 'low';  // solo en `Task`, no en `TaskRef`; opcional para el cliente (F1-14)

interface User {
  id: string; email: string; full_name: string; document_id: string | null;
  default_hourly_rate: Money; currency: Currency; timezone: string;
  preferences: { time_format: '24h' | '12h'; week_starts_on: 'monday' | 'sunday';
                 calendar_view: 'month' | 'week' | 'day';
                 // Recordatorios (F1-05). Opcionales para el cliente: un backend anterior no los envía.
                 timer_reminder_enabled?: boolean;   // def. true
                 timer_reminder_minutes?: number;    // def. 120; de 30 a 1380
                 timer_chime_enabled?: boolean;      // def. true
                 blocks_reminder_enabled?: boolean;  // def. false
                 blocks_reminder_time?: string };    // "HH:MM" en la zona del usuario; def. "18:00"
  created_at: string;
  email_verified_at?: string | null;  // instante de la verificación del correo; null = sin verificar
}
interface CompanyRef { id: string; name: string; color: string; currency: Currency; status: 'active' | 'archived' }
interface Company extends CompanyRef {
  tax_id: string | null; email: string | null; description: string | null;
  default_hourly_rate: Money; archived_at: string | null; created_at: string; updated_at: string;
  stats: { tasks_count: number; open_tasks_count: number; month_seconds: number; month_amount: Money };
}
interface TaskRef { id: string; title: string; status: TaskStatus }
interface Task extends TaskRef {
  company: CompanyRef; description: string | null;
  hourly_rate: Money | null;          // tarifa propia; null = hereda
  effective_hourly_rate: Money;       // la que se aplicará al próximo registro
  due_date: string | null; completed_at: string | null; delivered_at: string | null;
  tracked_seconds: number;            // suma de registros facturables terminados
  amount: Money;                      // suma de importes redondeados de esos registros
  entries_count: number; is_running: boolean;
  first_started_at: string | null; last_ended_at: string | null;
  created_at: string; updated_at: string;
}
interface TimeEntry {
  id: string; task: TaskRef; company: CompanyRef;
  started_at: string; ended_at: string | null;          // null = en curso
  duration_seconds: number | null; amount: Money | null; // null si está en curso
  hourly_rate: Money; billable: boolean; notes: string | null;
  source: 'manual' | 'timer' | 'planned'; created_at: string; updated_at: string;
}
interface PlannedEvent {
  id: string; title: string; notes: string | null; starts_at: string; ends_at: string;
  company: CompanyRef | null; task: TaskRef | null; converted_entry_id: string | null;
  created_at: string; updated_at: string;
}
```

## Salud
| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/api/live` | `200 {"status":"ok"}` (sonda de vida: no toca la base de datos ni exige el secreto del proxy; también admite HEAD) |
| GET | `/api/health` | `200 {"status":"ok"}` (verifica la base de datos) |

## Autenticación — `/auth`
| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| POST | `/auth/register` | `{email, password, full_name, accept_terms: true}` | `201 User` + cookie · `409 email_taken` · `422 validation_error` (campo `accept_terms`) si falta o no es `true` |
| POST | `/auth/login` | `{email, password}` | `200 User` + cookie · `401 invalid_credentials` · `429` |
| POST | `/auth/logout` | — | `204`, borra cookie y sesión |
| GET | `/auth/me` | — | `200 User` · `401` |
| POST | `/auth/password/forgot` | `{email}` | `202 {message}` (siempre igual) · `429` |
| POST | `/auth/password/reset` | `{token, password}` | `204` · `422 validation_error` si el token es inválido/expirado |
| POST | `/auth/email/verify` | `{token}` (10–200 caracteres) | `204` (público: con o sin sesión; verifica la cuenta del token) · `422 invalid_verification_token` (campo `token`) si es inválido, usado o expirado |
| POST | `/auth/email/resend` | — | `202 {message}` (envía un enlace nuevo e invalida los anteriores) · `401` · `409 email_already_verified` · `429 rate_limited` tras 3 en una hora por cuenta |
| POST | `/auth/password/change` | `{current_password, new_password}` | `204` · `422 invalid_current_password` (no es 401: la sesión sigue siendo válida) · `429` tras 10 fallos en 15 min |

Contraseña: 8–128 caracteres. Nombre: 1–120. Correo válido, normalizado a minúsculas.

`accept_terms` (obligatorio, solo `true`) es la autorización expresa de tratamiento de datos (Ley 1581/2012). Si falta o vale otra cosa:

```json
{"error": {"code": "validation_error", "message": "Revisa los campos marcados.",
  "details": [{"field": "accept_terms", "message": "Debes aceptar la política de tratamiento de datos y los términos para crear tu cuenta."}]}}
```

Verificación del correo (ADR-016): el registro envía un enlace de un solo uso, válido 24 horas, y deja `email_verified_at` en `null`; no bloquea ninguna función. `email_verified_at` es un campo nuevo y opcional de `User`.

El servidor guarda `terms_accepted_at` y `terms_version` (no se exponen en `User`).

## Perfil — `/me`
| PATCH | `/me` | `{full_name?, document_id?, default_hourly_rate?, currency?, timezone?, preferences?}` | `200 User` |
| DELETE | `/me` | `{password}` | `204`, borra la cuenta con todos sus datos y la cookie · `422 invalid_current_password` (campo `password`) · `429` tras 10 fallos en 15 min (cupo compartido con `/auth/password/change`) |
| GET | `/me/export` | — | `200 application/zip` `horbit-datos-AAAA-MM-DD.zip` (fecha en la zona del usuario) con `perfil.csv`, `empresas.csv`, `actividades.csv`, `registros.csv`, `planificados.csv` |

`timezone` debe ser un identificador IANA válido.

`preferences` se guarda de forma parcial: las claves que no se envían no cambian. Un `timer_reminder_minutes` fuera de 30–1380 o un `blocks_reminder_time` que no sea `HH:MM` → `422 validation_error` y no se guarda nada. `perfil.csv` añade al final cinco columnas con los recordatorios.

Exportación: CSV en UTF-8 con BOM (Excel abre bien las tildes), separador coma, encabezados en español. Dinero como decimal con punto (`50000.50`; importes en la unidad de la moneda, como en el resto de la API). Cada instante va en dos columnas: ISO-8601 UTC y la hora local en la zona del usuario (`Inicio (UTC)`, `Inicio (America/Bogota)`). Las referencias llevan id y nombre. Los textos libres que empiezan por `=`, `+`, `-`, `@`, tabulador o retorno de carro llevan un apóstrofo delante para que Excel no los ejecute como fórmula. Nunca incluye el hash de la contraseña ni tokens.

## Empresas — `/companies`
| Método | Ruta | Cuerpo / query | Respuesta |
|---|---|---|---|
| GET | `/companies` | `?status=active\|archived\|all` (def. `active`) | `200 {items: Company[]}` |
| POST | `/companies` | `{name, tax_id?, email?, description?, default_hourly_rate?, currency?, color?}` | `201 Company` (tarifa y moneda por defecto del usuario; color automático) |
| GET | `/companies/{id}` | — | `200 Company` |
| PATCH | `/companies/{id}` | mismos campos, opcionales | `200 Company` · `409 currency_locked` si cambia la moneda y la empresa ya tiene registros |
| POST | `/companies/{id}/archive` | — | `200 Company` |
| POST | `/companies/{id}/restore` | — | `200 Company` |
| DELETE | `/companies/{id}` | `?confirm=<nombre exacto>` | `204` · `422 confirmation_mismatch` |

## Actividades — `/tasks`
| Método | Ruta | Cuerpo / query | Respuesta |
|---|---|---|---|
| GET | `/tasks` | `?company_id&status=a&status=b&q&limit=100&offset=0` | `200 {items: Task[], total}` (orden: ver abajo) |
| POST | `/tasks` | `{company_id, title, description?, status?, priority?, hourly_rate?, due_date?, initial_entry?: {started_at, ended_at, notes?, billable?}}` | `201 Task` (atómico) |
| GET | `/tasks/{id}` | — | `200 Task` |
| PATCH | `/tasks/{id}` | `{title?, description?, status?, priority?, hourly_rate?, due_date?, company_id?, apply_rate_to_entries?}` | `200 Task` · `409 currency_mismatch` si se mueve a una empresa con otra moneda teniendo registros |
| POST | `/tasks/{id}/move` | `{target_id, side: "before"\|"after"}` | `204` · `401` · `404 not_found` si alguna es ajena o no existe · `422 validation_error` si son la misma o alguna está `delivered` o `cancelled` |
| DELETE | `/tasks/{id}` | — | `204` (borra sus registros) |

**Prioridad y orden (F1-14, ADR-019).** Sin `priority` al crear, queda en `medium`; un valor distinto de `high`, `medium` o `low` da 422. La lista sale en el orden de la cuenta (alta, media y baja, salvo lo movido a mano), con las entregadas y canceladas al final. Mover deja la actividad justo antes o después de `target_id` sin cambiar el orden relativo de las demás. Las reglas de colocación están en `docs/specifications/tasks.spec.md`.

`apply_rate_to_entries=true` junto con `hourly_rate` re-tarifica explícitamente los registros terminados de la tarea; sin él, los registros existentes conservan su tarifa.

## Registros de tiempo — `/time-entries`
| Método | Ruta | Cuerpo / query | Respuesta |
|---|---|---|---|
| GET | `/time-entries` | `?from&to&company_id&task_id&limit=500` | `200 {items: TimeEntry[]}` (orden: `started_at` desc) |
| POST | `/time-entries` | `{task_id, started_at, ended_at, notes?, billable?, hourly_rate?}` | `201 TimeEntry` |
| PATCH | `/time-entries/{id}` | `{task_id?, started_at?, ended_at?, notes?, billable?, hourly_rate?}` | `200 TimeEntry` · `422 currency_mismatch` si la nueva actividad factura en otra moneda |
| DELETE | `/time-entries/{id}` | — | `204` |
| POST | `/time-entries/quote` | `{task_id, started_at, ended_at, hourly_rate?}` | `200 {duration_seconds, hourly_rate, amount, currency}` |

Validaciones: `ended_at > started_at`; duración ≤ 24 h; `ended_at` ≤ ahora + 5 min; sin solape con otros registros del usuario; tarea no cancelada; empresa no archivada (para crear).

## Cronómetro — `/timer`
| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| GET | `/timer` | — | `200 {entry: TimeEntry \| null, server_time, reminder_at: string \| null}` |
| POST | `/timer/continue` | — | «Sigo trabajando»: `200` con el mismo cuerpo que `GET /timer` · `401 not_authenticated` · `404 no_running_timer` |
| POST | `/timer/start` | `{task_id}` o `{company_id, title}` · `notes?` | `201 TimeEntry` · `409 timer_already_running` |
| POST | `/timer/stop` | `{ended_at?}` (corrección manual) | `200 TimeEntry` · `404` si no hay cronómetro |
| POST | `/timer/discard` | — | `204` (descarta el cronómetro sin guardar) |

`reminder_at` es el instante del aviso en pantalla: `started_at` o la última respuesta «Sigo trabajando», la mayor de las dos, más el umbral; `null` sin cronómetro o con el aviso desactivado. `POST /timer/continue` no cambia el registro (ni inicio, duración ni importe). El correo del cronómetro sale 10 minutos después de `reminder_at` (ADR-017).

## Planificación y calendario
| Método | Ruta | Cuerpo / query | Respuesta |
|---|---|---|---|
| GET | `/planned-events` | `?from&to` | `200 {items: PlannedEvent[]}` |
| POST | `/planned-events` | `{title, starts_at, ends_at, notes?, company_id?, task_id?}` | `201 PlannedEvent` |
| PATCH | `/planned-events/{id}` | campos opcionales | `200 PlannedEvent` |
| DELETE | `/planned-events/{id}` | — | `204` |
| POST | `/planned-events/{id}/convert` | `{mode: 'log' \| 'start_timer', task_id?, company_id?}` | `201 {event: PlannedEvent, entry: TimeEntry}` |
| GET | `/calendar` | `?from&to` (máx. 62 días) | `200 {planned: PlannedEvent[], entries: TimeEntry[]}` (por solape con el rango) |

`convert`: la tarea se resuelve como `event.task` → `body.task_id` → nueva tarea con el título del evento en `event.company` o `body.company_id`. `log` crea un registro con el horario planificado (no permitido si el evento aún no termina); `start_timer` inicia el cronómetro ahora.

## Dashboard
| GET | `/dashboard` | `?from&to` (por defecto: mes actual; máx. 366 días) |

```ts
{ period: {from, to},
  kpis: { today_seconds, week_seconds, month_seconds },
  totals: { duration_seconds, entries_count, amounts: {currency, amount}[] },
  tasks_by_status: Record<TaskStatus, number>,
  daily: {date, duration_seconds}[],
  by_company: {company: CompanyRef, duration_seconds, amount}[],
  upcoming: PlannedEvent[],      // próximos 5 desde ahora
  running: TimeEntry | null }
```

## Reportes
| Método | Ruta | Query | Respuesta |
|---|---|---|---|
| GET | `/reports` | `company_id, from, to` (máx. 366 días) | `200 Report` |
| GET | `/reports/pdf` | `company_id, from, to, number?, kind?, signatures?` | `200 application/pdf` (descarga) · `422 validation_error` |

Parámetros opcionales de `/reports/pdf`: `number` (entero de 1 a 9999, número del reporte; sin valor por defecto y solo se imprime en la cuenta de cobro), `kind` (`billing`, por defecto: cuenta de cobro; `hours`: reporte de horas) y `signatures` (`false` por defecto: sin espacio para firmas). Un valor no válido → 422. Contenido de cada documento: [`pdf-export.spec.md`](../specifications/pdf-export.spec.md).

```ts
interface Report {
  company: Company; professional: { full_name, email, document_id };
  period: { from, to }; generated_at: string; currency: Currency; timezone: string;
  entries: { id, task_id, task_title, task_description, date, started_at, ended_at,
             duration_seconds, hourly_rate, amount }[];        // orden cronológico
  tasks: { task_id, title, status, entries_count, duration_seconds, rates: Money[], amount }[];
  totals: { tasks_count, entries_count, duration_seconds, amount };
}
```

Incluye solo registros terminados, facturables, de tareas no canceladas, atribuidos al período por su inicio.

### Enlaces temporales

| Método | Ruta | Entrada | Respuesta |
|---|---|---|---|
| POST | `/reports/shares` | `{company_id, from, to, expires_in_minutes: 30\|60\|720\|1440}` | `201 {id, period, created_at, expires_at, url}` · `404 not_found` · `422 validation_error` · `429 rate_limited` |
| GET | `/reports/shares` | query `company_id` | `200 {items: [{id, period, created_at, expires_at}]}` (solo vigentes, los nuevos primero) · `404 not_found` |
| DELETE | `/reports/shares/{id}` | — | `204` · `404 not_found` |
| POST | `/shared-reports/open` | `{token}` (máx. 200), **sin sesión** | `200 SharedReport` · `404 share_unavailable` · `422 validation_error` |

- Las tres rutas de `/reports/shares` exigen sesión (`401 not_authenticated`). Límite: 10 enlaces creados por cuenta cada 24 horas; un 422 o una empresa ajena no gastan cupo. Abrir no lleva límite.
- `url` es `{FRONTEND_URL}/reporte#<token>` y solo se entrega al crear. El token va en el cuerpo de `open`, nunca en la ruta ni en la consulta.
- `share_unavailable` responde igual si el enlace no existe, venció, se revocó o la cuenta está suspendida (también si la empresa o la cuenta se eliminaron).

```ts
interface SharedReport {       // copia fija; lista cerrada de campos
  professional_name, company_name: string; period: { from, to }; currency: Currency;
  timezone: string; time_format: '24h' | '12h'; generated_at, expires_at: string;
  entries: { date, task_title, task_description, started_at, ended_at,
             duration_seconds, hourly_rate, amount }[];
  tasks: { title, entries_count, duration_seconds, rates: Money[], amount }[];
  totals: { tasks_count, entries_count, duration_seconds, amount };
}
```

## Reportes de errores y sugerencias — `/feedback`
| Método | Ruta | Cuerpo | Respuesta |
|---|---|---|---|
| POST | `/feedback` | `{kind: "bug"\|"suggestion", message, section}` | `204` · `401 not_authenticated` · `422 validation_error` · `429 rate_limited` · `503 feedback_not_sent` |

- `message`: de 1 a 2000 caracteres (solo espacios no cuenta). `section`: `dashboard`, `activities`, `calendar`, `companies`, `reports`, `settings` o `admin`; nunca la URL.
- Envía un correo al buzón de contacto y no guarda nada (ADR-021). El destinatario y la identidad salen del servidor y de la sesión.
- `204` solo si el servidor de correo aceptó el mensaje. `503 feedback_not_sent` si falla o falta en producción: se puede reintentar.
- `429`, con `message` propio en cada caso: 10 envíos por cuenta o 50 entre todas las cuentas en 24 horas. Un envío fallido gasta cupo; un 422 no.
