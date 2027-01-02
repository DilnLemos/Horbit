# Hoja de ruta — Horbit

**Fecha:** 3 de diciembre de 2026 · **Estado de partida:** [`../PROJECT_STATUS.md`](../PROJECT_STATUS.md)

Actualizado el 3 de diciembre de 2026.

Este documento responde tres preguntas: si Horbit ya es un MVP desplegable, qué falta para lanzarlo y qué se puede construir después, incluida una propuesta de suscripciones para desbloquear funciones extra.

Tamaños: **S** (≤ 1 día), **M** (2–4 días), **L** (1–2 semanas). Son estimaciones de orden de magnitud, no compromisos.

---

## 1. ¿Es ya un MVP desplegable?

**Como producto, sí. Como servicio público, todavía no.**

Lo que está listo:

- Los ocho módulos del alcance (autenticación, empresas, actividades, tiempo, calendario, dashboard, reportes con PDF, configuración) más la landing.
- La validación a ciegas dio **APTO**: 80/80 criterios de aceptación y aislamiento entre usuarios verificado.
- Comprobado el 3 de diciembre de 2026: **213 pruebas de backend** y **88 de frontend** pasan, el E2E con axe pasa (16), y `npm run build` compila.

Lo que impide abrirlo a usuarios reales (bloque 0, más abajo):

1. **El rediseño 2026 está cerrado y commiteado** (L-01). La ronda de revisión incluyó E2E con axe, pruebas unitarias y compilación.
2. **No hay infraestructura de producción.** `docker-compose.yml` solo levanta PostgreSQL y Mailpit para desarrollo. No hay Dockerfile, proxy, CI, copias de seguridad ni monitorización.
3. **El cumplimiento legal mínimo en Colombia está casi resuelto.** Horbit guarda datos personales (correo, nombre, clientes, ingresos), así que la Ley 1581 de 2012 y el Decreto 1377 de 2013 exigen una política publicada, la autorización expresa al registrarse y un canal para ejercer derechos. Ya existen la política (`/privacidad`), los términos (`/terminos`), la casilla de consentimiento (L-08) y la eliminación y exportación de datos (L-09). Pendientes: el texto legal lo revisa un abogado, y la política necesita el teléfono y la dirección completa del responsable (Decreto 1377, art. 13).
4. **El correo transaccional es de desarrollo.** La recuperación de contraseña depende de un SMTP real con SPF y DKIM, o los correos caerán en spam.

Con el bloque 0 resuelto, Horbit puede lanzarse como beta pública gratuita.

---

## 2. Bloque 0 — Lanzamiento (obligatorio antes de abrir)

| ID | Tarea | Por qué | Tamaño |
|---|---|---|---|
| L-01 | ✅ Hecho. Cerrar el rediseño 2026: ronda de revisión completa (E2E + axe, Playwright a 375/768/1280/1920, `review-animations`, consola limpia) y commit. | No se despliega código sin verificar. | M |
| L-02 | ✅ Implementado (sin desplegar). `backend/Dockerfile` (uv, usuario sin privilegios, migraciones al arrancar, uvicorn con 1 worker y `--no-proxy-headers`) y `render.yaml`. El frontend se compila en Cloudflare Pages con `SITE_URL`. | Hoy no hay artefacto desplegable. | S |
| L-03 | ✅ Implementado (sin desplegar). Pages Function `frontend/functions/api/[[path]].ts` que reenvía `/api/*` a Render con `X-Horbit-Proxy-Secret` y `X-Horbit-Client-IP`; el backend rechaza en producción lo que no traiga el secreto (cierra H-01 en el nuevo diseño). | Lo exigen la cookie de sesión, la verificación de `Origin` y H-01. | S |
| L-04 | ✅ Implementado (sin probar en real). Migraciones al arrancar el contenedor; copia diaria cifrada con `age` en `.github/workflows/backup.yml` (artefacto de 30 días). Falta configurar los secretos y hacer el simulacro de restauración en una rama de Neon. | Sin copias, un fallo pierde el historial de cobros de los usuarios. | M |
| L-05 | ✅ Implementado en `.github/workflows/ci.yml` (verificado en local; falta la primera ejecución en GitHub y proteger `main`). CI (GitHub Actions): ruff, mypy, pytest contra PostgreSQL, vitest, `astro check`, Playwright. | Cada cambio queda verificado antes de llegar a `main`. | M |
| L-06 | ✅ Hecho. `/api/live` (sin base de datos) para Render y el ping; Sentry con `SENTRY_DSN` y datos personales filtrados. Monitor de UptimeRobot creado y DSN puesto en Render. | Enterarse de los errores antes que el usuario. | S |
| L-07 | ✅ Hecho. SMTP transaccional real con Brevo; los correos de recuperación de contraseña ya funcionan en producción. | La recuperación de contraseña depende de él. | S |
| L-08 | ✅ Hecho (texto legal pendiente de revisión por abogado). Páginas legales: política de tratamiento de datos (Ley 1581), términos de uso y casilla de autorización en el registro con fecha y versión guardadas. | Obligación legal. | M |
| L-09 | ✅ Hecho. **Eliminar cuenta** (Configuración → zona de peligro, con contraseña) y **exportar mis datos** (ZIP con CSV). | Derecho de supresión y confianza en el producto. | M |
| L-10 | ✅ Hecho. Límite de intentos en PostgreSQL (`rate_limit_hits`, migración 0003) con bloqueo consultivo por clave y transacción propia. | Render gratis reinicia el proceso y la memoria se perdía. | S |

**Decisión tomada (4 de diciembre de 2026): presupuesto 0 para la beta.** Frontend en Cloudflare Pages (una Pages Function reenvía `/api/*` a Render para conservar el mismo origen), backend en Render gratis (1 worker, se apaga tras 15 min sin tráfico), PostgreSQL 16 en Neon gratis (restauración de solo 6 h: la copia diaria cifrada la hace GitHub Actions), correo con Brevo por SMTP en el puerto 2525 (Render gratis bloquea 25, 465 y 587), ping y alerta con UptimeRobot y errores con Sentry. Sin dominio propio la beta va en `*.pages.dev` y el correo puede caer en spam; el dominio es el primer gasto recomendado al abrir al público. Detalles en `docs/deployment.md`.

---

## 3. Fase 1 — Después del lanzamiento: retención y calidad

Mejoras que hacen volver al usuario cada día. Ninguna depende de las suscripciones.

| ID | Tarea | Valor | Tamaño |
|---|---|---|---|
| F1-01 | ✅ Hecho. Fuente TTF incrustada en el PDF (Geist, en lugar de DejaVu o Archivo). | Cualquier carácter se dibuja (limitación H-7). | S |
| F1-02 | ✅ Parcial: la animación de salida solo funciona si el diálogo cambia su prop `open`; la mayoría se desmonta al cerrarse. Ver la limitación en `PROJECT_STATUS.md`. | Cierra una limitación conocida. | S |
| F1-03 | ✅ Parcial: `TimerProvider` (11 pruebas) y pruebas de diálogo hechas. Falta E2E con otra zona horaria. | Deuda de pruebas registrada. | M |
| F1-04 | ✅ Hecho. Verificación del correo al registrarse: enlace de un solo uso (24 h), aviso persistente en `/app/*` con reenvío (3 por hora) y estado en Configuración; no bloquea el uso (ADR-016, migración 0005). | Correos de recuperación que llegan y menos cuentas falsas. | S |
| F1-05 | ✅ Hecho. Aviso de cronómetro encendido (pantalla, campana y correo; 2 h por defecto) y correo diario opcional de bloques planificados sin registrar, configurables en Configuración (ADR-017, migración 0006). | Evita registros olvidados, el error más caro. | M |
| F1-06 | Atajos de teclado globales (iniciar o parar el cronómetro, nuevo registro, buscar). | Principio 4: acciones frecuentes a un clic. | S |
| F1-07 | PWA instalable con cronómetro accesible desde el móvil. | Uso móvil inferido en PRODUCT.md. | M |
| F1-08 | Importar CSV (desde hojas de cálculo o Toggl/Clockify). | Quita la barrera de entrada a quien ya lleva sus horas. | M |
| F1-09 | Analítica de producto respetuosa con la privacidad (Plausible o Umami) y embudo registro → primer registro → primer PDF. | Medir antes de decidir precios. | S |
| F1-10 | 🟡 En curso: el canal de feedback dentro de la app está construido (ADR-021), con los textos legales fechados el 2026-12-31, sin publicar. La página de estado sigue pendiente. Página de estado y canal de feedback dentro de la app. | Aprender de los primeros usuarios. | S |
| F1-11 | ✅ Hecho. Acceso al perfil desde el avatar y el nombre de la cuenta, abajo a la izquierda del panel (PR #5). | Llegar a Configuración en un clic. | S |
| F1-13 | ✅ Hecho (sin publicar en producción), dentro de F1-22: la actividad se elige primero por empresa, con recientes y búsqueda. Rediseñar la interfaz de selección de tareas al asignar horas. | Registrar horas más rápido y con menos errores al elegir la tarea. | — |
| F1-14 | ✅ Hecho (sin publicar en producción). Prioridad y estados con color, «Completada» pasa a «En aprobación», orden manual y filtro de un solo estado (ADR-019, migración 0008). Prioridad de las tareas (alta, media, baja): la lista se ordena sola por prioridad (alta, luego media, luego baja), y además el usuario puede reordenar a mano en la propia lista, sin importar la prioridad (por ejemplo, subir una tarea baja al primer lugar). | Ver primero lo importante sin perder el control del orden. | — |
| F1-15 | Ajustar el diseño de las órbitas: hoy en algunos casos los planetas se sobreponen al sol. Se revisarán todos los escenarios al planificarla. | La visualización principal se ve bien con cualquier cantidad de datos. | — |
| F1-16 | ✅ Hecho (sin publicar en producción). En móvil, cuando guardar un formulario falla, una notificación baja desde arriba y se va sola a los 7 s; se suma al panel de error del final, no lo reemplaza. | El usuario se entera del error y sabe qué corregir. | — |
| F1-17 | Objetivo salarial por empresa: cada empresa tiene un ingreso mensual esperado, y el dashboard principal muestra un resumen del objetivo mensual sumando todas las empresas de la misma moneda (un apartado por moneda si hay varias). Ver «Decisiones abiertas» 6. | Saber cuánto falta para la meta del mes. | — |
| F1-18 | Varios idiomas en Horbit, empezando por el inglés. Prioridad lejana. Ver «Decisiones abiertas» 7. | Abrir Horbit a usuarios fuera de Colombia. | — |
| F1-19 | ✅ Hecho (sin publicar en producción). Planetas de empresa en pastel, con textura, luz y sin órbita; el logo y las órbitas quedan diseñados para F1-23 y F1-15 (ADR-022). Planear el rediseño del estilo de los planetas de Horbit. | Identidad visual más propia en la pieza central de la app. | — |
| F1-20 | Rediseñar las animaciones de la landing page. | Mejor primera impresión. | — |
| F1-21 | ✅ Hecho (sin publicar en producción). La persona envía sus horas a la empresa para que las apruebe antes de la cuenta de cobro: reporte de horas en PDF, cuenta de cobro resumida, firmas opcionales y enlace temporal de solo lectura (ADR-018, migración 0007). El enlace es gratis en la beta; se reevalúa con los planes (4.2 y P-09 lo marcan como Pro). | La empresa revisa y aprueba antes de cobrar, sin sorpresas. | — |
| F1-22 | ✅ Hecho (sin publicar en producción): selectores, calendario y selector de hora con el diseño de Horbit, que incluyen F1-13 y estos detalles (ADR-020). Igualar con Figma tres detalles de Actividades que quedaron de F1-14: color e iconos en la lista abierta del selector de estado de cada fila, los botones de «Registrar horas» y «+» en móvil, y la columna «Fecha límite» entre 1024 y 1280 px. Es la siguiente tarea que pidió el responsable del producto. | La pantalla queda como el diseño aprobado. | — |
| F1-23 | ✅ Hecho (sin publicar en producción). Rediseñar el logo de Horbit: planeta con anillo en la app, las páginas públicas, el favicon, la imagen para redes y el PDF, y el sol de los sistemas de órbitas (ADR-022; diseño aprobado el 2027-01-01). | La marca y los planetas de empresa comparten el mismo estilo. | — |

F1-11 a F1-23 son ideas del responsable del producto (incluidas peticiones de usuarios cercanos) para la primera versión pública. Están sin planificar: el tamaño (—) y el detalle se fijan en su planificación.

---

## 4. Fase 2 — Suscripciones (Horbit Pro)

### 4.1 Principios

1. **Lo esencial es gratis para siempre:** cronómetro, registros, calendario, dashboard y el PDF del mes. Horbit compite con hojas de cálculo gratuitas, y el plan gratuito tiene que resolver el problema completo.
2. **Pro vende comodidad, imagen profesional y escala.** No cobra por precisión: el cálculo exacto es la promesa de la marca.
3. **Nunca se secuestran datos.** Al bajar de plan nada se borra. Lo que excede el límite queda en solo lectura, y exportar los datos funciona en todos los planes (L-09).
4. **El backend es la única autoridad.** El frontend muestra candados y ofertas, pero cada límite se aplica en la API, igual que el dinero (ADR-006).

### 4.2 Propuesta de planes

| | **Gratis** | **Pro** |
|---|---|---|
| Empresas activas | 2 | Ilimitadas |
| Cronómetro, registros, calendario, dashboard | ✓ | ✓ |
| Reportes | Mes actual y anterior | Todo el histórico y rangos libres |
| PDF de cuenta de cobro | ✓ con pie «Hecho con Horbit» | Sin marca, con **logo propio, NIT/CC, datos bancarios y plantillas** |
| Exportar datos (CSV/ZIP) | ✓ | ✓ |
| Exportar reportes a Excel | — | ✓ |
| Recordatorios (F1-05) | Básicos | Personalizables |
| Metas de ingresos mensuales por empresa | — | ✓ |
| Enviar la cuenta de cobro al cliente por correo desde Horbit | ✓ | ✓ |
| Enlace público de solo lectura del reporte para el cliente (enlace temporal) | — | ✓ |
| Sincronización con Google Calendar | — | ✓ |
| Planificación de actividades repetitivas por bloques | — | ✓ |
| Selector de color de las empresas en dos modos: los colores por defecto de Horbit (los actuales) y un círculo cromático para elegir el color a mano. | — | ✓ |

**Precio (hipótesis por validar, no publicar todavía):** Pro mensual alrededor de COP 19.900 y anual alrededor de COP 199.000 (dos meses gratis), con 14 días de prueba de Pro sin tarjeta para cada cuenta nueva. Hay que validar el precio con los primeros usuarios y con la analítica (F1-09) antes de publicarlo. PRODUCT.md prohíbe inventar precios en la landing.

Un plan **Equipos** (varios usuarios por cuenta, roles, reportes consolidados) queda para la fase 3. Exige multiusuario, que hoy está fuera del alcance.

### 4.3 Pasarela de pago

El mercado inicial es Colombia. El freelancer colombiano paga con tarjeta débito o crédito, Nequi o PSE.

| Opción | Cobro recurrente | Ventajas | Inconvenientes |
|---|---|---|---|
| **Mercado Pago Suscripciones** | Lo gestiona la pasarela: planes y `preapproval` con reintentos y webhooks. | Menos código: Horbit no programa los cobros. Pasarela conocida en Colombia. | Medios recurrentes centrados en tarjeta. Horbit emite su propia factura electrónica. |
| **Wompi (Bancolombia)** | Fuentes de pago tokenizadas (tarjeta, cuentas Bancolombia, Nequi, Daviplata). **Horbit programa los cobros.** | Admite Nequi, el medio más usado por el público objetivo. | Hay que construir el programador de cobros, los reintentos y el dunning. Horbit emite la factura electrónica. |
| **Paddle (Merchant of Record)** | Suscripciones completas, portal del cliente e impuestos. | Paddle es el vendedor legal: liquida impuestos y emite los recibos. Sirve para salir fuera de Colombia. Precios en COP. | Comisión mayor que una pasarela local. Pocos medios locales. Los pagos al vendedor no llegan en COP. |
| Stripe | — | — | No admite comercios con sede en Colombia de forma directa (solo con una empresa en EE. UU.). Descartado salvo cambio de estructura legal. |

**Recomendación:** empezar con **Mercado Pago Suscripciones**, porque la recurrencia y los reintentos los gestiona la pasarela y es la integración más pequeña. Si los datos muestran que se pierden ventas por no aceptar Nequi, añadir Wompi. Si Horbit sale de Colombia, evaluar Paddle.

**A consultar con un contador antes de cobrar:** si Horbit vende como persona natural o como empresa, la responsabilidad de IVA y la obligación de emitir **factura electrónica DIAN** por cada cobro de suscripción. Con Mercado Pago o Wompi esa factura la emite Horbit, por ejemplo con un proveedor como Alegra o Siigo. Con Paddle no hace falta, porque Paddle es el vendedor.

### 4.4 Diseño técnico

Encaja en el monolito modular actual (ADR-001) como un módulo `backend/app/modules/billing/`.

**Datos (migración de Alembic):**

- `subscriptions`: `user_id` (único), `plan` (`free` | `pro`), `status` (`trialing` | `active` | `past_due` | `canceled` | `expired`), `provider`, `provider_subscription_id` (único), `current_period_end`, `cancel_at_period_end`, `trial_ends_at` y marcas de tiempo.
- `billing_events`: `provider`, `provider_event_id` (único, para la idempotencia), `type`, `payload` (JSONB), `processed_at`.
- Un usuario sin fila es `free`. La prueba se crea al registrarse.

**Derechos de uso (entitlements):**

- Una sola función `effective_plan(user, now)` decide el plan vigente según el estado: `active` o `trialing` dentro del período, y `past_due` con 7 días de gracia.
- Un mapa fijo `FEATURES = {"unlimited_companies": "pro", "pdf_branding": "pro", ...}` y una dependencia de FastAPI `require_feature("pdf_branding")` que responde `402 plan_required` con un mensaje en español.
- Los límites con contador (2 empresas activas) se comprueban en el servicio de empresas, dentro de la misma transacción que la creación o la reactivación. Así dos peticiones simultáneas no pueden superar el límite (bloqueo de la fila del usuario).
- `GET /api/auth/me` añade `plan`, `features` y `limits` para que el frontend pinte los candados.

**Flujo de pago:**

1. `POST /api/billing/checkout` crea la suscripción en la pasarela y devuelve la URL de pago.
2. La pasarela redirige a `/app/settings?plan=…`. El frontend no concede nada: solo muestra «procesando» y consulta `/me`.
3. `POST /api/billing/webhook` es el **único** punto que cambia el estado. Verifica la firma, guarda el evento con `provider_event_id` único (los reintentos no se procesan dos veces), vuelve a consultar el estado en la API de la pasarela y actualiza `subscriptions`.
4. Cancelar deja `cancel_at_period_end = true` y conserva Pro hasta `current_period_end`.
5. Una tarea diaria pasa a `expired` las suscripciones vencidas y envía avisos de fin de prueba y de pago fallido.

**Frontend:**

- Sección **Plan y facturación** en Configuración: plan actual, próxima renovación, cambiar o cancelar.
- Página pública `/precios` en la landing, con JSON-LD `Offer`, cuando el precio esté validado.
- Candados discretos en las funciones Pro, con un diálogo que explica el beneficio. Ningún muro bloquea el registro de horas.

**Pruebas obligatorias:**

- Firma inválida → 401. Evento repetido → sin efecto.
- Cada transición de estado y la gracia de `past_due`.
- El límite de 2 empresas en condiciones de concurrencia.
- Bajar de plan conserva los datos y deja en solo lectura lo que excede el límite.
- `402` en cada endpoint Pro.
- E2E del flujo con la pasarela en modo sandbox.

### 4.5 Tareas de la fase 2

| ID | Tarea | Tamaño |
|---|---|---|
| P-01 | Decidir planes, precio, pasarela y figura fiscal (ver «Decisiones abiertas»). | — |
| P-02 | Módulo `billing`: modelos, migración, `effective_plan`, `require_feature` y `/me` ampliado. | M |
| P-03 | Integración de la pasarela: checkout, webhook idempotente, cancelación y tarea diaria. | L |
| P-04 | Aplicar los límites del plan gratuito (empresas e histórico de reportes) con pruebas de concurrencia. | M |
| P-05 | Funciones Pro del PDF: logo subido, NIT/CC, datos bancarios, plantillas y sin marca. | L |
| P-06 | UI: Plan y facturación, candados, diálogo de mejora y página `/precios` (diseño en Figma primero, según CLAUDE.md). | L |
| P-07 | Correos de facturación: bienvenida a Pro, fin de prueba, pago fallido y cancelación. | S |
| P-08 | Factura electrónica DIAN automática por cada cobro, si aplica según P-01. | M |
| P-09 | Resto de funciones Pro: Excel, metas de ingresos, enviar la cuenta de cobro por correo, enlace público del reporte y Google Calendar. Cada una es una entrega independiente. | L cada una |

---

## 5. Fase 3 — Ideas a más largo plazo

- **Equipos:** organizaciones, invitaciones, roles y reportes consolidados por persona. Es un cambio de modelo de datos, porque hoy todo pertenece a un `user_id`.
- **Conversión de divisas** con tasa del día para ver el total de ingresos en una sola moneda (la TRM para USD). Solo para mostrar: los importes guardados no cambian (principio 3).
- **Estimado vs. real por actividad**, con un aviso al superar el presupuesto de horas.
- **Integraciones:** Google Calendar bidireccional, Slack o Discord para el cronómetro, una API pública con tokens personales.
- **App de escritorio o extensión del navegador** para el cronómetro.
- **Inglés y otros mercados de LATAM** (i18n, formatos y monedas). Va de la mano de Paddle.
- **Detección de inactividad** («llevas 40 min sin actividad, ¿descontarlos?») en la PWA o la app de escritorio.

---

## 6. Decisiones abiertas (del responsable del producto)

1. **Hosting** del lanzamiento: PaaS o VPS (recomendado: PaaS).
2. **Qué queda gratis**: ¿2 empresas activas es el corte correcto?
3. **Precio** de Pro y si habrá prueba sin tarjeta.
4. **Pasarela**: Mercado Pago (recomendada), Wompi o Paddle.
5. **Figura fiscal** y facturación electrónica: hay que consultarlo con un contador antes de P-03.
6. **Objetivo salarial (F1-17) gratis o Pro:** el plan de la sección 4.2 y P-09 ponen las «metas de ingresos mensuales por empresa» como función Pro; F1-17 la sube a la fase 1. Decidir si queda gratis, Pro, o gratis ahora y Pro después.
7. **Idiomas (F1-18) en fase 1 o fase 3:** la fase 3 ya lista «Inglés y otros mercados de LATAM», ligado a Paddle. Decidir en cuál queda y quitar el duplicado.

## Orden sugerido

**Bloque 0 (L-01 … L-10)** → beta gratuita → **F1-01, F1-04, F1-05 y F1-09** mientras se miden el uso y la disposición a pagar → **P-01** con datos reales → **P-02 … P-07** → resto de la fase 1 y P-09 según la demanda → fase 3.
