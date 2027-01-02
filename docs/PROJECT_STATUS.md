# Estado del proyecto — Horbit

**Fecha:** 3 de diciembre de 2026 · **Rama:** `main`

Este documento resume qué está construido, qué falta, cómo se probó y qué queda por decidir. Las cifras de pruebas son las de la última ejecución completa, descrita en la sección «Pruebas ejecutadas y resultados».

## Resumen

Horbit funciona de extremo a extremo: backend FastAPI con PostgreSQL, frontend Astro + React y una landing pública. Los 20 criterios de finalización de la tarea (sección 17) tienen implementación. Su verificación independiente está en [`quality/validation-report.md`](quality/validation-report.md) y se resume más abajo. Hubo tres revisiones independientes (backend, seguridad y frontend) y una validación a ciegas, y cada una lleva su resolución anotada.

**Validación a ciegas (Blind Validator):** veredicto **APTO con observaciones menores**. Los 80 criterios de aceptación de las nueve especificaciones **cumplen** (0 no cumplen, 0 sin verificar), comprobados con peticiones reales, consultas a la base de datos, el texto de los PDF y Playwright propio, sin leer este documento. Hallazgos: 0 críticos, 0 altos, 2 medios y 4 bajos, todos resueltos o justificados (ver «Problemas encontrados y corregidos»).

## Funcionalidades implementadas

| Módulo | Implementado | Spec |
|---|---|---|
| A · Autenticación | Registro con sesión inmediata, inicio y cierre de sesión, recuperación de contraseña por correo (token de un solo uso, 60 min), cambio de contraseña que cierra las demás sesiones, rutas `/app/*` protegidas con vuelta a la ruta pedida, límite de intentos fallidos. | [`auth.spec.md`](specifications/auth.spec.md) |
| B · Empresas | Alta, edición, archivo y reactivación; eliminación con confirmación escribiendo el nombre exacto (borra en cascada sus actividades y registros); tarifa por hora, moneda (COP, USD, EUR) y color propio; la moneda se bloquea cuando la empresa ya tiene registros. | [`companies.spec.md`](specifications/companies.spec.md) |
| C · Actividades | CRUD con cinco estados, prioridad (alta, media, baja) con orden manual, tarifa propia opcional con la opción de aplicarla o no a las horas existentes, fecha límite, filtros por estado y empresa, búsqueda, paginación y registro de horas al crear. | [`tasks.spec.md`](specifications/tasks.spec.md) |
| D · Tiempo | Registros manuales con vista previa del importe calculada por la API; cronómetro único por usuario que sobrevive a recargas y dispositivos, con corrección de la hora de fin si supera 24 h; registros que cruzan la medianoche atribuidos al día de inicio; sin solapes (restricción de exclusión en PostgreSQL). | [`time-tracking.spec.md`](specifications/time-tracking.spec.md) |
| E · Calendario | Vistas de mes, semana y día; bloques planificados (discontinuos) frente a trabajados (sólidos, color de empresa); un bloque planificado se convierte en registro o arranca el cronómetro. | [`calendar.spec.md`](specifications/calendar.spec.md) |
| F · Dashboard | Horas de hoy, la semana y el mes; ingresos del período por moneda; horas por día y por empresa; franja de los últimos siete días; próximos bloques y actividades por estado; selector de período. | [`dashboard.spec.md`](specifications/dashboard.spec.md) |
| G · Reportes y PDF | Totales por empresa y período, resumen por actividad, detalle de registros y **Exportar cuenta de cobro PDF** (ReportLab), con el aviso de que no es una factura electrónica. | [`reports.spec.md`](specifications/reports.spec.md), [`pdf-export.spec.md`](specifications/pdf-export.spec.md) |
| H · Configuración | Perfil, tarifa y moneda por defecto, zona horaria, formato de hora, inicio de semana y vista inicial del calendario. Sección «Tus datos»: exportar los datos en un ZIP con cinco CSV. Sección «Zona de peligro»: eliminar la cuenta con contraseña. | [`settings.spec.md`](specifications/settings.spec.md) |
| A · Autenticación (consentimiento) | Casilla de aceptación de los términos en el registro (obligatoria); se guardan la fecha y la versión (`users.terms_accepted_at`, `terms_version`, migración 0002). | [`auth.spec.md`](specifications/auth.spec.md) |
| Páginas legales | `/privacidad` (política de tratamiento de datos, Ley 1581 de 2012) y `/terminos`. El texto legal está pendiente de revisión por un abogado. | — |
| Landing | Portada pública con dial de 24 horas animado, marco del producto, pasos, cuenta de cobro de muestra, preguntas frecuentes, JSON-LD (`SoftwareApplication` + `FAQPage`), Open Graph, `sitemap.xml` y `robots.txt`. | [`design/design-system.md`](design/design-system.md), [`../DESIGN.md`](../DESIGN.md) |

Formato colombiano en toda la interfaz: `$ 1.250.000`, `dd/mm/aaaa`, «2 h 30 min» y zona `America/Bogota` por defecto. Toda la lógica de negocio vive en el backend: duraciones, importes, redondeo, atribución de días y validaciones. El frontend no calcula dinero.

## Funcionalidades pendientes

- **Publicar los recordatorios (F1-05):** implementados en `dev`; el pull request de `dev` a `main` se mergea el 31 de diciembre de 2026, fecha de vigencia de la política de privacidad y de `TERMS_VERSION`. Detalle en [`specs/F1-05-reminders.md`](specs/F1-05-reminders.md). Las notificaciones push quedan para F1-07.
- **Publicar la prioridad y el orden manual (F1-14):** implementados, sin publicar. La migración `0008` rellena datos: lanzar `backup` antes. Detalle en [`specs/F1-14-task-priority-order.md`](specs/F1-14-task-priority-order.md).
- **Publicar los controles de selección (F1-22, incluye F1-13):** implementados, sin publicar; sin migración ni variables nuevas, y falta probarlos en un iPhone real. Detalle en [`specs/F1-22-designed-pickers.md`](specs/F1-22-designed-pickers.md).
- **Publicar los planetas de empresa rediseñados (F1-19):** implementados, sin publicar; sin migración ni variables nuevas. Detalle en [`specs/F1-19-company-planets.md`](specs/F1-19-company-planets.md).
- **Publicar el logo rediseñado (F1-23):** implementado, sin publicar; sin migración ni variables nuevas. Detalle en [`specs/F1-23-logo-redesign.md`](specs/F1-23-logo-redesign.md).
- **Importación o exportación** de datos (CSV) y **multiusuario por equipo**: fuera de alcance.
- **Selector de tema:** no hay; la identidad es única, con marco oscuro y hoja clara (ADR-022).

## Pruebas ejecutadas y resultados

Última ejecución completa: 3 de diciembre de 2026, con el rediseño 2026 cerrado y los commits `322e0c1..e53052e` (L-08, L-09, H-7 y F1-01 a F1-03). Estrategia en [`quality/testing-strategy.md`](quality/testing-strategy.md).

| Suite | Comando | Resultado |
|---|---|---|
| Backend: unitarias + integración contra PostgreSQL | `cd backend && uv run pytest -q` | **213 passed** |
| Backend: estilo y tipos | `uv run ruff check app tests` · `uv run ruff format --check app tests` · `uv run mypy app` | Limpios (`mypy --strict`, 63 archivos). `alembic check` limpio (head `0002`). |
| Frontend: unitarias (Vitest) | `cd frontend && npx vitest run` | **88 passed** en 11 archivos |
| Frontend: tipos y formato | `npx astro check` (dentro de `npm run build`) · `npx prettier --check src e2e` | Sin errores (`astro check`: 0 errores) |
| E2E + accesibilidad (Playwright + axe, WCAG 2.2 AA) | `cd frontend && npm run e2e` | **16 passed** |
| Validación a ciegas | Peticiones reales, SQL, `pdftotext`/`pdfinfo` y Playwright a 375/768/1280/1920 px | **80/80** criterios AC; aislamiento entre dos usuarios en 19 operaciones (todas 404); 0 errores de consola |

La revisión visual de la página 404 se hizo con Playwright sobre la compilación de producción a 375, 768, 1440 y 1920 px: sin desbordamiento, foco visible y objetivos táctiles de 44 px.

## Problemas encontrados y corregidos

### Revisión independiente del backend (H-1 … H-9)

Detalle en [`quality/code-review.md`](quality/code-review.md).

- **H-1 (crítico):** cambiar la moneda de una empresa reexpresaba el histórico. Ahora se bloquea con `409 currency_locked`, y mover actividades o registros entre monedas también se rechaza.
- **H-2:** el PDF redondeaba la tarifa con otro modo que el importe. Ahora ambos usan `ROUND_HALF_UP`.
- **H-3:** registrar horas no pasaba la actividad a «En curso». Corregido.
- **H-4:** los próximos eventos incluían bloques ya convertidos. Corregido.
- **H-9:** faltaba un `rollback` explícito ante excepciones en `get_db`. Corregido.
- H-5 y H-8 se aceptaron con justificación. H-6 no necesitó cambios. H-7 se corrigió en parte (ver limitaciones).

### Auditoría de seguridad (1 … 9)

Detalle en [`quality/security-audit.md`](quality/security-audit.md).

- **1:** un tercero podía bloquear el inicio de sesión de otro usuario. Ahora el límite cuenta por correo+IP y por IP.
- **2:** el token de restablecimiento podía usarse varias veces en peticiones concurrentes. Ahora se lee con `SELECT … FOR UPDATE`.
- **3:** el cambio de contraseña no tenía límite de intentos. Corregido.
- **4:** un byte NUL en un texto provocaba un 500. Corregido.
- **5 y 6:** `offset` y los rangos de fechas sin acotar. Corregido.
- **7:** la configuración por defecto era insegura. Ahora es `production` con cookie `Secure`, y HSTS en producción.
- **8:** purga de sesiones, corregida en parte.

### Revisión independiente del frontend (F-1 … F-15)

Detalle en [`quality/code-review.md`](quality/code-review.md), sección «Revisión de código independiente — Frontend Horbit».

- **F-1:** editar solo la nota de un registro de cronómetro recortaba sus segundos y reescribía la tarifa. Ahora solo viajan los campos que cambiaron.
- **F-2:** con inicio igual a fin se creaba un registro de 24 h. Ahora se rechaza.
- **F-3:** la vista previa del importe re-renderizaba el formulario cada 350 ms. Corregido.
- **F-4:** soltar una selección de texto sobre el fondo cerraba el diálogo. Corregido.
- **F-5 … F-15:** listas recortadas sin aviso, caché de la vista previa, propuesta de hora de fin, fecha obligatoria, tic del cronómetro, moneda del cero, errores de carga, parámetros de URL, claves duplicadas, anuncios dobles y errores con cierre automático en los avisos, y `safeNext`. Todos corregidos, F-15 en parte.

### Validación a ciegas (H-01 … H-06)

Detalle en [`quality/validation-report.md`](quality/validation-report.md), sección «Resolución».

- **H-01 (media):** con la API accesible desde una IP de confianza, `X-Forwarded-For` permitía elegir la IP con la que se cuentan los límites de intentos. La IP la resuelve uvicorn, así que el despliegue fija ahora `--forwarded-allow-ips=<IP del proxy>` (nunca `'*'`), con una prueba que monta su middleware real.
- **H-02 (media):** un instante del año 1 con desplazamiento horario daba 500. Ahora cualquier instante fuera de 2000–2100 recibe un 422 en español.
- **H-03:** el contrato mostraba importes con dos decimales. Se aclaró: las tarifas llevan siempre dos y los importes los de su moneda (COP sin decimales), como fijan el ADR-006 y la spec.
- **H-04:** no había página 404 propia. Ahora hay una en español, con `noindex` y fuera del sitemap, con prueba E2E y axe.
- **H-05:** sin cambios. El PDF sí escribe «$ 0»; la herramienta de extracción perdía el espacio.
- **H-06:** aceptado. El 401 del sondeo de sesión en la consola es el comportamiento diseñado.

### Revisión de animaciones de la portada (`/review-animations`)

- **Pulsación de botones (bloqueante):** con ratón, el hover (`translateY(-1px)`) anulaba `:active` por orden de cascada y el botón no se hundía. Ahora `.btn:active` va después y aplica `scale(0.97)`.
- **Dial:** arcos de 900 → 700 ms y escalonado de 120 → 80 ms; la entrada termina a ~1,3 s.
- **Franja del producto:** las barras se revelan con `clip-path: inset()` en vez de `scaleX`, sin aplastar esquinas ni el contorno de la barra en curso.
- **Preguntas frecuentes:** el icono gira con la curva del sistema (`--ease-out-expo`).
- **Movimiento reducido:** el apagado global con `!important` se sustituye por variantes por componente que quitan el desplazamiento y conservan opacidad y color (hero con fundido de 200 ms, diálogos con fundido, botones sin elevación ni escala, subrayado por opacidad). Los pulsos infinitos de la app solo corren sin preferencia de movimiento reducido.

### Encontrados durante el desarrollo y la ronda de revisión propia

- **El detalle de la actividad no se abría tras crearla:** dos navegaciones seguidas sobre la URL. Se detectó con E2E y ahora el diálogo delega el cierre en `onSaved`.
- **Axe, `label-content-name-mismatch`:** los enlaces del dashboard y los bloques del calendario tenían un `aria-label` distinto del texto visible. Ahora el contexto va en texto `sr-only` dentro del contenido.
- **Plurales y formato de importes:** «1 actividades» y tarifas sin separador de miles en los campos.
- **Landing:**
  - Cifras de muestra que no cuadraban.
  - Tipografía distinta de la del sistema de diseño.
  - Tarjetas anidadas en los pasos.
  - Latón usado como decoración.
  - Objetivos táctiles de 40 px en la barra lateral y en el cierre de los avisos.
- **Infraestructura E2E:**
  - `astro preview` pasa a segundo plano cuando lo ejecuta un agente; se usa `--ignore-lock`.
  - La comprobación de `Origin` rechazaba el puerto de pruebas; se levanta un backend dedicado en `:8001` con su propio `ALLOWED_ORIGINS`.

## Limitaciones conocidas

- ~~**PDF con Helvetica**~~ **(H-7 resuelto, F1-01):** el PDF incrusta Geist TTF (Regular + Bold, OFL); `€`, `→` y los acentos se dibujan. Los emoji siguen sin glifo en Geist y salen como recuadro (.notdef) sin romper el PDF.
- **Límite de intentos en memoria:** se reinicia con el proceso y no se comparte entre varios workers. Con varias instancias haría falta Redis o una tabla.
- **Sesiones activas sin tope por usuario.** Las caducadas se purgan al iniciar sesión.
- **Animación de salida de los diálogos (F1-02, parcial):** solo anima si cambia su prop `open`. La mayoría de diálogos los monta y desmonta condicionalmente su padre, así que se cierran sin transición. Corregirlo exige que los padres mantengan los diálogos montados.
- **Listas de selección acotadas a 500 actividades** (el máximo de la API), con aviso visible. El detalle de una actividad muestra los 500 registros más recientes.
- **Pruebas pendientes del frontend (F1-03, parcial):**
  - `TimerProvider` ya tiene 11 pruebas unitarias, y el diálogo tiene las suyas.
  - Falta un E2E con la zona del navegador distinta de la del usuario: todo el E2E corre en `America/Bogota`.
  - La invalidación de cachés no tiene prueba propia confirmada.
- **Despliegue** (guía en [`deployment.md`](deployment.md)): L-05 (CI) está implementada en `.github/workflows/ci.yml`; L-02 y L-03 siguen documentadas pero sin implementar (no hay Dockerfile ni proxy).
  - El frontend y `/api` deben compartir origen (cookie y verificación de `Origin`).
  - `SITE_URL` debe fijarse al compilar para la URL canónica, Open Graph y el sitemap.
  - Uvicorn debe arrancar con `--forwarded-allow-ips=<IP del proxy>`, y el proxy debe añadir o reescribir `X-Forwarded-For`.
  - El servidor web debe devolver `404.html` con estado 404.
- **Ruido en consola sin sesión:** el `401` de `/auth/me` aparece en la consola del navegador antes de redirigir a `/login`. Es el comportamiento diseñado (H-06).
- **Texto legal pendiente de revisión por un abogado.** La política y los términos no son válidos hasta esa revisión.

### Pendientes de la revisión independiente (3 de diciembre de 2026)

- **Política de privacidad incompleta:** el Decreto 1377 de 2013 (art. 13) pide el teléfono y la dirección completa del responsable; la página solo tiene correo y ciudad. Decisión del responsable del producto.
- **Exportación incompleta:** no incluye los metadatos de sesión (user-agent, última actividad), aunque la política dice que se guardan.
- **Exportación:** carga la tarea y la empresa de cada fila. Es aceptable para la beta.
- **Casilla de términos en el registro:** el error sigue visible después de marcarla, hasta el siguiente envío.
- **Accesibilidad en `/register`:** axe marca «region» (best-practice) porque el logotipo y el lema están fuera de `<main>` en `AuthLayout.astro`. Es un hallazgo previo.
- **Herramienta de formato:** Prettier se usa, pero no está declarado en `frontend/package.json`.

## Decisiones técnicas relevantes

Registro completo en [`decisions/architecture-decisions.md`](decisions/architecture-decisions.md).

- **ADR-001 · Monolito modular:** `/backend` y `/frontend` separados.
- **ADR-002 · Backend:** FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL.
- **ADR-003 · Frontend:** Astro estático con una isla React SPA.
- **ADR-004 / 005 · Sesión:** cookie `HttpOnly` con token opaco guardado como hash y `/api` en el mismo origen. CSRF por verificación de `Origin`.
- **ADR-006 · Dinero:** `NUMERIC(14,2)` y `Decimal`, con un único redondeo por registro (`ROUND_HALF_UP`). Los totales son sumas de importes ya redondeados.
- **ADR-007 · Tiempo:** UTC en base de datos, días según la zona del usuario y atribución al día de inicio.
- **ADR-009 · Integridad:** sin solapes y un cronómetro por usuario, ambos garantizados por PostgreSQL con restricciones de exclusión.
- **ADR-011 · PDF:** ReportLab en el backend.
- **ADR-012 · Pruebas:** contra PostgreSQL real.
- **ADR-013 · Equipo multiagente:** subagentes con roles separados. Quien desarrolla no aprueba su propio trabajo.
- **ADR-022 · Identidad** (reemplaza a ADR-014): marco espacio y hoja papel; Solar para lo vivo y el foco; empresas como planetas pastel sin órbita propia.

## Próximos pasos recomendados

La planificación completa (lanzamiento, fases siguientes y suscripciones) está en [`product/roadmap.md`](product/roadmap.md).

1. Mover el límite de intentos a PostgreSQL o Redis antes de desplegar con varios workers.
2. Añadir un E2E con otra zona horaria y revisar la cobertura de la invalidación de cachés.
3. Decidir con el responsable del producto la dirección y el teléfono de la política de privacidad, y revisar los términos con un abogado.
4. Resolver los pendientes de la revisión independiente (exportación, casilla de términos, región de `/register` y Prettier).
5. Desplegar siguiendo [`deployment.md`](deployment.md): proxy en el mismo origen, con `COOKIE_SECURE=true`, `ALLOWED_ORIGINS`, `FRONTEND_URL`, SMTP real, `SITE_URL`, `--forwarded-allow-ips` y `404.html` como página de error.
