# Spec — Autenticación y cuentas

**Estado:** En implementación · **Requisitos:** RF-A1…A8 · **Dependencias:** ninguna · **Dueño:** Backend (API), Frontend (pantallas)

## Comportamiento

1. **Registro** (`/register`): nombre, correo y contraseña (8–128). El correo se normaliza a minúsculas y es único. Al registrarse se inicia sesión y se redirige a `/app/dashboard`.
   - **Autorización de tratamiento de datos** (Ley 1581 de 2012, Decreto 1377 de 2013; roadmap L-08): el registro exige aceptar de forma expresa la política de tratamiento de datos y los términos (`accept_terms: true`). Como prueba de la autorización se guardan en `users` el instante (`terms_accepted_at`, reloj del servidor) y la versión aceptada (`terms_version`, constante `TERMS_VERSION` en `app/modules/auth/legal.py`, hoy `2026-12-03` = «Vigente desde el 3 de diciembre de 2026»), en la misma transacción que crea la cuenta. Las cuentas anteriores a la política quedan con ambos campos en `NULL`.
2. **Login** (`/login`): correo + contraseña. Error genérico "Correo o contraseña incorrectos". Tras 10 intentos fallidos en 15 min por IP o correo → 429.
3. **Sesión**: cookie `HttpOnly` de 30 días; recargar o volver otro día mantiene la sesión.
4. **Logout**: borra la sesión del servidor y la cookie; vuelve a `/login`.
5. **Rutas protegidas**: toda ruta `/app/*` comprueba `/auth/me`; sin sesión redirige a `/login?next=<ruta>`. Todo endpoint salvo `auth/register|login|password/forgot|password/reset` y `health` exige sesión.
6. **Recuperación**: `/forgot-password` envía un enlace `/reset-password?token=…` válido 60 min y de un solo uso. Restablecer revoca todas las sesiones y tokens previos.
7. **Cambio de contraseña** (Configuración): exige la contraseña actual; revoca las otras sesiones.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-AUTH-01 | Registrar con correo nuevo devuelve 201, el usuario y una cookie `HttpOnly` |
| AC-AUTH-02 | Registrar un correo existente (con otra capitalización) devuelve 409 `email_taken` |
| AC-AUTH-03 | La contraseña se guarda con hash Argon2id; el valor en BD no contiene la contraseña |
| AC-AUTH-04 | Login correcto devuelve 200 y cookie; incorrecto devuelve 401 con el mismo mensaje para correo inexistente y contraseña errónea |
| AC-AUTH-05 | `GET /auth/me` con cookie válida devuelve el usuario; sin cookie, 401 |
| AC-AUTH-06 | Tras logout, la misma cookie ya no autentica (401) |
| AC-AUTH-07 | Una sesión expirada no autentica |
| AC-AUTH-08 | Cada endpoint protegido responde 401 sin sesión |
| AC-AUTH-09 | `forgot` responde 202 idéntico para correos existentes e inexistentes y solo envía correo a los existentes |
| AC-AUTH-10 | Un token de reset válido cambia la contraseña, revoca sesiones y no puede reutilizarse |
| AC-AUTH-11 | Un token expirado o inventado es rechazado (422) |
| AC-AUTH-12 | Cambio de contraseña con la actual incorrecta → 422 `invalid_current_password` (la sesión sigue válida; un 401 cerraría la sesión en el cliente); correcto → 204 y otras sesiones revocadas; 10 fallos en 15 min → 429 |
| AC-AUTH-13 | 11 intentos de login fallidos seguidos para el mismo correo desde la misma IP → 429; los fallos desde otras IP no bloquean al titular |
| AC-AUTH-14 | Una petición que modifica con `Origin` no permitido → 403 |
| AC-AUTH-15 | (E2E) Visitar `/app/dashboard` sin sesión redirige a `/login` y tras entrar vuelve a la ruta pedida |
| AC-AUTH-16 | Registrar sin `accept_terms`, o con un valor distinto de `true` (`false`, `null`, `"true"`), devuelve 422 `validation_error` con el detalle `{field: "accept_terms", message: "Debes aceptar la política de tratamiento de datos y los términos para crear tu cuenta."}`, sin crear cuenta ni cookie |
| AC-AUTH-17 | Registrar con `accept_terms: true` devuelve 201 y guarda en `users` `terms_accepted_at` (instante del registro) y `terms_version` = `TERMS_VERSION` |

## Diseño técnico

`app/modules/auth/` (router, service, schemas, models `Session`, `PasswordResetToken`, `legal.py` con `TERMS_VERSION`), `app/core/security.py` (hash, tokens), `app/core/rate_limit.py`, `app/core/mailer.py`, `app/core/middleware.py` (Origin). Frontend: `src/pages/login|register|forgot-password|reset-password.astro` con formularios React; `AuthGuard` en la SPA.
