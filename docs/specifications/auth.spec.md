# Spec — Autenticación y cuentas

**Estado:** En implementación · **Requisitos:** RF-A1…A8 · **Dependencias:** ninguna · **Dueño:** Backend (API), Frontend (pantallas)

## Comportamiento

1. **Registro** (`/register`): nombre, correo y contraseña (8–128). El correo se normaliza a minúsculas y es único. Al registrarse se inicia sesión y se redirige a `/app/dashboard`.
   - **Autorización de tratamiento de datos** (Ley 1581 de 2012, Decreto 1377 de 2013; roadmap L-08): el registro exige aceptar de forma expresa la política de tratamiento de datos y los términos (`accept_terms: true`). Como prueba de la autorización se guardan en `users` el instante (`terms_accepted_at`, reloj del servidor) y la versión aceptada (`terms_version`, constante `TERMS_VERSION` en `app/modules/auth/legal.py`, hoy `2026-12-31` = «Vigente desde el 31 de diciembre de 2026» en la política y los términos), en la misma transacción que crea la cuenta. Las cuentas anteriores a la política quedan con ambos campos en `NULL`.
2. **Login** (`/login`): correo + contraseña. Error genérico "Correo o contraseña incorrectos". Tras 10 intentos fallidos en 15 min por IP o correo → 429.
3. **Sesión**: cookie `HttpOnly` de 30 días; recargar o volver otro día mantiene la sesión.
4. **Logout**: borra la sesión del servidor y la cookie; vuelve a `/login`. Si falla por algo distinto de un 401 (p. ej. sin conexión), la sesión sigue abierta: la app no sale y avisa «No pudimos cerrar tu sesión.».
5. **Rutas protegidas**: toda ruta `/app/*` comprueba `/auth/me`; sin sesión redirige a `/login?next=<ruta>`. Todo endpoint salvo `auth/register|login|password/forgot|password/reset`, la confirmación del correo (punto 8) y `health` exige sesión.
6. **Recuperación**: `/forgot-password` envía un enlace `/reset-password?token=…` válido 60 min y de un solo uso. Restablecer revoca todas las sesiones y tokens previos.
7. **Cambio de contraseña** (Configuración): exige la contraseña actual; revoca las otras sesiones.
8. **Verificación del correo** (roadmap F1-04; decisiones en `docs/specs/F1-04-email-verification.md`): al registrarse, Horbit envía al correo de la cuenta un enlace de verificación de un solo uso, en segundo plano como el de recuperación (si el envío falla, el registro no falla). Hasta confirmarlo, la cuenta está **sin verificar** (`email_verified_at: null` en `User`), pero **no se bloquea nada**: inicia sesión y usa toda la aplicación igual. Mientras no esté verificada, cada pantalla de `/app/*` muestra un aviso persistente con la acción de reenviar el correo. El enlace (vigente 24 horas) lleva a una página con el botón «Confirmar mi correo»; al pulsarlo se confirma el correo, con o sin sesión; un token usado, expirado o inventado se rechaza (422 `invalid_verification_token`). El reenvío exige sesión, sustituye los enlaces anteriores, responde 409 `email_already_verified` si la cuenta ya está verificada y tiene límite de 3 por cuenta por hora (429). Las cuentas anteriores a esta unidad quedan sin verificar y ven el aviso. En la base de datos el token solo se guarda como hash.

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
| AC-AUTH-18 | Registrar con `accept_terms: true` devuelve 201 con la cookie y `email_verified_at: null` en el usuario, y envía al correo registrado un mensaje con un enlace de verificación de un solo uso; si el envío del correo falla, el registro igual devuelve 201 y la cuenta queda creada |
| AC-AUTH-19 | Confirmar con un token de verificación válido, con o sin sesión, devuelve 204 y desde entonces `GET /auth/me` devuelve `email_verified_at` con el instante de la confirmación; repetir con el mismo token, o usar uno expirado o inventado, devuelve 422 `invalid_verification_token` y no cambia la cuenta |
| AC-AUTH-20 | Pedir el reenvío con la sesión de una cuenta sin verificar devuelve 202, envía un enlace nuevo e invalida los anteriores; sin sesión devuelve 401; con la cuenta ya verificada devuelve 409 `email_already_verified`; la 4.ª petición de la misma cuenta dentro de una hora devuelve 429 `rate_limited` |
| AC-AUTH-21 | Una cuenta sin verificar inicia sesión y usa los endpoints protegidos igual que una verificada (por ejemplo, crear una empresa devuelve 201) |
| AC-AUTH-22 | El token de verificación solo se guarda como hash: ninguna columna de la base de datos contiene el token que viaja en el enlace, y ninguna respuesta de la API lo incluye |
| AC-AUTH-23 | (E2E) Tras registrarse, `/app/dashboard` y `/app/settings` muestran el aviso persistente de correo sin verificar con la acción de reenviar; después de abrir el enlace del correo y pulsar «Confirmar mi correo», el aviso ya no aparece; la pantalla con el aviso pasa axe WCAG 2.2 AA |

## Diseño técnico

`app/modules/auth/` (router, service, schemas, models `Session`, `PasswordResetToken`, `legal.py` con `TERMS_VERSION`), `app/core/security.py` (hash, tokens), `app/core/rate_limit.py`, `app/core/mailer.py`, `app/core/middleware.py` (Origin). Frontend: `src/pages/login|register|forgot-password|reset-password.astro` con formularios React; `AuthGuard` en la SPA.
