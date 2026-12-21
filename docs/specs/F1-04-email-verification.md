# F1-04 · Verificación del correo al registrarse, sin bloquear el uso y con un aviso persistente

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-04 — Verificación del correo al registrarse (sin bloquear el uso, con un aviso persistente)
- **Issue:** pendiente
- **Rama:** feat/email-verification
- **Spec viva:** docs/specifications/auth.spec.md (comportamiento punto 8; criterios AC-AUTH-18…23)

## 1. Spec

### Contexto
Hoy cualquiera puede registrarse con un correo que no es suyo o que tiene un error, y Horbit no se
entera hasta que esa persona pide recuperar la contraseña y el correo no le llega. Esta unidad
confirma que el correo de cada cuenta existe y es de quien se registró, sin impedir que use la
aplicación: un aviso persistente le recuerda confirmarlo. El envío reutiliza el SMTP real que ya
funciona en producción (L-07, Brevo). Habilita correos de recuperación que llegan, menos cuentas
falsas y, más adelante, avisos por correo con más garantías (roadmap F1-04).

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| roadmap F1-04 | Verificar el correo al registrarse, sin bloquear el uso y con un aviso persistente. Objetivo: que los correos de recuperación lleguen y haya menos cuentas falsas |
| roadmap L-07 | El SMTP transaccional real (Brevo) ya funciona en producción para la recuperación |
| auth.spec.md §1, §5, §6 | Registro con inicio de sesión inmediato; endpoints públicos; enlace de recuperación de un solo uso con token |
| ADR-010 | Tokens aleatorios de un solo uso; en la BD solo su hash; SMTP configurable; sin SMTP, el enlace va al log solo en desarrollo |
| ADR-004 | Sesión por cookie; ningún cambio aquí al modelo de sesiones |
| security-architecture.md · Enumeración de cuentas | Las respuestas públicas no deben revelar qué correos existen |
| security-architecture.md · Fuerza bruta | Límites de intentos en PostgreSQL (`rate_limit_hits`) por ventana; 429 `rate_limited` |
| security-architecture.md · Restablecimiento de contraseña | Token de 256 bits, hash en BD, un solo uso, invalida tokens anteriores |
| api-contracts.md · Errores | Formato único `{error: {code, message, details}}`; 401 `not_authenticated`, 409 de conflicto, 422 de validación, 429 `rate_limited` |
| api-contracts.md · `/auth` | Los errores de token de un solo uso son 422 (precedente: `invalid_reset_token`) |
| perfil · Idioma | Códigos de error en inglés `snake_case`; textos de interfaz en es-CO |
| perfil · Producción 1, 3, 4, 5, 8 | Migración solo aditiva en un paso; API compatible hacia atrás; variables nuevas documentadas; textos legales intocables sin pedido; presupuesto 0 |
| settings.spec.md · Cuenta | Configuración muestra el correo y no permite cambiarlo (`SettingsPage`: «no se puede cambiar aquí») |
| privacidad.astro (§ finalidades y encargados) | Ya declara el envío de «correos transaccionales, como la recuperación de contraseña» por Brevo |
| PRODUCT.md · Accessibility | WCAG 2.2 AA, foco visible, teclado, `prefers-reduced-motion` |

### Alcance
Cambios en la spec viva `docs/specifications/auth.spec.md`:
- **Agregado:** comportamiento punto 8 «Verificación del correo».
- **Modificado:** comportamiento punto 5: la confirmación del correo se suma a los endpoints que no exigen sesión.
- **Agregados:** criterios AC-AUTH-18, 19, 20, 21, 22 y 23.

Requisitos del cambio:
- R1. Cuando una persona se registra, el sistema debe enviar a su correo, en segundo plano, un mensaje con un enlace de verificación de un solo uso, y dejar la cuenta sin verificar. Si el envío falla, el registro no falla. (roadmap F1-04; ADR-010; auth.spec.md §1; patrón de `/auth/password/forgot`)
- R2. Cuando se abre el enlace y la persona pulsa «Confirmar mi correo», el sistema debe marcar el correo como verificado con el instante de la confirmación, tenga o no sesión el navegador. Un token usado, expirado o inventado se rechaza con 422 `invalid_verification_token`, sin cambiar la cuenta. (ADR-010; api-contracts.md · `/auth`, precedente `invalid_reset_token`)
- R3. Cuando una cuenta sin verificar pide el reenvío con su sesión, el sistema debe enviar un enlace nuevo e invalidar los anteriores. Sin sesión: 401. Con la cuenta ya verificada: 409 `email_already_verified`. Por encima del límite: 429 `rate_limited`. (security-architecture.md · Fuerza bruta y Restablecimiento; api-contracts.md · Errores; límite según D3)
- R4. Una cuenta sin verificar debe poder iniciar sesión y usar todas las funciones igual que una verificada: la verificación no bloquea nada. (roadmap F1-04 «sin bloquear el uso»)
- R5. `GET /auth/me` (y toda respuesta `User`) debe indicar el estado con `email_verified_at` (instante o `null`). Es un campo **nuevo y opcional para el cliente**: no se quita ni se renombra ningún campo existente. (perfil · Producción 3; api-contracts.md · Tipos)
- R6. Mientras la cuenta no esté verificada, cada pantalla de `/app/*` debe mostrar un aviso persistente con la acción de reenviar el correo. El aviso desaparece cuando se verifica. Debe cumplir WCAG 2.2 AA y respetar `prefers-reduced-motion`. (roadmap F1-04 «aviso persistente»; PRODUCT.md · Accessibility; texto y comportamiento según D5)
- R7. El token solo se guarda como hash en la base de datos y nunca aparece en una respuesta de la API ni en el log de producción. (ADR-010; security-architecture.md · Robo de token en BD)
- R8. Las respuestas de confirmación y de reenvío no deben revelar si existe otra cuenta con un correo dado: la confirmación solo depende del token y el reenvío solo actúa sobre la cuenta de la sesión. (security-architecture.md · Enumeración de cuentas)
- R9. Las cuentas que ya existen en producción reciben el estado que fije D1. (perfil · Producción 1 y 2)

### Escenarios
| # | Dado | Cuando | Entonces |
|---|---|---|---|
| E1 | Un correo sin cuenta | Se registra con `accept_terms: true` | 201 con cookie y `email_verified_at: null`; llega a Mailpit un correo con el enlace |
| E2 | SMTP que falla al enviar | Se registra | 201 igual; la cuenta existe; el fallo queda solo en el log |
| E3 | Una cuenta sin verificar y su enlace vigente | Abre el enlace en otro navegador, sin sesión, y pulsa «Confirmar mi correo» | 204; al entrar, `GET /auth/me` trae `email_verified_at` con la hora de la confirmación |
| E4 | Un enlace ya usado | Se vuelve a abrir | 422 `invalid_verification_token`; la cuenta no cambia |
| E5 | Un enlace con más antigüedad que la caducidad de D2 | Se abre | 422 `invalid_verification_token` |
| E6 | Un token inventado | Se envía a la confirmación | 422 `invalid_verification_token` |
| E7 | Una cuenta sin verificar con sesión | Pide el reenvío | 202; llega un enlace nuevo; el enlace anterior devuelve 422 |
| E8 | Sin sesión | Pide el reenvío | 401 `not_authenticated` |
| E9 | Una cuenta ya verificada | Pide el reenvío | 409 `email_already_verified` |
| E10 | Una cuenta que ya pidió 3 reenvíos en la última hora | Pide el 4.º | 429 `rate_limited` (cifras según D3) |
| E11 | Una cuenta sin verificar | Crea una empresa o inicia el cronómetro | 201, igual que una cuenta verificada |
| E12 | Una cuenta sin verificar en `/app/dashboard` | Navega a `/app/settings` | El aviso sigue visible con la acción de reenviar; se alcanza y se activa con el teclado |
| E13 | Una cuenta que acaba de verificar | Vuelve a `/app/*` | El aviso ya no aparece |
| E14 | Un enlace válido de la cuenta A abierto en un navegador con la sesión de la cuenta B | Se confirma | Se verifica la cuenta A (la del token), no la B; la sesión B no cambia |

### Fuera de alcance
- **Cambiar el correo desde Configuración:** hoy no existe (settings.spec.md · Cuenta; el campo es de solo lectura). Cuando llegue (unidad sin id todavía), deberá reiniciar la verificación. No hay nada que decidir aquí.
- **Bloquear funciones o borrar cuentas sin verificar** tras un plazo: la unidad dice «sin bloquear el uso». Purgar cuentas sin verificar tocaría la retención de datos de la política (texto legal) y sería otra unidad.
- **Reenvío sin sesión** («no me llegó el correo» desde `/login`): no hace falta, porque registrarse ya inicia sesión. Además abriría una vía de enumeración de cuentas.
- **Mostrar el estado de verificación en el panel de administración:** ADR-015 y admin.spec.md fijan qué campos se ven. Agregarlo es un cambio de `admin.spec.md` (unidad aparte, sin id).
- **Recordatorios automáticos** por correo para verificar: no los pide F1-04.
- **Cambios en `privacidad.astro` y `terminos.astro`:** no se tocan (perfil · Producción 5; ver D6).

### Decisiones abiertas
- D1. **¿Qué pasa con las cuentas que ya existen en producción?** Ninguna fuente lo dice.
  - a) Quedan **sin verificar** (`NULL`, sin relleno) y también ven el aviso hasta confirmar. La migración es aditiva y sin `UPDATE`, igual que se hizo con `terms_accepted_at` en la 0002.
  - b) Se marcan **verificadas** en la migración (relleno con un `UPDATE`). Es una migración riesgosa (perfil · Producción 2: hay que lanzar `backup` antes del merge) y deja como verificados correos que nunca se comprobaron.
  - c) Quedan sin verificar pero **sin aviso** (se distinguen por la fecha de creación). Agrega una regla especial y no comprueba nada.
  - **Recomendación: a).** Es la única que cumple el objetivo con las cuentas reales, cuyos correos tampoco están comprobados, y mantiene la migración aditiva y sin riesgo. Son pocas cuentas en beta y verificar les cuesta un clic.
  — **Respuesta:** a) Quedan sin verificar (`NULL`, sin relleno) y ven el aviso. Migración aditiva, sin `UPDATE`.
- D2. **¿Cuánto dura el enlace de verificación?**
  - a) 24 horas.
  - b) 60 minutos, como el de recuperación (ADR-010).
  - c) 7 días.
  - **Recomendación: a) 24 h.** No es una credencial de acceso como el de recuperación: solo prueba que el buzón existe. Además, la persona suele abrir el correo más tarde. Si se hace configurable como `password_reset_ttl_minutes`, cuenta como variable nueva y se documenta (perfil · Producción 4), con un valor por defecto que no obliga a tocar Render.
  — **Respuesta:** a) 24 horas.
- D3. **Límite del reenvío.**
  - a) 3 por cuenta por hora.
  - b) 5 por cuenta e IP cada 15 minutos, como «olvidé mi contraseña».
  - c) 1 por minuto y 5 por día por cuenta.
  - **Recomendación: a).** Exige sesión, así que la clave natural es la cuenta. Tres bastan para «no me llegó» y protegen la cuota diaria del plan gratuito del proveedor de correo (presupuesto 0). La cifra exacta de esa cuota no está confirmada con la documentación actual de Brevo. AC-AUTH-20 está escrito con esta opción: si eliges otra, se ajusta su cifra.
  — **Respuesta:** a) 3 por cuenta por hora.
- D4. **¿Abrir el enlace confirma solo, o pide un clic?** Algunos clientes de correo abren los enlaces por su cuenta para analizarlos.
  - a) La página **confirma sola al cargar** y muestra el resultado (éxito, enlace vencido o usado con la acción de reenviar, y un botón para ir a la app o a entrar).
  - b) La página muestra un botón **«Confirmar mi correo»** y solo confirma al pulsarlo.
  - **Recomendación: a).** Es lo que espera la persona usuaria. El riesgo de que un analizador confirme por ella es bajo: solo tiene el enlace si el correo llegó a ese buzón, que es justo lo que se quiere probar.
  — **Respuesta:** b) La página muestra el botón «Confirmar mi correo» y solo confirma al pulsarlo (decisión del usuario, distinta de la recomendación; protege de analizadores de correo que abren enlaces).
- D5. **Texto, ubicación y comportamiento del aviso persistente.**
  - a) Una **franja compacta arriba del contenido** en todas las pantallas de `/app/*`, **sin botón de cerrar**, con el texto «Confirma tu correo: te enviamos un enlace a <correo>.» y el botón «Reenviar correo» (con confirmación en un aviso emergente y estado de espera tras el reenvío). Además, en Configuración → Cuenta, junto al correo, aparece «Sin verificar» o «Verificado».
  - b) Igual que a), pero **se puede cerrar** durante la sesión del navegador y vuelve a aparecer en la siguiente.
  - c) Solo en Dashboard y en Configuración.
  - **Recomendación: a).** «Persistente» en F1-04 descarta c), y b) deja de recordar justo a quien lo cierra. Una franja compacta no estorba el cronómetro (PRODUCT.md, principio 4). El texto final y el diseño los fija la fase de diseño.
  — **Respuesta:** a) Franja compacta fija arriba en `/app/*`, sin botón de cerrar, con «Reenviar correo»; estado «Sin verificar»/«Verificado» en Configuración → Cuenta. **Ajuste en la parada de diseño (2026-12-20):** arriba de la hoja y se desplaza con el contenido (no *sticky*).
- D6. **¿Hay que tocar la política de tratamiento de datos?** El correo de verificación es un correo transaccional nuevo, y la fecha de verificación es un dato nuevo de la cuenta.
  - a) **No.** La política ya declara «correos transaccionales, como la recuperación de contraseña» enviados por Brevo, y la fecha de verificación es un metadato de la cuenta que ya se declara.
  - b) Sí, una mención explícita de la verificación. Exige tu pedido expreso (perfil · Producción 5) y valorar si es un cambio sustancial.
  - **Recomendación: a).** La redacción con «como» ya cubre otros correos transaccionales. Esta unidad no toca los textos legales. Si quieres la mención, va en una unidad aparte, pedida por ti.
  — **Respuesta:** a) No se toca la política de privacidad.

### Restricciones técnicas
- Migración **aditiva en un paso**, sin `UPDATE` si D1 = a). Con D1 = b), la migración es riesgosa y hay que lanzar `backup` antes del merge. (perfil · Producción 1 y 2; CLAUDE.md)
- **API compatible hacia atrás:** el frontend desplegado no puede romperse. Solo se agregan campos y endpoints. (perfil · Producción 3)
- El envío usa el SMTP ya configurado (`SMTP_*`, `MAIL_FROM`), en segundo plano. Sin SMTP en desarrollo, el enlace va al log (ADR-010). Mailpit en local (perfil · Entorno).
- Tokens de 256 bits; en la BD solo su hash; un solo uso. (ADR-010; security-architecture.md)
- Límite de intentos con la infraestructura de `rate_limit_hits`. (security-architecture.md · Fuerza bruta; roadmap L-10)
- Peticiones que modifican: verificación de `Origin` y cuerpos JSON. (ADR-004; AC-AUTH-14)
- Sin servicios de pago nuevos ni sondeos que toquen la BD. (perfil · Producción 8)
- Si aparece una variable de entorno nueva, se documenta en `config.py`, `backend/.env.example`, `render.yaml`, `docs/deployment.md` y el README. (perfil · Producción 4)
- Textos de interfaz y del correo en español de Colombia; códigos de error en inglés `snake_case`. (perfil · Idioma)

### Criterios del cambio (copia textual de la spec viva)
- AC-AUTH-18. Registrar con `accept_terms: true` devuelve 201 con la cookie y `email_verified_at: null` en el usuario, y envía al correo registrado un mensaje con un enlace de verificación de un solo uso; si el envío del correo falla, el registro igual devuelve 201 y la cuenta queda creada
- AC-AUTH-19. Confirmar con un token de verificación válido, con o sin sesión, devuelve 204 y desde entonces `GET /auth/me` devuelve `email_verified_at` con el instante de la confirmación; repetir con el mismo token, o usar uno expirado o inventado, devuelve 422 `invalid_verification_token` y no cambia la cuenta
- AC-AUTH-20. Pedir el reenvío con la sesión de una cuenta sin verificar devuelve 202, envía un enlace nuevo e invalida los anteriores; sin sesión devuelve 401; con la cuenta ya verificada devuelve 409 `email_already_verified`; la 4.ª petición de la misma cuenta dentro de una hora devuelve 429 `rate_limited`
- AC-AUTH-21. Una cuenta sin verificar inicia sesión y usa los endpoints protegidos igual que una verificada (por ejemplo, crear una empresa devuelve 201)
- AC-AUTH-22. El token de verificación solo se guarda como hash: ninguna columna de la base de datos contiene el token que viaja en el enlace, y ninguna respuesta de la API lo incluye
- AC-AUTH-23. (E2E) Tras registrarse, `/app/dashboard` y `/app/settings` muestran el aviso persistente de correo sin verificar con la acción de reenviar; después de abrir el enlace del correo y pulsar «Confirmar mi correo», el aviso ya no aparece; la pantalla con el aviso pasa axe WCAG 2.2 AA

### Fases
- **Diseño: aplica.** Hay un componente nuevo (el aviso persistente del shell de `/app/*`) y una pantalla nueva (la página pública a la que lleva el enlace, con sus estados de éxito, enlace vencido o usado y carga), además del estado del correo en Configuración → Cuenta. Se diseña en Figma `LgsfKmELcmEVc6WxqhLR9D`, en una página nueva, en escritorio y móvil.
- **Visual: aplica.** Cambian pantallas y textos de interfaz.
- **Mutación: aplica** en el backend (pytest) y en la lógica de frontend con Vitest si la hay.

## 2. Diseño

### Diseño visual
Figma `LgsfKmELcmEVc6WxqhLR9D`, página **11 · Verificación del correo** (`92:6661`):
https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D/?node-id=92-6661. Tamaños: escritorio 1440 y
móvil 390.
- **Aprobado:** 2026-12-20 (con las tres decisiones: aviso que se desplaza con el contenido, espera de 60 s entre reenvíos en la interfaz, tono aviso y no Solar).

| Pantalla · estado | Escritorio | Móvil |
|---|---|---|
| Aviso (componente, 5 estados: Reposo, Enviando, Enviado, Límite alcanzado, Error) | `93:4013` (variantes `93:3861`, `93:3876`, `93:3891`, `93:3904`, `93:3917`) | variantes `93:3938`, `93:3951`, `93:3966`, `93:3979`, `93:3992` |
| Aviso con correo largo | `96:3973` | `96:3962` |
| Dashboard con aviso en reposo | `92:6662` | `92:8255` |
| Reenvío enviado (aviso emergente «Correo enviado») | variante `93:3891` | `92:8390` |
| Configuración · Sin verificar (chip + «Reenviar correo») | `92:6943` | `95:4013` |
| Configuración · Verificado | `92:7134` | `98:3962` |
| `/verify-email` · listo para confirmar | `92:7325` | `92:8525` |
| `/verify-email` · confirmando | `92:7511` | `98:4091` |
| `/verify-email` · confirmado | `92:7697` (con sesión: «Ir a Horbit») | `92:8600` (sin sesión: «Iniciar sesión») |
| `/verify-email` · enlace vencido o usado | `92:7883` (con sesión: «Enviarme un enlace nuevo») | `92:8675` (sin sesión) |
| `/verify-email` · error de red | `92:8069` | `92:8750` |
| Notas para desarrollo · correo de referencia | `96:3951` · `96:3938` | — |

**Reutilizado:** shell y `AuthLayout` (espacio + papel), `Botón` (Principal MD, Secundario SM),
campos de Configuración, aviso emergente, tokens `warning`, `success`, `danger`, `ink`, estilos
`UI/*` y `Display/*`. **Nuevo:** `Aviso de verificación`
(`93:4013`), `Estado del correo` (chip, `93:4024`), `Spinner orbital` (`93:3858`, el de
02-movimiento).

**Decisiones visuales**
- Aviso en tono **aviso** (`warning-soft` + borde `warning` al 35 %, texto tinta). Descartado Solar
  (regla del Sol: solo lo vivo), peligro (no es un error) y superficie blanca (se confunde con las
  tarjetas).
- Aviso como **primer hijo de la hoja**, sobre el título, sin cerrar; se desplaza con el
  contenido. Descartado *sticky*: en móvil ocuparía unos 150 px fijos y
  taparía el foco (WCAG 2.4.11). **Aprobado por el usuario (2026-12-20):** reemplaza el «fija arriba» de D5; el aviso va arriba y se desplaza con el contenido.
- Tras reenviar: texto de estado en el aviso, aviso emergente «Correo enviado» y espera de 60 s
  («Reenviar en 0:58»). Descartado reenviar sin espera: un doble clic gasta el límite de 3 por hora.
  **Aprobado por el usuario (2026-12-20):** espera de 60 s entre reenvíos, solo en la interfaz; el límite de 3 por hora sigue en el backend.
- Límite (429) y error viven dentro del aviso: no desaparecen solos como un aviso emergente.
- `/verify-email` sobre `AuthLayout`. Descartado dentro del shell: debe funcionar sin sesión.
- Chip junto a la etiqueta «Correo», con icono y texto. Descartado dentro del campo: el campo de
  solo lectura se lee como deshabilitado. Etiqueta «Correo» pasa a `ink-2` (antes 2,4:1).
- Configuración sin verificar: «Reenviar correo» (Secundario SM) junto a la ayuda, con el estado
  del aviso.
- «Confirmando…» usa el estado de carga del `Button` existente (opacidad 0,45 + spinner).

**Movimiento.** El aviso aparece y desaparece sin animación (sin salto de layout). Cambio del texto
de estado: opacidad 120 ms. Spinner: giro lineal 900 ms, visible tras 400 ms. Aviso emergente: el
existente (400 ms entrada, 200 ms salida). Con movimiento reducido: spinner quieto con
«Enviando…»/«Confirmando…» y aviso emergente solo con opacidad.

**Accesibilidad.** Contrastes: tinta sobre `#FFF0CC` 17:1; texto secundario 8,9:1; error 5,1:1;
chip «Sin verificar» 4,9:1; «Verificado» 4,6:1. Aviso `role="region"` con nombre «Verificación del
correo». El estado se anuncia en `role="status"` (la cuenta atrás no se anuncia cada segundo).
Orden de tabulación: saltar al contenido → «Reenviar correo» → contenido. Foco Solar de 2 px.
Botones de 44 px en táctil; en móvil el del aviso ocupa todo el ancho. En `/verify-email`, al
cambiar de estado el foco va al `h1` (tabindex -1). Correo largo: corte con
`overflow-wrap: anywhere`.

### Decisiones
| Decisión | Elegida | Descartada | Por qué |
|---|---|---|---|
| Token | Tabla `email_verification_tokens`, calcada del reset | Columnas en `users`; tabla del reset | El reset borra todos los tokens del usuario; en `users` el hash quedaría junto a lo que leen panel y exportación |
| Forma | 256 bits, `sha256` en BD, `used_at`, `FOR UPDATE` | Token firmado sin estado | Restricción de la spec (ADR-010, un solo uso) |
| Caducidad | Constante `timedelta(hours=24)` | Variable de entorno | D2; sin variable no se toca `render.yaml` |
| Envío | En la transacción del registro; correo por `BackgroundTasks` | Síncrono | Restricción de la spec (R1) |
| Reenvío | 409 antes del limitador; 3/h por `user:<id>` | Contar verificadas | D3 |
| Confirmación | Sin limitador | 10/IP como el reset | 256 bits no se adivinan; ningún criterio lo pide |
| Aviso | Solo si `email_verified_at === null` (campo opcional) | `!email_verified_at` | Pages despliega antes que Render: sin el campo, no hay aviso |
| Estado del reenvío | `mutationKey` + `useMutationState`, espera desde `submittedAt` | Estado local o contexto nuevo | El aviso y Configuración lo comparten; sobrevive al cambiar de ruta |
| Espera 60 s | Solo en la interfaz | En el backend | Restricción de la spec (parada de diseño) |
| `/verify-email` | Componente propio sobre `AuthLayout` (`heading` opcional) | Reutilizar `AuthForm` | No hay campos; el diseño pide un `h1` por estado |
| Chip y spinner | Prop `badge` de `Field`; `Spinner` de `Button.tsx` | Chip en `<label>`; spinner nuevo | No altera el nombre accesible; el spinner ya es el orbital |
| Enlace en E2E | Helper `uv run python -c` que lo emite (como `grantAdmin`) | Mailpit en CI | Sin tocar `ci.yml`; el correo lo cubre pytest |

### Archivos por área
| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| Migración | `backend/alembic/versions/0005_email_verification.py` (**confirmar_editar**) | crear | 18, 19, 22 |
| users | `backend/app/modules/users/models.py`, `schemas.py` | modificar | 18, 19 |
| auth | `backend/app/modules/auth/{models,service,router,schemas}.py` | modificar | 18–22 |
| core | `backend/app/core/rate_limit.py`, `backend/app/models.py` | modificar | 20, 22 |
| api | `frontend/src/app/api/{types,hooks}.ts` | modificar | 20, 23 |
| shell | `frontend/src/app/features/shell/verification.ts`, `EmailVerification.tsx` | crear | 20, 23 |
| shell, settings, ui | `AppShell.tsx`, `SettingsPage.tsx`, `ui/Field.tsx` | modificar | 23 |
| acceso | `frontend/src/pages/verify-email.astro`, `components/auth/VerifyEmail.tsx` | crear | 19, 23 |
| acceso | `layouts/AuthLayout.astro`, `frontend/astro.config.mjs` (sitemap) | modificar | 23 |

### Interfaces
**BD:** `users.email_verified_at timestamptz NULL`. `email_verification_tokens`: mismas columnas que `password_reset_tokens` (`user_id` FK `ON DELETE CASCADE` con índice, `token_hash CHAR(64) UNIQUE`, `expires_at`, `used_at NULL`, `created_at`).

**Servicio (`auth/service.py`):**
- `register(...) -> tuple[User, str, str]` (usuario, token de sesión, enlace).
- `issue_email_verification(db, user) -> str`: borra los previos; devuelve `{frontend_url}/verify-email?token=…`; sin commit.
- `send_verification_email(to, link) -> None`: «Confirma tu correo de Horbit», válido 24 horas.
- `confirm_email(db, token) -> None`: inexistente, usado o vencido → `field_error("token", …, code="invalid_verification_token")`; fija `email_verified_at` solo si es `NULL`.
- `resend_email_verification(db, user) -> tuple[str, str]`: `Conflict(code="email_already_verified")`, luego `email_verification_resends.hit_and_check(f"user:{user.id}")`.

**HTTP:** `POST /auth/email/verify` `{token}` (`VerifyEmailIn`, 10–200), público → `204` · `422 invalid_verification_token`. `POST /auth/email/resend` (sesión) → `202 MessageOut` · `401` · `409 email_already_verified` · `429`. `UserOut.email_verified_at: datetime | None`.

**Limitador:** `email_verification_resends` (`max_hits=3`, `window_seconds=3600`) en `ALL_LIMITERS`.

**Frontend:** `User.email_verified_at?: string | null`; `useResendVerification()` con `mutationKey: ['auth','resend-verification']` (un 409 invalida `keys.me`); `verification.ts`: `RESEND_COOLDOWN_MS = 60_000`, `resendView(latest, now) -> { phase: 'idle'|'sending'|'sent'|'limited'|'error'; secondsLeft }`, `formatCountdown(58) === '0:58'`; `EmailVerification.tsx`: `EmailVerificationBanner`, `ResendVerificationButton`, `EmailStatusChip`; `VerifyEmail.tsx`: estados `ready|confirming|done|invalid|network`, sesión por `GET /auth/me` con `quietUnauthorized`; `Field.badge?`; `AuthLayout.heading?`.

**Movimiento:** opacidad 120 ms `ease` en el texto de estado, solo al cambiar de fase (no cada segundo); igual con movimiento reducido.

### Migración
`0005`, aditiva en un paso: columna nula + tabla nueva, sin `UPDATE` (D1). No es riesgosa.

### Dependencias nuevas
Ninguna.

### Estrategia de pruebas
| Criterio | Prueba (archivo) | Qué afirma | Tipo |
|---|---|---|---|
| AC-AUTH-18 | `backend/tests/integration/test_auth.py` | 201, `email_verified_at` nulo, correo con `/verify-email?token=`; con `smtplib.SMTP` que lanza `OSError`: 201 y `me` 200 | integración |
| AC-AUTH-19 | `test_auth.py` | 204 con y sin cookie; instante = `freeze_now`; repetido, vencido (+24 h 1 s) o inventado → 422 y sigue nulo; E14 | integración |
| AC-AUTH-20 | `test_auth.py`; `test_security.py` (`PROTECTED`) | 202 y el enlace viejo da 422; 401; 409; tres 202 y luego 429 | integración |
| AC-AUTH-21 | `test_auth.py` | Sin verificar: login 200, empresa 201 | integración |
| AC-AUTH-22 | `test_auth.py` | `SELECT t::text` de `email_verification_tokens` y `users` sin el token; `token_hash == sha256`; ninguna respuesta lo trae | integración |
| 20, 23 (lógica) | `frontend/src/app/features/shell/verification.test.ts` | Fases, borde de 60 s, 429 → `limited`, `0:58` | Vitest |
| AC-AUTH-23 | `frontend/e2e/auth.spec.ts`, `a11y.spec.ts`, `verificationLink(email)` en `support.ts` | Región «Verificación del correo» con «Reenviar correo» en dashboard y Configuración; tras «Confirmar mi correo» desaparece; axe con aviso y en `/verify-email` | E2E |

Se ajusta `test_forgot_password_does_not_reveal_accounts` (ahora llega también el correo de verificación). Mutación: backend y `verification.ts`.

### ADR candidatos
- ADR-016: verificación del correo no bloqueante; token en tabla propia, 24 h, reenvío 3/h (amplía ADR-010).

### Conceptos que se aprenden
- Migración aditiva: una columna nula sin relleno no toca filas existentes.
- El token en claro solo viaja en el correo; la BD guarda su hash.
- `FOR UPDATE` hace real el «un solo uso» ante dos clics simultáneos.
- El frontend tolera un backend que aún no envía el campo nuevo.

## 3. Tareas
- [x] T1. [tester] Pruebas en rojo de AC-AUTH-18…23 → `backend/tests/integration/test_auth.py`, `test_security.py` (`PROTECTED`), ajuste de `test_forgot_password_does_not_reveal_accounts`; `frontend/src/app/features/shell/verification.test.ts`; `frontend/e2e/auth.spec.ts`, `a11y.spec.ts` y el helper `verificationLink` de `support.ts`
- [x] T2. [desarrollador] Migración `0005` (aditiva) + `User.email_verified_at` + modelo `EmailVerificationToken` registrado en `app/models.py` (área: backend users/auth) → AC-AUTH-18, 19, 22
- [x] T3. [desarrollador] Servicio, schemas y router de verificación y reenvío; emisión en `register`; limitador en `ALL_LIMITERS`; `UserOut.email_verified_at` (área: backend auth/core) → AC-AUTH-18…22
- [x] T4. [desarrollador] `types.ts`, `useResendVerification` en `hooks.ts`, `verification.ts` (área: frontend api/shell) → AC-AUTH-20, 23
- [x] T5. [desarrollador] `EmailVerification.tsx` (aviso, botón, chip) y el aviso como primer hijo del contenido en `AppShell.tsx` (área: frontend shell) → AC-AUTH-23
- [x] T6. [desarrollador] Chip y «Reenviar correo» en Configuración → Cuenta; prop `badge` en `Field` (área: frontend settings/ui) → AC-AUTH-23
- [x] T7. [desarrollador] `/verify-email` (`verify-email.astro`, `VerifyEmail.tsx`, `heading` opcional en `AuthLayout`, fuera del sitemap en `astro.config.mjs`) (área: frontend acceso) → AC-AUTH-19, 23

## 4. Cierre
- **ADR escrito:** ADR-016 (verificación del correo no bloqueante; amplía ADR-010, que lleva su línea de actualización).
- **Documentación actualizada:** `api-contracts.md`, `database-design.md`, `security-architecture.md`, `roadmap.md` (F1-04 ✅). Sin variables de entorno nuevas ni cambios en README o `docs/deployment.md`; migración `0005` aditiva.
- **Pendiente para otras unidades:** cambiar el correo desde Configuración (deberá reiniciar la verificación); mostrar el estado en el panel de administración (cambia `admin.spec.md`); la mención de la verificación en la política de datos, solo si el usuario la pide.
- **Resultado de la verificación (2026-12-20):** PASS CON ADVERTENCIAS. Los 6 criterios (AC-AUTH-18…23) cumplidos con evidencia de la corrida: pytest 287 passed, vitest 133 passed, ruff, format, mypy, prettier y build en verde, migración 0005 con ida y vuelta correcta, E2E 22 de 23 (el restante, `a11y.spec.ts > pantallas de la app con datos`, agotó los 30 s con la suite completa y pasó solo en 16,9 s). Fase visual a 375, 768, 1280 y 1920 px sin desbordes y con consola limpia. Pendiente: desvíos de diseño no comparados con Figma (textos del aviso y `/verify-email`; etiqueta «Correo» sin `ink-2`), la prueba lenta de a11y y la skill `review-animations`, que solo el usuario puede invocar. Detalle en `.sdd/trabajo/F1-04/verify.md`.
