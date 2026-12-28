# Diseño de base de datos (PostgreSQL 16)

Convenciones: claves `uuid` (generadas en la aplicación, `uuid4`), instantes `timestamptz` en UTC truncados al segundo, dinero `NUMERIC(14,2)`, `created_at`/`updated_at` en todas las tablas de negocio. Toda tabla de negocio tiene `user_id` para filtrar por propietario sin *joins*. Extensiones: `btree_gist`.

## Diagrama

```
users 1───* sessions
  │  1───* password_reset_tokens
  │  1───* email_verification_tokens
  │
  1───* companies 1───* tasks 1───* time_entries
  │                         ▲             ▲
  └──────* planned_events ──┘ (opcional)  └── converted_entry_id (opcional)
```

## Tablas

### `users`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| email | varchar(254) | único sobre `lower(email)` |
| password_hash | varchar(255) | Argon2id |
| full_name | varchar(120) | |
| document_id | varchar(40) null | cédula/NIT para el PDF |
| default_hourly_rate | numeric(14,2) | ≥ 0, por defecto 0 |
| currency | varchar(3) | `COP` \| `USD` \| `EUR`, por defecto `COP` |
| timezone | varchar(64) | IANA, por defecto `America/Bogota` |
| preferences | jsonb | `{time_format, week_starts_on, calendar_view, timer_reminder_enabled, timer_reminder_minutes, timer_chime_enabled, blocks_reminder_enabled, blocks_reminder_time}`; las claves ausentes toman el valor por defecto del código |
| terms_accepted_at | timestamptz null | instante en que aceptó la política de tratamiento de datos y los términos al registrarse (prueba de la autorización, Ley 1581/2012). `NULL` en cuentas anteriores a la política (migración `0002`, sin backfill) |
| terms_version | text null | versión aceptada (`TERMS_VERSION`, p. ej. `2026-12-03`) |
| email_verified_at | timestamptz null | instante en que confirmó su correo; `NULL` = sin verificar, también en las cuentas anteriores (migración `0005`, sin relleno) |
| blocks_reminder_cut_at | timestamptz null | último corte diario cubierto por el correo de bloques sin registrar; `NULL` = nunca activado (migración `0006`) |
| created_at, updated_at | timestamptz | |

### `sessions`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users ON DELETE CASCADE | índice |
| token_hash | char(64) | único, `sha256` hex del token |
| expires_at | timestamptz | |
| last_seen_at | timestamptz | |
| user_agent | varchar(255) null | |
| created_at | timestamptz | |

### `password_reset_tokens`
| id uuid PK · user_id FK CASCADE · token_hash char(64) único · expires_at · used_at null · created_at |

### `email_verification_tokens`
| id uuid PK · user_id FK CASCADE (índice) · token_hash char(64) único · expires_at (24 h) · used_at null · created_at |

### `report_shares`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users ON DELETE CASCADE | índice |
| company_id | uuid FK → companies ON DELETE CASCADE | |
| token_hash | char(64) | único, `sha256` hex del token; el token no se guarda |
| period_from, period_to | date | |
| snapshot | jsonb | copia fija del contenido visible del reporte |
| expires_at | timestamptz | |
| created_at | timestamptz | |

Todas `NOT NULL`. Revocar borra la fila; las vencidas las borra el hilo de los recordatorios en el momento en que vencen (ADR-018). La copia de seguridad excluye sus datos (`deployment.md`).

### `companies`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK CASCADE | índice |
| name | varchar(120) | único por usuario sobre `lower(name)` |
| tax_id | varchar(40) null | NIT / identificación |
| email | varchar(254) null | |
| description | text null | ≤ 2000 |
| default_hourly_rate | numeric(14,2) | ≥ 0 |
| currency | varchar(3) | |
| color | varchar(7) | `#RRGGBB` de la paleta de Horbit |
| status | varchar(16) | `active` \| `archived` (CHECK) |
| archived_at | timestamptz null | |
| created_at, updated_at | timestamptz | |

### `tasks`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK CASCADE | índice |
| company_id | uuid FK → companies CASCADE | índice |
| title | varchar(200) | |
| description | text null | ≤ 5000 |
| status | varchar(16) | `pending`\|`in_progress`\|`completed`\|`delivered`\|`cancelled` (CHECK) |
| priority | varchar(8) | `high`\|`medium`\|`low` (CHECK `ck_tasks_priority`), por defecto `medium` (migración `0008`) |
| position | integer null | puesto en el orden de la cuenta (ADR-019); `null` solo en filas insertadas por un backend anterior (migración `0008`) |
| moved | boolean | movida a mano; por defecto `false` (migración `0008`) |
| hourly_rate | numeric(14,2) null | `null` = hereda la tarifa de la empresa |
| due_date | date null | fecha prevista de trabajo/entrega |
| completed_at, delivered_at | timestamptz null | marcas del ciclo de vida |
| created_at, updated_at | timestamptz | |

### `time_entries`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK CASCADE | |
| task_id | uuid FK → tasks CASCADE | índice |
| started_at | timestamptz | |
| ended_at | timestamptz null | `null` = cronómetro en curso |
| hourly_rate | numeric(14,2) | **tarifa congelada** al crear el registro |
| billable | boolean | por defecto `true` |
| notes | text null | ≤ 2000 |
| source | varchar(16) | `manual` \| `timer` \| `planned` |
| timer_confirmed_at | timestamptz null | última respuesta «Sigo trabajando»; desde ahí se vuelve a contar el aviso (migración `0006`) |
| timer_reminded_at | timestamptz null | correo del cronómetro ya enviado (o intentado); «Sigo trabajando» lo vuelve a `NULL` (migración `0006`) |
| created_at, updated_at | timestamptz | |

Restricciones:
- `CHECK (ended_at IS NULL OR ended_at > started_at)`
- `CHECK (hourly_rate >= 0)`
- `UNIQUE (user_id) WHERE ended_at IS NULL` → un cronómetro activo por usuario.
- `EXCLUDE USING gist (user_id WITH =, tstzrange(started_at, COALESCE(ended_at, 'infinity'::timestamptz), '[)') WITH &&)` → sin solapes.
- Índice `(user_id, started_at)` para consultas por período.

Duración e importe **no se almacenan**: `duration = ended_at − started_at` (segundos enteros) y el importe se deriva con `app/domain/billing.py` (ADR-006).

### `planned_events`
| Columna | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK CASCADE | |
| company_id | uuid FK → companies SET NULL, null | |
| task_id | uuid FK → tasks SET NULL, null | |
| title | varchar(200) | |
| notes | text null | |
| starts_at, ends_at | timestamptz | `CHECK (ends_at > starts_at)` |
| converted_entry_id | uuid FK → time_entries SET NULL, null | |
| reminded_at | timestamptz null | el bloque ya salió en un correo diario; no se vuelve a avisar (migración `0006`) |
| created_at, updated_at | timestamptz | |

Los eventos planificados **pueden** solaparse entre sí y con registros reales: son estimaciones.

## Reglas de borrado

| Acción | Efecto |
|---|---|
| Eliminar usuario | Cascada total |
| Eliminar empresa | Cascada a enlaces temporales y a tareas → registros; eventos planificados quedan sin empresa/tarea |
| Eliminar tarea | Cascada a registros; eventos planificados quedan sin tarea |
| Archivar empresa | No borra nada; oculta la empresa de listas por defecto y bloquea nuevos registros |

## Migraciones

Alembic, una revisión por cambio de esquema, nombres `NNNN_descripcion.py`. `alembic upgrade head` crea todo desde cero; cada migración tiene `downgrade`.

`0006` (recordatorios, F1-05) es aditiva: cuatro columnas `timestamptz` nulas, sin relleno, índices ni restricciones.

`0007` (enlaces temporales, F1-21) es aditiva: la tabla nueva `report_shares`, sin tocar datos.

`0008` (prioridad y orden, F1-14) es aditiva: `priority`, `position` y `moved` en `tasks`, con `ck_tasks_priority`. Rellena `position` en todas las filas existentes según `updated_at` desc, sin tocar `updated_at`: antes de publicarla, lanza el workflow `backup`.
