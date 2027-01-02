# Registro de decisiones de arquitectura (ADR)

Formato corto: contexto → decisión → consecuencias. Estado: *Aceptada* salvo que se indique.

---

## ADR-001 — Monolito modular con `/frontend` y `/backend` separados

**Contexto.** La misión exige una arquitectura monolítica modular, sin microservicios, con frontend y backend separados.
**Decisión.** Un único servicio backend (API REST) organizado por módulos de dominio (`auth`, `companies`, `tasks`, `time_entries`, `planning`, `dashboard`, `reports`, `users`) y un frontend estático que solo consume la API.
**Consecuencias.** Un despliegue, una base de datos, transacciones locales. Los módulos solo se comunican mediante funciones de servicio explícitas, no accediendo a tablas ajenas desde routers.

---

## ADR-002 — Backend: FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL (frente a NestJS)

**Contexto.** Se evaluaron dos opciones.

| Criterio | FastAPI + Python | NestJS + TypeScript |
|---|---|---|
| Precisión monetaria | `decimal.Decimal` nativo, exacto, con modos de redondeo de la librería estándar | `number` es binario; requiere `decimal.js`/`big.js` y disciplina en todo el código |
| Validación | Pydantic v2 (rápida, tipada, errores claros) integrada en el router | `class-validator` + DTOs; más ceremonia |
| ORM y migraciones | SQLAlchemy 2 (tipado, maduro) + Alembic (migraciones versionadas de referencia) | Prisma/TypeORM; Prisma no expresa bien restricciones de exclusión (`EXCLUDE USING gist`) |
| Generación de PDF | ReportLab: puro Python, paginación y tablas con encabezado repetido, sin navegador | Puppeteer (Chromium pesado) o pdfkit (bajo nivel) |
| Testing | pytest + TestClient, fixtures simples, DB real | Jest + supertest, más configuración |
| Complejidad | Baja: funciones, dependencias por inyección ligera | Alta: módulos, providers, decoradores |
| Seguridad | Argon2 (`argon2-cffi`), cookies vía Starlette | Equivalente con más dependencias |
| Largo plazo SaaS | Ecosistema maduro; tipado con mypy | Monorepo TS compartiendo tipos (ventaja real) |

**Decisión.** FastAPI. La precisión de dinero/tiempo es el corazón del producto y Python la resuelve con la librería estándar; PostgreSQL + SQLAlchemy permite declarar restricciones fuertes (exclusión de solapes, índice único parcial del cronómetro). La desventaja (no compartir tipos con el frontend) se mitiga con contratos documentados en `api-contracts.md` y tipos TypeScript escritos a partir de ellos.
**Consecuencias.** Dos lenguajes en el repo. El backend usa acceso síncrono a la base de datos (psycopg 3); FastAPI lo ejecuta en su pool de hilos, suficiente para la escala del MVP.

---

## ADR-003 — Frontend: Astro (salida estática) + isla React SPA + Tailwind v4

**Contexto.** La skill `setup-web` fija Astro + React + TypeScript + Tailwind + GSAP con salida estática.
**Decisión.**
- Astro genera páginas estáticas: landing (`/`, con SEO y animación GSAP), autenticación (`/login`, `/register`, `/forgot-password`, `/reset-password`) y el *shell* de la aplicación (`/app/*`).
- La aplicación autenticada es una **isla React** (`client:only`) con `react-router` y TanStack Query, para que el cronómetro global y la caché de datos sobrevivan a la navegación interna.
- Las rutas `/app/<sección>` se prerenderizan con `getStaticPaths`; los detalles usan parámetros de consulta (`/app/companies?id=…`) para que cualquier URL funcione al recargar en un hosting estático.
- Formularios: `react-hook-form` + `zod` (validación de UX). Iconos: `lucide-react`.
- Gráficos y calendario propios en SVG/CSS: control total del diseño, sin dependencias pesadas, y soporte correcto de la zona horaria del usuario (FullCalendar requiere plugins extra para zonas nombradas).
**Consecuencias.** Sin SSR para la app (no aporta: el contenido es privado). La landing sí es HTML estático indexable.

---

## ADR-004 — Sesiones con cookie HttpOnly y token opaco en base de datos

**Contexto.** Se necesita persistencia de sesión, cierre de sesión real y revocación.
**Decisión.** Token aleatorio de 256 bits en cookie `horbit_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en producción, 30 días). En base de datos solo se guarda `sha256(token)`. Cerrar sesión borra la fila; cambiar o restablecer la contraseña revoca las demás sesiones.
**Por qué no JWT.** Un JWT no se puede revocar sin lista negra; aquí no hay múltiples servicios que necesiten verificar sin estado.
**CSRF.** `SameSite=Lax` + verificación de `Origin` en métodos que modifican + cuerpos exclusivamente JSON. Ver `security-architecture.md`.

---

## ADR-005 — Mismo origen: el frontend llama a `/api` relativo

**Decisión.** En desarrollo el servidor de Astro hace *proxy* de `/api` → `http://localhost:8000`. En producción, un proxy inverso (Caddy/nginx) sirve `frontend/dist` y redirige `/api` al backend. Así la cookie es de primera parte y no hace falta CORS con credenciales. CORS queda configurable por variable de entorno para despliegues en orígenes distintos.

---

## ADR-006 — Dinero: `NUMERIC(14,2)` para tarifas, `Decimal` y redondeo por registro

**Decisión.**
- Tarifas: `NUMERIC(14,2)`, `Decimal` en Python, serializadas como **string** en JSON (nunca `float`).
- Importe de un registro = `tarifa × segundos / 3600`, calculado en `Decimal` con precisión completa y redondeado **una sola vez** a la unidad mínima de la moneda (`COP` = 0 decimales, `USD`/`EUR` = 2) con `ROUND_HALF_UP`.
- Totales = suma de importes de registro **ya redondeados**, para que la suma de las filas del reporte/PDF sea exactamente el total.
- Los importes no se almacenan: se derivan de `segundos` y `tarifa congelada`, que sí se almacenan. Una única función (`app/domain/billing.py`) es la fuente de verdad.
**Consecuencias.** No hay importes desactualizados en base de datos. Las agregaciones se calculan en Python (volumen del MVP: cientos de registros por mes).

---

## ADR-007 — Tiempo: UTC en base de datos, días según la zona del usuario, atribución por inicio

**Decisión.**
- Todos los instantes son `timestamptz`, truncados al segundo. Las duraciones son enteros de segundos (sin redondeo previo).
- La zona del usuario (`America/Bogota` por defecto) define dónde empiezan y terminan días, semanas y meses.
- Un registro pertenece al día **en que inició** (atribución por inicio). Un trabajo de 22:00 a 02:00 cuenta 4 h el día que empezó, tanto en dashboard como en reportes, para que ambos coincidan siempre.
- El frontend convierte entradas de fecha/hora "de pared" a instantes con desplazamiento usando la zona del usuario.

---

## ADR-008 — Un único ciclo de vida de estado para actividades

**Contexto.** Se pidió evaluar separar "estado de ejecución" de "estado de entrega".
**Decisión.** Un solo campo `status` con `pending → in_progress → completed → delivered` y `cancelled`, más `delivered_at` y `completed_at` como marcas de tiempo. Cualquier transición está permitida (el usuario puede reabrir), pero las marcas se ajustan al cambiar.
**Por qué.** Separar los campos produce combinaciones inválidas ("entregada" pero "pendiente") que habría que prohibir, con lo que el resultado vuelve a ser lineal. El caso real ("completé pero aún no entrego") ya se expresa con `completed` vs. `delivered`.
**Reglas derivadas.** Iniciar un cronómetro en una actividad `pending` la pasa a `in_progress`. No se pueden registrar horas en actividades `cancelled`; sus registros se excluyen de reportes y dashboard.

---

## ADR-009 — Integridad de tiempo en la base de datos

**Decisión.**
- `CHECK (ended_at IS NULL OR ended_at > started_at)`.
- Índice único parcial `(user_id) WHERE ended_at IS NULL`: como máximo un cronómetro activo por usuario.
- Restricción de exclusión `EXCLUDE USING gist (user_id WITH =, tstzrange(started_at, COALESCE(ended_at, 'infinity')) WITH &&)` (extensión `btree_gist`): un usuario no puede tener dos registros que se solapen, así no se cuenta dos veces el mismo tiempo.
- El servicio valida lo mismo antes de escribir para devolver mensajes claros; la base de datos es la última línea de defensa ante condiciones de carrera.

---

## ADR-010 — Recuperación de contraseña por SMTP; Mailpit en local

**Decisión.** Tokens aleatorios de un solo uso (se guarda solo su hash), válidos 60 minutos. El correo se envía por SMTP configurable (`SMTP_*`). En local, `docker compose` levanta **Mailpit** (gratuito) para ver los correos en `http://localhost:8025`. Si no hay SMTP configurado, el enlace se escribe en el log del servidor (solo para desarrollo). La respuesta de "olvidé mi contraseña" es siempre la misma para no revelar qué correos existen.

**Actualización:** ampliado por ADR-016 (verificación del correo).

---

## ADR-011 — PDF con ReportLab en el backend

**Decisión.** El backend genera el PDF (dueño de los cálculos) con ReportLab Platypus: tabla con encabezado repetido en cada página, numeración "Página X de Y", logotipo vectorial de Horbit dibujado en código y aviso legal de que no es factura electrónica. El PDF usa los mismos datos que el reporte JSON (`build_report`), así ambos coinciden por construcción.

---

## ADR-012 — Pruebas con PostgreSQL real

**Decisión.** Las pruebas de backend corren contra una base `horbit_test` en el mismo PostgreSQL de Docker, recreada por Alembic al iniciar la sesión de pruebas y limpiada entre pruebas. No se usa SQLite: las restricciones de exclusión, `timestamptz` y `NUMERIC` deben probarse en el motor real.

---

## ADR-013 — Equipo multiagente

**Decisión.** El proceso principal asume Product Manager, Arquitecto, UX/UI, Backend, Frontend e Integración (un solo autor coherente para el código). Los roles cuya independencia es su valor —**Code Reviewer**, **Security Auditor** y **Blind Validator**— se ejecutan como subagentes reales de Claude Code, sin acceso a las conclusiones del autor, y pueden rechazar trabajo. Ver `docs/team/agents.md`.

---

## ADR-014 — Identidad visual «efemérides nocturna», solo tema oscuro

**Contexto.** El brief deja el tema claro u oscuro a elección del equipo. Pide una identidad ligada al espacio, las órbitas y la precisión, con calidad de SaaS real y sin copiar productos conocidos.
**Decisión.** Un único tema oscuro en tinta azul (`#0B1020`), con latón (`#D9A441`) reservado a lo vivo y al dinero, y los colores de empresa como series de datos. La tipografía es una sola familia, Archivo variable (peso y ancho), con cifras tabulares. El movimiento característico es la «franja de efemérides» (semana × horas), y la geometría de órbita se repite en el logotipo, el cronómetro y la portada. Detalle en `docs/design/design-system.md`; wireframes en Figma.
**Por qué un solo tema.** El producto se usa durante horas junto a herramientas oscuras. Un segundo tema duplica las pruebas de contraste y las capturas sin resolver ninguna necesidad documentada del usuario.
**Consecuencias.** No hay selector de tema en Configuración. Si se añade en el futuro, los tokens ya están centralizados en `@theme`.

**Actualización:** reemplazado por ADR-022.

---

## ADR-015 — Panel de administración: solo metadatos, rol como columna y bitácora sin el correo del afectado

**Contexto.** La beta necesita atender soporte (cuentas bloqueadas, abuso) y ver la salud del servicio. Horbit guarda datos personales y económicos de sus usuarios (Ley 1581 de 2012): un panel que mostrara su contenido ampliaría quién accede a ellos sin necesidad.
**Decisión.**
- **Solo metadatos.** El administrador ve identidad de la cuenta, fechas, estado, contadores y horas totales, y metadatos de las sesiones. Nunca contraseñas (ni su hash), documento, tarifas, importes, preferencias, nombres de empresas o actividades, notas, ni tokens o enlaces de restablecimiento. Los esquemas declaran cada campo y una prueba falla si aparece una clave o valor prohibido. Detalle en `docs/specifications/admin.spec.md`.
- **Rol como columna** `users.role` (`user`|`admin`, con `CHECK`), no una tabla de roles y permisos: con dos roles basta, y se puede ampliar el `CHECK` si aparece un tercero. El primer administrador se nombra con `python -m app.cli grant-admin` (sin variables de entorno nuevas ni endpoints de arranque). Nadie puede cambiar su propio rol, así que siempre queda al menos un administrador.
- **Bitácora `admin_audit_log`** escrita en la misma transacción que la acción. Del autor se copia el correo (solo administradores o `cli`) para que la entrada siga siendo legible; del afectado solo se guarda el id con `ON DELETE SET NULL`, sin copia del correo: quien ejerce su derecho de supresión no queda identificable en la bitácora.
**Consecuencias.** Una entrada antigua sobre una cuenta borrada dice qué se hizo y quién, pero no a quién. Los cambios de rol desde la CLI quedan con autor `cli` (sin `actor_id`). Ver soporte sobre el contenido de una cuenta exige pedírselo a la persona usuaria (exportación de datos).

---

## ADR-016 — Verificación del correo no bloqueante, con token en tabla propia

**Contexto.** Cualquiera podía registrarse con un correo ajeno o mal escrito, y Horbit no lo sabía hasta que la recuperación de contraseña no llegaba. Se quiere confirmar el correo sin impedir el uso (roadmap F1-04). Amplía a ADR-010 (tokens de un solo uso, solo su hash, SMTP configurable). Unidad: F1-04.
**Decisión.**
- **No bloquea.** Una cuenta sin verificar usa todas las funciones; `users.email_verified_at` (instante o `NULL`) solo alimenta un aviso persistente en `/app/*` y el estado en Configuración. El campo es nuevo y opcional para el cliente (Pages despliega antes que Render).
- **Tabla propia `email_verification_tokens`**, calcada de `password_reset_tokens`: token de 256 bits, en la BD solo `sha256`, un solo uso (`FOR UPDATE`). No se reutiliza la tabla del reset, porque este borra todos los tokens del usuario, ni se guarda el hash en `users`, que leen el panel y la exportación.
- **Caducidad de 24 horas**, constante en el código (sin variable de entorno): prueba que el buzón existe, no es una credencial de acceso.
- **Reenvío:** con sesión, 3 por cuenta y hora (`email_verification_resends`), 409 `email_already_verified` antes de contar, e invalida los enlaces anteriores. Pensado para la cuota del plan gratuito del proveedor de correo.
- **Confirmación sin límite de intentos:** el token de 256 bits no se adivina y solo depende del token (no revela qué correos existen). Se confirma con un botón en `/verify-email`, no al cargar la página, para que un analizador de correo no lo haga por la persona.
- **Cuentas existentes:** quedan sin verificar (`NULL`, sin `UPDATE`): la migración `0005` es aditiva.
**Consecuencias.** Un enlace usado o vencido da 422 `invalid_verification_token`. Cambiar el correo (hoy no existe) deberá reiniciar la verificación. No se purgan ni bloquean cuentas sin verificar: sería otra unidad y tocaría la retención de datos de la política. Afecta a: `api-contracts.md` (endpoints, errores y `User`), `database-design.md` y `security-architecture.md`, ya actualizados; no cambia ninguna regla de las fuentes largas.

---

## ADR-017 — Recordatorios: hilo en el backend, próximo vencimiento en memoria y marca en la BD antes de enviar

**Contexto.** F1-05 envía correos a una hora (cronómetro encendido y bloques sin registrar). El despliegue gratuito no tiene jobs ni cron propio (presupuesto 0), Neon cobra cómputo por cada consulta que la despierta, Render puede reiniciar el servicio en cualquier momento y durante un despliegue conviven dos instancias. Unidad: F1-05.
**Decisión.**
- **Disparador dentro del backend:** un hilo que arranca y para con `lifespan` (`modules/reminders/`) y duerme hasta el próximo vencimiento. Se descartan el sondeo (mantiene Neon despierta), un cron externo (otro servicio) y una tarea asyncio (BD y SMTP son síncronos y bloquearían el event loop).
- **Enterarse de los cambios:** eventos de `SessionLocal` (`after_flush`, `after_commit`); si cambió un `TimeEntry`, un `User` o un `ReportShare` (ADR-018), despiertan el hilo, sin llamadas desde cada servicio.
- **A lo sumo una vez:** se bloquea la fila (`FOR UPDATE`), se relee el estado, se marca, se hace `commit` y después se envía. La memoria solo decide cuándo mirar; la BD decide si se envía.
- **Solape de instancias:** cada arranque repite la consulta una vez a los 10 minutos para recoger lo que atendió la instancia vieja. Se descarta `LISTEN/NOTIFY`: la conexión de escucha mantendría Neon despierta.
**Consecuencias.** Sin servicios ni variables nuevas, y sin consultas cuando no hay nada por vencer. Un fallo tras el `commit` (SMTP caído, proceso reiniciado) pierde ese correo: se prefiere a duplicarlo. Un cambio hecho por la otra instancia puede salir con hasta 10 minutos de retraso. El hilo solo corre mientras el servicio está despierto: en Render free depende del monitor cada 5 minutos (`deployment.md`), y lo vencido con el servicio dormido sale al arrancar. Con el correo diario activado hay un despertar al día por cada hora distinta elegida. Un escritor que no pase por el ORM no despierta el hilo. La migración `0006` es aditiva. Afecta a: `api-contracts.md`, `database-design.md` y `deployment.md`, ya actualizados; `system-architecture.md` (tabla de módulos) aún no nombra `reminders`.

---

## ADR-018 — Enlace temporal: copia fija y token en el fragmento

**Contexto.** La empresa debe poder revisar las horas antes de la cuenta de cobro sin tener cuenta en Horbit (F1-21). El enlace expone tarifas e importes a quien lo tenga, los registros pueden cambiar mientras se revisan, y el despliegue gratuito no tiene tareas programadas propias. Sigue el criterio de tokens de ADR-010 y ADR-016. Unidad: F1-21.
**Decisión.**
- **Copia fija** en `report_shares.snapshot` (JSONB) con un esquema público propio, que declara cada campo. Un solo cálculo (`build_report`) y el frontend no calcula dinero.
- **Token de 256 bits en el fragmento** (`/reporte#<token>`): no viaja en la ruta ni en la consulta, y en la base solo queda `sha256`. La API lo recibe en el cuerpo.
- **Vencimiento cerrado** (30 min, 1 h, 12 h o 24 h) y revocación que borra la fila.
- **404 único** `share_unavailable`: no revela si el enlace existió.
- **Borrado automático al vencer,** con el hilo de ADR-017: también espera el próximo vencimiento de un enlace. 10 creaciones por cuenta cada 24 horas y ningún límite al abrir.
- **Sin copia de seguridad** de los datos de `report_shares`.

**Alternativas descartadas.** Guardar ids y recalcular, o reutilizar `ReportOut`: la copia cambiaría o expondría documento y correos. Token en la ruta o en la consulta: quedaría en registros del servidor y en Sentry. Guardar el token en claro: quien leyera la base podría abrir los enlaces. Un error distinto para «vencido»: confirma que existió. Borrar los vencidos al crear otro enlace: las copias de quien deja de usar Horbit se quedarían guardadas. Respaldar las copias: una revocada seguiría 30 días en el respaldo.
**Consecuencias.** Un enlace no se puede volver a copiar: se crea otro, y también si cambian las horas. Todo campo nuevo de la copia lleva valor por defecto, porque puede haber copias guardadas de hasta 24 h. Si el servicio está detenido cuando vence un enlace, la copia se borra al arrancar; mientras tanto no se abre. Cada cuenta crea como máximo 10 enlaces cada 24 horas; como ninguno dura más, tampoco puede tener más de 10 vigentes. Restaurar una copia de seguridad deja sin efecto los enlaces. Horbit no registra la aprobación. La migración `0007` es aditiva. Afecta a: `api-contracts.md`, `database-design.md`, `security-architecture.md` y `deployment.md`, ya actualizados; `system-architecture.md` no se revisó.

---

## ADR-019 — Orden manual de actividades: `position` entera, marca `moved` y bloqueo por cuenta

**Contexto.** La lista de Actividades se ordena por prioridad y la persona puede mover a mano cualquier actividad abierta, incluso una baja al primer lugar; lo movido se queda (F1-14). Los filtros, la búsqueda y la paginación muestran partes de un solo orden por cuenta, y dos peticiones simultáneas no deben repetir puesto. Unidad: F1-14.
**Decisión.**
- **`tasks.position` entera** por cuenta. Insertar suma 1 a las siguientes, sin tocar su `updated_at`.
- **`tasks.moved`** marca solo la actividad que se movió a mano. Las nuevas y las que cambian de prioridad se colocan al final de su grupo usando como referencia las no movidas (reglas en `docs/specifications/tasks.spec.md`).
- **Mover es «junto a otra»** (`target_id` y `side`), no un número de puesto, que cambia con filtros y páginas.
- **Bloqueo por cuenta:** antes de leer el orden se bloquea la fila de `users` (`FOR NO KEY UPDATE`), así los cambios de orden van en serie.
- **Entregadas y canceladas** conservan su `position`; la consulta las pone al final y al reabrirlas vuelven a su lugar.
- **`position` puede ser nula:** es lo que inserta el backend anterior durante un despliegue. Se coloca en el siguiente cambio de orden.

**Alternativas descartadas.** Posiciones decimales entre vecinas: la precisión se agota y habría que renumerar. Restricción única sobre `position`: no pone los cambios en serie y complica desplazar filas. Recolocar al cerrar: al reabrir se perdería el lugar.
**Consecuencias.** Insertar al principio actualiza todas las filas siguientes de la cuenta, aceptable con el volumen del MVP. Todo código que cree actividades o cambie su prioridad debe llamar a `lock_order` (antes de cargarlas) y a `place_in_group` (`modules/tasks/rules.py`). Un empate se resuelve por `created_at` e `id`. La migración `0008` es aditiva, pero rellena las filas existentes: requiere la copia `backup` antes de publicar. Afecta a: `api-contracts.md` y `database-design.md`, ya actualizados.

---

## ADR-020 — Controles de selección propios sobre la Popover API, sin librería

**Contexto.** Los desplegables, las fechas y las horas abrían las listas del navegador, sin la identidad de Horbit y distintas en cada uno. F1-14 había elegido el `<select>` de la casa y aceptado la lista del sistema; el pedido del 2026-12-28 lo reemplaza: diseño propio en todos, también dentro de los diálogos y en móvil. ADR-003 pide evitar dependencias pesadas. Unidad: F1-22.
**Decisión.**
- **Controles propios:** `Select`, `DateField` y `TimeField`, sobre una base común, `Picker` (capa, foco y marco), en `frontend/src/app/ui/`. No queda `<select>`, `<datalist>` ni campo nativo de fecha u hora, y `no-native-controls.test.ts` lo comprueba.
- **Capa:** `popover="auto"` transparente a pantalla completa con el panel dentro; tocar la capa cierra solo el control y no llega a lo de debajo, ni dentro de un `<dialog>` modal.
- **Posición:** se mide el campo al abrir; en móvil, las listas largas, la fecha y la hora van en una hoja inferior.
- **Accesibilidad:** patrones APG (`combobox` con `listbox`; panel `dialog` cuando hay búsqueda, calendario u hora).
- **Aprobado** por el responsable del producto el 2026-12-28.

**Alternativas descartadas.** Seguir con el `<select>` y los campos nativos: no se puede diseñar la lista abierta. Una librería de componentes: dependencia nueva para tres controles. Un portal dentro del diálogo: el panel se recorta. Un popover del tamaño del panel: el toque atraviesa y puede pulsar «Cancelar». CSS anchor positioning: falta en navegadores en uso.
**Consecuencias.** La apariencia y el comportamiento son iguales en los tres motores, pero el teclado, el foco y el lector de pantalla pasan a ser código propio que hay que mantener y probar: `controls.spec.ts` corre en Chromium, Firefox y WebKit, y el CI instala los tres. Se pierden los selectores nativos del móvil. Hace falta un navegador con Popover API. Un desplegable, fecha u hora nuevos usan estos controles. Afecta a: `DESIGN.md` y `testing-strategy.md`, ya actualizados.

---

## ADR-021 — Reportes de errores y sugerencias: solo por correo, sin guardarlos, y la respuesta espera al SMTP

**Contexto.** Quien usa Horbit necesita reportar un error o proponer una idea desde la app (F1-10). El correo por SMTP ya está configurado (ADR-010), pero un fallo de envío solo se anotaba en el registro del servidor. El panel de administración no muestra contenido escrito por las personas (ADR-015), y el plan gratuito de correo se comparte con la recuperación de contraseña y los recordatorios. Aprobado por el responsable del producto el 2026-12-28. Unidad: F1-10.
**Decisión.**
- **Solo correo** al buzón de contacto (`CONTACT_EMAIL` en `core/mailer.py`), con respuesta dirigida al correo de la cuenta. Horbit no guarda el reporte en la base ni en sus registros.
- **La respuesta espera al SMTP:** 204 solo si el servidor de correo aceptó el mensaje; si no, 503 `feedback_not_sent` y la persona conserva lo escrito. `send_email` devuelve `bool`; los demás correos lo ignoran y no cambian.
- **Sin transacción abierta durante el envío:** `commit` antes de hablar con el SMTP.
- **Dos límites en 24 horas:** 10 por cuenta y 50 entre todas, para que crear cuentas no agote la cuota de correo. Un envío fallido gasta cuota; un 422 no.

**Alternativas descartadas.** Guardarlos para el panel de administración, solo o además del correo: migración, pantalla nueva, incluirlos en la exportación y ampliar ADR-015. Enviar en segundo plano (`BackgroundTasks`): confirmaría sin saber si salió. Un issue automático en GitHub: el repositorio es público. Adjuntar capturas: suelen mostrar clientes e importes.
**Consecuencias.** El canal depende del correo: si el SMTP está caído no llega nada, y el historial es el buzón. Borrar la cuenta o exportar los datos no alcanza a esos correos, que además pasan por el proveedor SMTP: se borran a mano. El límite de 50 es compartido, así que unas pocas cuentas pueden cerrar el canal para todas durante 24 horas. La petición puede tardar lo que tarde el SMTP (10 s por paso de red, sin tope total). Sin migración, variables ni servicios nuevos. Afecta a: `api-contracts.md`, `security-architecture.md`, `system-architecture.md` y la política de privacidad, ya actualizados.

---

## ADR-022 — Identidad visual: marco espacio, hoja papel y empresas como planetas pastel

**Contexto.** ADR-014 describe una identidad que el rediseño 2026 ya sustituyó en el código. Además, los planetas de empresa (un círculo saturado con un brillo) se querían en pastel, con textura y luz y sin órbita, y había que fijar de una vez las reglas que comparten el logo, los planetas y las órbitas. Reemplaza a ADR-014. Aprobado por el responsable del producto el 2027-01-01. Unidad: F1-19.
**Decisión.**
- **Base (rediseño 2026):** marco «espacio» oscuro y hoja «papel» clara, Geist y Big Shoulders Display, Solar solo para lo vivo, el foco y la marca. Detalle en `docs/design/redesign-2026/`.

Construido en F1-19:
- **Pastel solo en los planetas, como presentación.** El color guardado y la API no cambian; `stickers.ts` traduce cada uno de los 8 valores a su pastel y a su tono profundo. Barras, calendario y efemérides conservan sus colores.
- **Un planeta de empresa no lleva órbita propia** (tampoco en su ficha). Puede recorrer la de un sistema.
- **Un solo dibujo, la clase CSS `.planet`** de `global.css`, para React y Astro. Luz y sombra en CSS; las franjas son máscaras SVG (`styles/planet/`) teñidas con el tono profundo; el nivel de detalle lo elige una consulta de contenedor según el ancho del propio planeta.

Construido en F1-23:
- **Logo: planeta Solar con anillo inclinado y sin luna** (decidido por el usuario el 2027-01-01). El anillo ya da la idea de órbita; una luna se lee como un punto suelto y ensucia el dibujo a 16 px.
- **El mismo logo en todas partes,** incluidos el sol de los sistemas de órbitas, el favicon, la imagen para redes y el PDF, este con una versión simplificada dibujada en código (ADR-011). En la web es la clase CSS `.brand-mark` de `global.css` (`styles/brand/`).

Decidido y pendiente de construir:
- **Profundidad de las órbitas (F1-15),** vistas desde un poco arriba: el centro de cada planeta va siempre sobre su línea; en la mitad trasera el sol tapa planeta y línea; en la delantera pasan por debajo del sol sin tocarlo; dos planetas nunca se tocan, tampoco en órbitas distintas; en la mitad delantera va encima el más lejano del sol y en la trasera, el más cercano.

**Alternativas descartadas.** Pastel en toda la app: lo planificado y lo trabajado se distinguen por el tono claro y el pleno. Cambiar los valores guardados: migración y cambio de contrato solo por presentación. Conservar la órbita en la ficha: sería el único planeta de empresa con órbita. Un componente por framework: dos copias se separan. SVG con `<defs>`: exige identificadores únicos. Una propiedad `size`: los anchos relativos (`cqw`, `clamp()`) solo los conoce el navegador.
**Consecuencias.** Cada uso de `.planet` debe fijar su ancho. Un color nuevo necesita su pastel y su tono profundo en `stickers.ts`, y `stickers.test.ts` comprueba que se distinga de los demás y del fondo. Frente a Figma, las franjas se ven algo más grisáceas en la zona de luz y a densidad 1x el navegador redondea el contorno a píxeles enteros. Sin migración, dependencias ni servicios nuevos. Afecta a: `01-direccion-creativa.md` y `02-movimiento.md`, ya actualizados en lo que toca a esta unidad; `DESIGN.md` y `docs/design/design-system.md` aún describen la identidad de ADR-014.
