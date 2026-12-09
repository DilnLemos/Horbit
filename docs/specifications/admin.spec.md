# Spec — Panel de administración

**Estado:** Fase 1 (API) implementada; pantallas pendientes · **Requisitos:** operación de la beta · **Dependencias:** auth.spec.md · **Dueño:** Backend (API), Frontend (pantallas)

## Propósito

Dar a la persona dueña de Horbit una vista de la salud del servicio (cuentas, actividad, volumen) y herramientas para atender incidencias de soporte (suspender, reactivar, cerrar sesiones, enviar un enlace de restablecimiento y gestionar roles), con cada acción registrada en una bitácora.

## Principio: solo metadatos (ADR-015)

El administrador **nunca** ve el contenido de una cuenta. Ninguna respuesta de `/admin/*` incluye: hash de la contraseña, documento, tarifas, importes o moneda, preferencias, zona horaria, nombres de empresas o actividades, notas de los registros, ni tokens o enlaces de restablecimiento.

Sí se muestran: `id`, `email`, `full_name`, `role`, `created_at`, `last_seen_at`, `suspended_at`, `terms_version`, `terms_accepted_at`, contadores (empresas, actividades, registros, sesiones activas), horas registradas y metadatos de las sesiones (`created_at`, `last_seen_at`, `expires_at`, `user_agent`).

Los esquemas (`app/modules/admin/schemas.py`) declaran cada campo y se rellenan desde columnas seleccionadas una a una; una prueba recorre las respuestas y falla si aparece una clave o un valor prohibido.

## Roles y cuentas

- `users.role`: `user` (por defecto) o `admin` (`CHECK`). El primer administrador se nombra con la CLI: `python -m app.cli grant-admin <correo>` (`revoke-admin` para quitarlo). Ver `docs/deployment.md`.
- `users.suspended_at`: una cuenta suspendida no puede iniciar sesión (403 `account_suspended`, **solo tras la contraseña correcta**: con una incorrecta la respuesta es la de siempre, 401 `invalid_credentials`) y sus sesiones dejan de valer (401 `account_suspended`). Suspender borra sus sesiones en la misma transacción.
- `users.last_seen_at`: se fija al registrarse, al iniciar sesión y en el toque horario de la sesión (sin escrituras adicionales por petición). Las cuentas previas se rellenaron con la última actividad de sus sesiones (migración 0004).
- `GET /auth/me` (y todo `UserOut`) incluye `role`, para que el frontend muestre el acceso al panel.

## Endpoints (`/api/v1/admin`)

Todos exigen sesión (401) y rol `admin` (403 `admin_required`). Errores con el formato común `{error: {code, message, details}}`.

| Método y ruta | Entrada | Respuesta |
|---|---|---|
| `GET /overview` | — | `users_total`, `admins_total`, `suspended_total`, `active_7d`, `active_30d` (por `last_seen_at`), `signups_last_30d: [{date, count}]` (30 días en America/Bogota, con ceros, del más antiguo a hoy), `time_entries_total`, `hours_tracked_total` (registros terminados, cualquier facturabilidad), `companies_total`, `tasks_total` |
| `GET /users` | `q` (≤100, busca en correo y nombre; `%` y `_` literales), `status` (`all`\|`active`\|`suspended`, def. `all`), `role` (`user`\|`admin`), `sort` (`created_at`\|`last_seen_at`\|`email`, def. `created_at`), `order` (`asc`\|`desc`, def. `desc`; sin actividad siempre al final), `page` ≥1, `page_size` 1–100 (def. 25) | `{items: [UserItem], total, page, page_size}` |
| `GET /users/{id}` | — | `UserItem` + `sessions: [{id, created_at, last_seen_at, expires_at, user_agent}]` (no caducadas) + `audit: [AuditEntry]` (últimas 20 sobre esa cuenta). 404 si no existe |
| `POST /users/{id}/suspend` | `{reason}` (3–500, recortado) | `UserItem`. 409 `cannot_target_self`, `cannot_suspend_admin` (quitar el rol primero), `already_suspended` |
| `POST /users/{id}/reactivate` | — | `UserItem`. 409 `not_suspended` |
| `POST /users/{id}/sessions/revoke` | — | `UserItem`. 409 `cannot_target_self` |
| `POST /users/{id}/password-reset` | — | 202 `{message}`. Envía el mismo correo que el flujo público; la respuesta **nunca** lleva el token ni el enlace. 409 `user_suspended` |
| `PUT /users/{id}/role` | `{role: "user"\|"admin"}` | `UserItem`. 409 `cannot_target_self` (nadie cambia su propio rol: siempre queda al menos un administrador), `role_unchanged`, `user_suspended` (no se nombra admin a una cuenta suspendida) |
| `GET /audit-log` | `target_user_id`, `actor_id`, `action`, `page`, `page_size` | `{items: [AuditEntry], total, page, page_size}`, lo más reciente primero |

`UserItem`: `id, email, full_name, role, created_at, last_seen_at, suspended_at, terms_version, terms_accepted_at, companies_count, tasks_count, time_entries_count, hours_tracked, active_sessions`.
`AuditEntry`: `id, created_at, action, actor_id, actor_email, target_user_id, target_email, details`. `target_email` es el correo **actual** de la cuenta (no una copia): `null` si se borró.

Todas las acciones devuelven 404 si la cuenta no existe y 429 `rate_limited` al superar 120 acciones por hora y administrador (limitador `admin_actions`; las lecturas no cuentan).

## Concurrencia y bitácora

Cada acción bloquea con `FOR UPDATE` las filas del administrador y de la cuenta afectada (en orden de id), comprueba de nuevo bajo el bloqueo que quien actúa sigue siendo administrador y escribe la entrada de `admin_audit_log` en la misma transacción, con un único commit. Así dos administradores que se quitan el rol a la vez no se quedan ambos sin él.

`admin_audit_log`: `actor_id` (→ users, `SET NULL`), `actor_email` (copia: solo administradores o `cli`), `action` (`suspend`, `reactivate`, `revoke_sessions`, `password_reset`, `role_change`), `target_user_id` (→ users, `SET NULL`), `details` (JSONB: `reason`, `sessions_revoked`, `from`/`to`), `created_at`. Del afectado **no** se copia el correo: tras borrar su cuenta no queda identificable (Ley 1581).

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-ADM-01 | Toda ruta bajo `/api/v1/admin` responde 401 sin sesión y 403 `admin_required` a un usuario normal |
| AC-ADM-02 | Ninguna respuesta de administración contiene claves ni valores de contenido (lista del principio) |
| AC-ADM-03 | Suspender cierra las sesiones; el login con la contraseña correcta da 403 `account_suspended` y con una incorrecta 401 `invalid_credentials`; reactivar devuelve el acceso |
| AC-ADM-04 | No se puede actuar sobre uno mismo (suspender, cerrar sesiones, cambiar el rol) ni suspender a un administrador |
| AC-ADM-05 | El restablecimiento enviado por un administrador llega por correo y la respuesta no contiene el enlace |
| AC-ADM-06 | Cada acción escribe una entrada en la bitácora; la entrada sobrevive al borrado del autor o del afectado |
| AC-ADM-07 | La búsqueda trata `%` y `_` como texto; `page_size` fuera de 1–100 o `page` < 1 → 422 |
| AC-ADM-08 | `python -m app.cli grant-admin <correo>` nombra administrador y deja una entrada con autor `cli` |

## Diseño técnico

`app/modules/admin/` (models `AdminAuditLog`, schemas, service, router), `app/cli.py`, `get_current_admin`/`CurrentAdmin` en `app/modules/auth/deps.py`, limitador `admin_actions` en `app/core/rate_limit.py`, migración `0004_admin_panel`. Pruebas en `tests/integration/test_admin.py` (fixture `admin_client`).
