# Despliegue y CI de Horbit

Guía para llevar Horbit a producción (bloque 0 del [roadmap](product/roadmap.md): L-02 a L-05 y L-10) y para verificar cada cambio con integración continua.

> **Estado actual: despliegue gratuito de la beta (sección 0).** Es lo que implementan los archivos del repositorio. Las secciones 1 y 2 (VPS con Docker Compose y Caddy, y la comparativa de proveedores) son una **alternativa** para cuando haya presupuesto; sus bloques de código siguen siendo de ejemplo.
>
> **Todo el código de las secciones 1 a 3 es de ejemplo.** El repositorio todavía no contiene Dockerfiles, `docker-compose.prod.yml`, `Caddyfile` ni `.github/workflows/`. Copia los bloques a esos archivos, ajústalos y pruébalos antes de confiar en ellos. Las versiones de imágenes y acciones son orientativas: fíjalas a la última estable al crearlos.

Contenido:

0. [Despliegue gratuito (beta, presupuesto 0)](#0-despliegue-gratuito-beta-presupuesto-0)
1. [Desplegar con Docker](#1-desplegar-con-docker)
2. [Dónde desplegar](#2-dónde-desplegar)
3. [Cómo hacer CI](#3-cómo-hacer-ci)
4. [Fuentes](#fuentes)

---

## 0. Despliegue gratuito (beta, presupuesto 0)

Esta sección **sustituye por ahora** el diseño de VPS con Caddy de las secciones 1 y 2, que quedan como **alternativa** para cuando haya presupuesto. Todo corre en planes gratuitos. Archivos del repositorio que lo implementan: `render.yaml`, `backend/Dockerfile`, `frontend/functions/api/[[path]].ts`, `frontend/public/_routes.json` y `.github/workflows/backup.yml`.

> **Verificación.** Los datos de Render, Cloudflare, GitHub, age y Brevo se contrastaron con su documentación en diciembre de 2026 (ver [Fuentes](#fuentes)). Lo que no pude verificar lleva la marca "verificar". Los límites de los planes gratuitos cambian: revísalos antes de depender de ellos.

### 0.1 Arquitectura

```
Navegador ──HTTPS──► Cloudflare Pages  https://<sitio>.pages.dev
                       ├─ /*      ──► archivos estáticos (frontend/dist)
                       └─ /api/*  ──► Pages Function (proxy)
                                        │  añade X-Horbit-Proxy-Secret y X-Horbit-Client-IP
                                        ▼
                                  Render (web service free, Docker, 1 worker uvicorn)
                                  https://horbit-api.onrender.com
                                        │  postgresql+psycopg, sslmode=require
                                        ▼
                                  Neon (PostgreSQL 16, free)
Render ──SMTP 2525 + STARTTLS──► Brevo (smtp-relay.brevo.com)
GitHub Actions (diario) ──pg_dump──► Neon ─► cifrado con age ─► artefacto (30 días)
UptimeRobot ──cada 5 min──► https://<sitio>.pages.dev/api/live
```

### 0.2 Por qué cada pieza y qué límites tiene

| Pieza | Decisión y límites | Verificado |
|---|---|---|
| Cloudflare Pages | Sirve el estático. El mismo origen se logra con una **Pages Function** que reenvía `/api/*` al backend: así la cookie `horbit_session` (`SameSite=Lax`) es de primera parte y el `Origin` coincide con `ALLOWED_ORIGINS`. Un archivo `_redirects` **no** puede hacer de proxy hacia un dominio externo. Las Functions cuentan para la cuota del plan Workers Free (100 000 peticiones al día en total, se reinicia a medianoche UTC). Los estáticos son gratuitos e ilimitados siempre que las Functions no se invoquen en cada ruta: por eso `frontend/public/_routes.json` limita la invocación a `/api/*`. | Sí (doc de Pages: precios y rutas de Functions) |
| `functions/` en la raíz del proyecto | Debe estar en la raíz del proyecto de Pages (aquí `frontend/`, no en `dist`). Pages genera `_routes.json` solo si no existe uno; el nuestro es explícito para no depender de ello. | Sí |
| Render free | Se duerme tras 15 min sin tráfico y tarda alrededor de un minuto en despertar; 750 h de instancia al mes por espacio de trabajo. Puede reiniciarse en cualquier momento, no tiene shell ni jobs, y bloquea los puertos SMTP 25, 465 y 587 (por eso se usa 2525). `PORT` por defecto es 10000 y el servicio debe escuchar en `0.0.0.0`. | Dormirse, 750 h y `PORT`: sí. Bloqueo SMTP y reinicios: dato del diseño, **verificar** en <https://render.com/docs/free> |
| Neon free | PostgreSQL 16, solo 6 h de restauración a un punto en el tiempo (de ahí la copia diaria propia) y 100 CU-h de cómputo al mes. Un `SELECT 1` frecuente mantiene la base despierta y gasta esas horas: por eso el monitor usa `/api/live` (sin base de datos) y no `/api/health`. La conexión directa (sin `-pooler`) es la adecuada para `pg_dump` y migraciones. | Conexión directa: sí. Los números 6 h y 100 CU-h: dato del diseño, **verificar** en <https://neon.com/docs/introduction/plans> |
| Brevo SMTP | `smtp-relay.brevo.com`, puerto 587 o **2525** con STARTTLS (puerto 465 con SSL). Se necesita una **clave SMTP** (no una clave de API) y un remitente verificado. Límite diario del plan gratuito: **verificar** en Brevo. | Puertos y clave SMTP: sí |
| GitHub Actions (copias) | `cron` se evalúa en UTC. En un repositorio **público** los workflows programados se desactivan solos tras 60 días sin actividad en el repositorio. Los artefactos de repositorios públicos los puede descargar cualquier usuario con sesión: por eso se cifran. | Sí |
| age | `age-keygen` genera el par; se cifra con `age -r <clave pública>` y se descifra con `age -d -i <clave privada>`. | Sí |

**`PROXY_SECRET` y `render.yaml`.** No usa `generateValue` porque el mismo valor tiene que existir en Cloudflare (la Function lo envía) y en Render (el backend lo compara). Lo generas tú una vez, lo guardas en tu gestor de contraseñas y lo pegas en ambos sitios (`sync: false` hace que Render te lo pida al crear el Blueprint).

**Por qué `--no-proxy-headers`.** El backend ya no confía en `X-Forwarded-For`. La IP del cliente para los límites de intentos llega en `X-Horbit-Client-IP`, copiada de `CF-Connecting-IP`, y solo se acepta si la petición trae `X-Horbit-Proxy-Secret` correcto. Por eso llamar directamente a `onrender.com` no permite falsear la IP (ver el paso de verificación 0.4).

**Limitaciones de la beta gratuita (asumidas).** Primera petición tras 15 min de inactividad: unos 60 s. Un monitor cada 5 min mantiene el servicio despierto (consume horas de instancia: 24 h × 31 d = 744 h, dentro de las 750 h, pero **sin margen** si hay otro servicio free en el mismo espacio de trabajo). Un solo worker. El limitador de intentos se guarda en PostgreSQL (tabla `rate_limit_hits`, L-10), así que sobrevive a los reinicios de Render; cada intento es una escritura en Neon (**verificar** que el volumen de escrituras y el cómputo siguen dentro del plan). Los recordatorios por correo (ADR-017) salen de un hilo del propio backend: mientras Render duerme no se envían, así que sin el monitor llegan tarde (salen al despertar).

### 0.3 Paso a paso

**(a) Neon**

1. Crea una cuenta en <https://neon.com> y pulsa **New project** (Create project).
2. Nombre: `horbit`. **Postgres version: 16**. **Cloud provider: AWS**, región **AWS US East 1 (N. Virginia)**. Crear.
3. En el panel del proyecto pulsa **Connect**. Branch `main` (production), base de datos `neondb` (o la que elijas), rol por defecto. **Desactiva** el interruptor **Connection pooling** para obtener la cadena **directa** (el host no lleva `-pooler`).
4. Copia la cadena `postgresql://USUARIO:CLAVE@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require`. Si trae `&channel_binding=require`, puedes dejarlo.
5. Conviértela para el backend cambiando solo el esquema: `postgresql+psycopg://USUARIO:CLAVE@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require`. Esta es `DATABASE_URL` (Render). La original (con `postgresql://`) es `NEON_BACKUP_URL` (GitHub, paso f).

**(b) Generar `PROXY_SECRET`**

```bash
openssl rand -hex 32
```

Da 64 caracteres (mínimo exigido: 32). Guárdalo; lo pegarás en Render (c) y en Cloudflare (d). No lo subas al repositorio.

**(c) Render (backend)**

1. Crea una cuenta en <https://render.com> y conecta tu cuenta de GitHub con acceso al repositorio.
2. **New → Blueprint**, elige el repositorio y la rama `main`. Render lee `render.yaml` y propone el servicio `horbit-api` (Docker, plan Free, región Virginia).
3. Rellena las variables que pide (las marcadas `sync: false`):
   - `DATABASE_URL`: la cadena `postgresql+psycopg://...` del paso (a).
   - `PROXY_SECRET`: el valor del paso (b).
   - `ALLOWED_ORIGINS` y `FRONTEND_URL`: de momento pon `https://horbit.pages.dev` (se corrige en (d)).
   - `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM`: se rellenan tras el paso (e); puedes poner un valor provisional y editarlo después.
   - `SENTRY_DSN`: vacío por ahora (paso i).
4. **Apply / Deploy Blueprint**. El primer arranque ejecuta `alembic upgrade head` y luego uvicorn.
5. Cuando termine, copia la URL pública del servicio (`https://horbit-api.onrender.com` o la que te asigne Render; si el nombre `horbit-api` está ocupado, Render añade un sufijo). Comprueba `https://<url>/api/live`: debe responder 200.
6. `autoDeployTrigger: checksPass` hace que Render despliegue solo si pasan los checks de CI de la rama. **Verificar** en el primer push que Render espera a GitHub Actions; si no lo hace, desde **Settings → Build & Deploy → Auto-Deploy** elige "After CI checks pass".

**(d) Cloudflare Pages (frontend)**

1. Crea una cuenta en <https://dash.cloudflare.com>. **Workers & Pages → Create → Pages → Connect to Git**. Autoriza GitHub y elige el repositorio.
2. Configuración de compilación:
   - Production branch: `main`.
   - Framework preset: `Astro` (o "None").
   - **Root directory (advanced): `frontend`** (aquí debe estar la carpeta `functions/`).
   - Build command: `npm run build`.
   - Build output directory: `dist`.
3. Variables de entorno (Environment variables):
   - `SITE_URL` = `https://<proyecto>.pages.dev` (la URL que tendrá el sitio; si el nombre del proyecto es `horbit`, `https://horbit.pages.dev`). Sin barra final.
   - `BACKEND_ORIGIN` = la URL de Render del paso (c), sin barra final.
   - `PROXY_SECRET` = el valor del paso (b), pulsando **Encrypt** para que sea un secreto.
   - Opcional: `NODE_VERSION` = `24`. Pages lee `.nvmrc` y `.node-version` (la doc lo confirma); `frontend/.nvmrc` contiene `24`, así que no hace falta, pero fijarlo evita sorpresas.
4. **Save and Deploy**. Si cambias variables o secretos después, hay que **volver a desplegar** para que se apliquen.
5. Copia la URL final de `*.pages.dev`. Si no coincide con `SITE_URL`, corrige `SITE_URL` y vuelve a desplegar (las canónicas y el sitemap se fijan al compilar).
6. Vuelve a **Render → horbit-api → Environment** y pon `ALLOWED_ORIGINS` y `FRONTEND_URL` con esa URL (`https://...pages.dev`, https, sin barra final). Render reinicia el servicio.
7. Abre `https://<sitio>.pages.dev/api/live`: debe devolver 200 a través de la Function (la primera vez puede tardar ~1 min si Render dormía).

**(e) Brevo (correo)**

1. Crea una cuenta en <https://www.brevo.com>.
2. **Settings (engranaje) → SMTP & API → pestaña SMTP**. Anota el **Login** (es el usuario SMTP, `SMTP_USERNAME`) y pulsa **Generate a new SMTP key**: esa clave es `SMTP_PASSWORD`. No uses una clave de API.
3. Verifica el remitente: **Senders, domains & dedicated IPs → Senders → Add a sender**, con una dirección que controles (te llega un código por correo). Con un dominio propio deberías además autenticarlo (SPF/DKIM/DMARC); con una dirección tipo Gmail, algunos receptores pueden mandar el correo a spam (**verificar** la política vigente de Brevo para remitentes gratuitos).
4. En Render pon `SMTP_USERNAME`, `SMTP_PASSWORD` y `MAIL_FROM` (por ejemplo `Horbit <tu-remitente-verificado@ejemplo.com>`). `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=2525` y `SMTP_USE_TLS=true` ya vienen en `render.yaml`.
5. Opcional: Brevo permite restringir la clave SMTP a IP autorizadas, pero Render free no tiene IP de salida fija, así que déjalo desactivado.

**(f) Copias de seguridad (L-04)**

1. En tu máquina instala age (<https://github.com/FiloSottile/age>) y genera el par:

   ```bash
   age-keygen -pq=false -o horbit-backup-key.txt
   # Public key: age1....  (se imprime en pantalla)
   ```

   **Usa `-pq=false`.** Desde `age` 1.3 la opción por defecto genera una clave postcuántica (`age1pq1...`, muy larga) que el `age` de `apt` en el runner de GitHub (1.2.x) no soporta: el workflow fallaría al cifrar. Con `-pq=false` obtienes la clave clásica `age1...` (62 caracteres).

2. Guarda `horbit-backup-key.txt` **fuera de línea y en al menos dos sitios** (gestor de contraseñas y un USB cifrado). Sin esa clave privada las copias no se pueden abrir. **Nunca** la subas a GitHub, Render ni Cloudflare.
3. En GitHub: **Settings → Secrets and variables → Actions**.
   - Pestaña **Variables → New repository variable**: `BACKUP_AGE_RECIPIENT` = la clave pública `age1...`.
   - Pestaña **Secrets → New repository secret**: `NEON_BACKUP_URL` = la cadena **directa** `postgresql://USUARIO:CLAVE@ep-xxxx...neon.tech/neondb?sslmode=require` (sin `+psycopg`, sin `-pooler`). Mejor aún, usa un rol dedicado de solo lectura para las copias. **No lo crees con el botón de la consola de Neon** (esos roles heredan `neon_superuser`); créalo en **SQL Editor** sobre la base de datos de producción:

   ```sql
   CREATE ROLE horbit_backup WITH LOGIN PASSWORD 'una-clave-larga-solo-letras-y-numeros';
   GRANT pg_read_all_data TO horbit_backup;
   ```

   La cadena de conexión se arma a mano (Neon no muestra la contraseña de los roles creados por SQL): `postgresql://horbit_backup:CLAVE@HOST_DIRECTO/NOMBRE_BD?sslmode=require`, con el host de **Connect** sin *Connection pooling*. Crea el secreto desde la web de GitHub: `gh secret set` ejecutado sin terminal interactiva (por ejemplo con `!` en Claude Code) guarda un secreto **vacío** y el workflow falla con "Falta el secreto NEON_BACKUP_URL".
4. **Actions → backup → Run workflow** (rama `main`). Debe terminar en verde y dejar un artefacto `horbit-AAAAMMDD-HHMM` con un archivo `.dump.age`.
5. Programación: cada día a las 08:15 UTC (03:15 en Bogotá). Retención: 30 días. El workflow nunca sube ni imprime el volcado en claro (lo escribe en un directorio temporal, lo valida con `pg_restore --list`, lo cifra y lo borra). No incluye los datos de `report_shares` (`--exclude-table-data`): así la copia de un enlace revocado no sigue 30 días en el respaldo.

**Aviso de GitHub.** En un repositorio público, los workflows programados se desactivan automáticamente tras 60 días sin actividad en el repositorio. Cómo enterarte: GitHub avisa por correo cuando lo desactiva (**verificar**), pero no confíes en ello. Cada semana (o tras cada despliegue) mira que exista un artefacto de menos de 48 h en **Actions → backup**; si el workflow aparece como "disabled", reactívalo en esa misma pantalla (**Enable workflow**). Un commit normal al repositorio reinicia el contador. Además, el monitor del paso (h) no vigila las copias: añade un recordatorio en tu calendario.

**(g) Simulacro de restauración** (hazlo una vez ahora y luego cada trimestre)

1. Descarga el artefacto (archivo `.dump.age`). El workflow lo sube **sin comprimir** (`archive: false`), así que `gh run download` falla con `zip: not a valid zip file`. Opciones:
   - En la web: **Actions → backup →** ejecución **→ Artifacts**, y pulsa el nombre del artefacto.
   - Con `gh`: obtén el id y baja el archivo tal cual (no es un zip a pesar de la ruta):

     ```bash
     RUN=$(gh run list -R DilnLemos/Horbit --workflow backup.yml -L 1 --json databaseId -q '.[0].databaseId')
     AID=$(gh api repos/DilnLemos/Horbit/actions/runs/$RUN/artifacts -q '.artifacts[0].id')
     gh api repos/DilnLemos/Horbit/actions/artifacts/$AID/zip > horbit.dump.age
     ```
2. Descifra con tu clave privada:

   ```bash
   age -d -i horbit-backup-key.txt -o horbit.dump horbit-AAAAMMDD-HHMM.dump.age
   pg_restore --list horbit.dump | head
   ```

3. En Neon crea una rama de pruebas: **Branches → Create branch** (nombre `restore-test`, desde `main`; el padre no importa porque vaciaremos la base). Copia su cadena directa. **No restaures sobre `main`.**
4. Restaura (necesitas `pg_restore` 16 o superior; con Docker: `docker run --rm -v "$PWD:/work" postgres:16 pg_restore ...`):

   ```bash
   pg_restore --no-owner --no-acl --clean --if-exists \
     --dbname "postgresql://USUARIO:CLAVE@ep-RAMA.us-east-1.aws.neon.tech/neondb?sslmode=require" horbit.dump
   ```

5. Comprobaciones:

   ```sql
   SELECT version_num FROM alembic_version;          -- igual que en producción
   SELECT count(*) FROM users;                       -- cuenta parecida a la de producción
   SELECT max(created_at) FROM users;                -- fecha reciente
   ```

   (Ajusta nombres de tablas y columnas a los del esquema real; **verificar** `users`/`created_at` con `\dt` y `\d users`.)
   Tras restaurar, `report_shares` queda vacía: los enlaces temporales dejan de abrir y hay que crear otros. (La restauración a un punto en el tiempo de Neon sí recupera la tabla: un enlace revocado después de ese instante volvería a abrir hasta vencer.)

6. Borra la rama `restore-test` y el `horbit.dump` en claro del disco.

**(h) UptimeRobot**

1. Crea una cuenta en <https://uptimerobot.com> (plan gratuito).
2. **+ New monitor**: tipo **HTTP(s)**, nombre `Horbit API`, URL `https://<sitio>.pages.dev/api/live`, intervalo **5 minutos**, contacto de alerta: tu correo.
3. No apuntes el monitor a `/api/health`: ejecuta `SELECT 1` y mantendría Neon despierta todo el día, gastando sus 100 CU-h mensuales. Sí atraviesa Cloudflare y Render, así que despierta el backend y valida el proxy.
4. Nota: el plan gratuito de UptimeRobot es de uso no comercial (**verificar** términos vigentes).

**(i) Sentry (opcional)**

1. Crea un proyecto en <https://sentry.io> (plataforma Python/FastAPI) y copia el **DSN**.
2. En Render, pon `SENTRY_DSN` con ese valor. Sin DSN no se envía nada.
3. Elige solo **Error monitoring** al crear el proyecto (sin tracing, perfiles ni logs): el backend ya está configurado para no enviar datos personales. Si Sentry ofrece "configurar con tu agente de código", usa **Set up manually**: el SDK ya está integrado.
4. Para probar, en Sentry abre el proyecto → *Client Keys* y envía un evento de prueba, o espera al primer error real. Aparecerá en *Issues*.

**(j) Lista de comprobación tras desplegar**

- [ ] `https://<sitio>.pages.dev` carga; el código fuente de la página tiene `<link rel="canonical">` con la URL de pages.dev.
- [ ] Registro de una cuenta nueva y cierre de sesión.
- [ ] Inicio de sesión: en las herramientas del navegador (Application → Cookies) existe `horbit_session` en el dominio `*.pages.dev` con `HttpOnly`, `Secure` y `SameSite=Lax`.
- [ ] "Olvidé mi contraseña": llega el correo de Brevo (revisa también spam) y el enlace abre `*.pages.dev`.
- [ ] Exportar un informe en PDF (usa la fuente Geist incrustada).
- [ ] Una operación de escritura (crear actividad o registro de tiempo) funciona: demuestra que `Origin` y `ALLOWED_ORIGINS` coinciden.
- [ ] **La IP real se usa en los límites.** Llamar directamente a Render sin el secreto debe fallar:

  ```bash
  curl -i https://<url-render>/api/v1/auth/login -H 'content-type: application/json' \
    -H 'X-Horbit-Client-IP: 1.2.3.4' -d '{"email":"a@b.co","password":"x"}'   # esperado: 403
  ```

  La Function (a través de pages.dev) sí debe responder (401/422 por las credenciales falsas, no 403).
  Para confirmar que cada visitante tiene su propio contador, repite intentos fallidos desde dos redes distintas y comprueba que no se bloquean mutuamente (**verificar** el código exacto que devuelve el backend cuando no hay secreto: el 403 es el esperado según el diseño del backend, no lo he probado contra el despliegue).
- [ ] `https://<sitio>.pages.dev/api/live` responde 200 y `https://<sitio>.pages.dev/api/docs` no existe (producción).
- [ ] El workflow `backup` termina en verde y el simulacro (g) se ha hecho una vez.
- [ ] El monitor de UptimeRobot está en verde.

### 0.4 Problemas conocidos y cómo se resuelven

| Síntoma | Causa probable |
|---|---|
| 502 con el mensaje "No pudimos conectar con el servidor" | Render está dormido o reiniciando (espera ~1 min) o `BACKEND_ORIGIN` es incorrecto. |
| 500 "Ocurrió un error inesperado" en todo `/api/*` | Falta `BACKEND_ORIGIN` o `PROXY_SECRET` en Cloudflare (o tiene menos de 32 caracteres). Corrige y **vuelve a desplegar**. |
| 403 `forbidden_origin` al registrarse o iniciar sesión | `ALLOWED_ORIGINS` en Render no es exactamente la URL de pages.dev (https, sin barra final). |
| El backend no arranca en Render con "PROXY_SECRET es obligatorio" | Falta la variable o mide menos de 32 caracteres. |
| El correo no llega | Remitente sin verificar en Brevo, clave SMTP equivocada (¿clave de API?) o puerto distinto de 2525. |

---

### 0.5 Hacer cambios en producción: qué tener en cuenta

Un `push` a `main` actualiza la web, pero cada pieza se despliega a su manera:

- **Frontend (Cloudflare Pages):** compila y publica solo en 1-2 minutos, sin esperar a las pruebas. Si la compilación falla, sigue publicado el sitio anterior.
- **Backend (Render):** `autoDeployTrigger: checksPass` en `render.yaml`: solo despliega si pasa el CI. Si una prueba falla, el servicio sigue con la versión anterior. Tarda unos 3-5 minutos entre CI y Render.

Cuidados:

1. **Migraciones (lo más delicado).** Al arrancar, el contenedor ejecuta `alembic upgrade head` antes de `uvicorn`, sobre los **datos reales** y sin marcha atrás automática. Las migraciones aditivas (columna nueva con valor por defecto o nula, tabla nueva) son seguras. Borrar o renombrar columnas o cambiar tipos puede perder datos o romper la versión anterior: hazlo en dos pasos (primero añadir y usar lo nuevo, después retirar lo viejo). Antes de una migración riesgosa, lanza a mano el workflow `backup`. El CI valida las migraciones con una base vacía, así que una migración puede pasar las pruebas y fallar con datos reales. La `0007_report_shares` (F1-21) es solo aditiva: una tabla nueva, sin tocar datos. La `0008_task_priority_order` (F1-14) es aditiva, pero rellena el puesto de todas las actividades existentes: lanza `backup` antes de publicarla.
2. **Frontend y backend no se despliegan a la vez.** Si cambias un endpoint y la pantalla que lo usa en el mismo commit, durante unos minutos puede haber un desajuste. Mantén la API compatible hacia atrás: añade el endpoint nuevo primero y retira el viejo después.
3. **Cada despliegue reinicia el servicio**, y Render gratis duerme tras inactividad (la primera petición tarda ~50 s). Las sesiones y los datos no se pierden, pero quien esté conectado puede ver un error breve.
4. **Variables de entorno.** Cambiarlas en Render redespliega, pero no pasan por Git: si añades una variable nueva, también va en `render.yaml` y en esta guía, o el siguiente cambio la olvidará. Las claves de las copias (`NEON_BACKUP_URL`) se cambian por la web de GitHub, no con `gh` sin terminal.
5. **Prueba en local antes del push:** las pruebas del backend (`pytest`, `ruff`, `mypy`) y `astro check` en el frontend. Es más rápido que esperar a que falle el CI.
6. **Textos legales** (privacidad y términos): cada cambio altera lo que aceptan los usuarios. Si es sustancial, hay que avisarles antes, como dice la sección 11 de la política. La política, los términos y `TERMS_VERSION` usan la fecha 2026-12-31: si se publica otro día, los tres necesitan la fecha nueva.
7. **Trabaja en una rama que salga de `dev` y abre el pull request hacia `dev`:** el CI corre sin desplegar, y Cloudflare Pages genera una vista previa del frontend. Cuando haya varias funciones terminadas, abre un pull request de `dev` a `main` (con *merge commit*, para que las dos ramas no diverjan): ese merge es el que despliega. Antes de hacerlo, revisa todas las migraciones y variables de entorno nuevas acumuladas en `dev`.
8. **Reportes desde la app (F1-10):** tras publicar, envía uno real desde «Reportar o sugerir» y comprueba que llega al buzón de contacto y no cae en spam.

Si algo sale mal: en Render, **Rollback** a un despliegue anterior (no deshace migraciones), o `git revert` y push. Sentry avisa por correo de los errores nuevos del backend.

### 0.6 Panel de administración: nombrar al primer administrador

La migración `0004_admin_panel` (rol, suspensión y última actividad en `users`; tabla `admin_audit_log`) es **solo aditiva**: columnas con valor por defecto o nulas y una tabla nueva, con un único `UPDATE` que rellena `last_seen_at` desde las sesiones. Aun así, lanza a mano el workflow `backup` antes de desplegarla. Tras el despliegue todas las cuentas tienen el rol `user` y nadie puede entrar al panel.

Para nombrar al primer administrador, desde `backend/` en tu equipo y con la URL de Neon (la misma de `DATABASE_URL` en Render; no la guardes en ningún archivo del repositorio):

```bash
cd backend
DATABASE_URL='postgresql+psycopg://<usuario>:<clave>@<host-neon>/<base>?sslmode=require' \
  uv run python -m app.cli grant-admin tu-correo@dominio.co
# Para quitar el rol: … uv run python -m app.cli revoke-admin otro-correo@dominio.co
```

La cuenta debe existir (regístrate antes en la web). El comando es idempotente y deja una entrada con autor `cli` en `admin_audit_log`. No hay variables de entorno nuevas. Los siguientes administradores se nombran desde el propio panel (`PUT /api/v1/admin/users/{id}/role`); nadie puede cambiar su propio rol. Detalle en `docs/specifications/admin.spec.md`.

## 1. Desplegar con Docker (alternativa: VPS)

### 1.1 Arquitectura obligatoria: mismo origen

Horbit se despliega como **un solo dominio** con dos piezas detrás de un proxy inverso:

```
Navegador ──HTTPS──► Caddy (https://horbit.example)
                       ├─ /api/*  ──► uvicorn (backend, :8000, red interna)
                       └─ el resto ─► frontend/dist (archivos estáticos)
                                      uvicorn ──► PostgreSQL 16 (red interna)
```

No es una preferencia: lo exige el diseño de seguridad (ADR-004 y ADR-005).

| Requisito | Por qué |
|---|---|
| Frontend y `/api` en el mismo origen | La sesión es una cookie `horbit_session` con `HttpOnly`, `SameSite=Lax`, `Secure` y 30 días. Con el mismo origen es de primera parte, JavaScript no puede leerla y no hace falta CORS con credenciales. El cliente llama a `/api/v1` relativo. |
| `ALLOWED_ORIGINS` igual al origen público | La protección CSRF compara el encabezado `Origin` de todo método que modifica datos (POST, PATCH, DELETE) con esta lista. Si no coincide, la API responde `403 forbidden_origin`. |
| `COOKIE_SECURE=true` y HTTPS | Sin `Secure` la cookie viaja en claro. El valor por defecto ya es `true`. |
| uvicorn con `--forwarded-allow-ips=<IP del proxy>` | Los límites de intentos (login, recuperación, registro) cuentan por IP. Esa IP sale de `X-Forwarded-For`, y uvicorn solo la acepta de las IP listadas. Con `'*'` cualquiera podría inventar su IP en la cabecera y saltarse el límite (hallazgo H-01, cubierto por `test_forwarded_for_cannot_pick_the_rate_limited_ip`). Nunca uses `'*'`. |
| El proxy reescribe `X-Forwarded-For` | Debe poner la IP real del cliente, no reenviar la que traiga la petición. Caddy lo hace por defecto si no declaras `trusted_proxies`. |
| `--workers 1` | El limitador vive en memoria de cada proceso (L-10). Con varios workers o réplicas cada uno cuenta aparte y el límite real se multiplica. Un worker basta para una beta. Para escalar, mueve el limitador a PostgreSQL o Redis antes. |
| `/404.html` con estado 404 | Astro genera `404.html`, pero un servidor estático lo devolvería con 200 si no se configura. |
| `SITE_URL` al compilar | Fija canónicas, Open Graph y sitemap. Se lee al construir, no al ejecutar. |

El backend ya añade `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store` y, en producción, HSTS en las respuestas de `/api`. El proxy debe **no duplicar** esas cabeceras en `/api`; solo debe añadir las de los archivos estáticos.

En producción `ENVIRONMENT=production` desactiva `/api/docs` y `/api/openapi.json`. Si falta la variable, el valor por defecto ya es `production`.

### 1.2 Estructura de archivos sugerida

```
backend/Dockerfile
frontend/Dockerfile
deploy/Caddyfile
docker-compose.prod.yml      # no confundir con docker-compose.yml (solo desarrollo)
.env                         # secretos de producción; NUNCA al repositorio
```

### 1.3 Dockerfile del backend (ejemplo)

`backend/Dockerfile`. Construye el contexto desde `backend/`. Usa `uv.lock` para instalaciones reproducibles. `[tool.uv] package = false`, así que solo se instalan las dependencias y el código se copia aparte.

```dockerfile
# EJEMPLO. backend/Dockerfile
# syntax=docker/dockerfile:1

# ---- Etapa 1: instalar dependencias con uv (solo producción, sin el grupo dev) ----
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS builder
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
# Copiar solo los manifiestos primero: esta capa se reutiliza mientras no cambien las dependencias.
COPY pyproject.toml uv.lock ./
# --frozen: respeta uv.lock sin recalcularlo. --no-dev: sin pytest, ruff ni mypy.
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev

# ---- Etapa 2: imagen final, sin uv ni herramientas de compilación ----
FROM python:3.12-slim-bookworm AS runtime
# Usuario sin privilegios.
RUN groupadd --system --gid 10001 horbit \
 && useradd --system --uid 10001 --gid horbit --home-dir /app --shell /usr/sbin/nologin horbit
WORKDIR /app
COPY --from=builder --chown=horbit:horbit /app/.venv /app/.venv
# alembic.ini usa %(here)s: debe estar en /app junto a la carpeta alembic/.
COPY --chown=horbit:horbit alembic.ini ./
COPY --chown=horbit:horbit alembic ./alembic
COPY --chown=horbit:horbit app ./app

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
USER horbit
EXPOSE 8000

# Healthcheck sin curl (la imagen slim no lo trae): consulta /api/health, que ejecuta SELECT 1.
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2).status == 200 else 1)"

# 1) Migraciones. 2) uvicorn con 1 worker (el limitador de intentos está en memoria, L-10).
#    FORWARDED_ALLOW_IPS es la IP del proxy (la fija docker-compose.prod.yml). ':?' aborta si falta,
#    para no arrancar nunca sin ella. exec: uvicorn pasa a ser PID 1 y recibe SIGTERM.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1 --proxy-headers --forwarded-allow-ips=${FORWARDED_ALLOW_IPS:?define FORWARDED_ALLOW_IPS}"]
```

Notas:

- `alembic upgrade head` en cada arranque es seguro con un solo contenedor de backend. Con varias réplicas, ejecútalo como paso aparte (sección 1.8) para que no corran dos migraciones a la vez.
- `uvicorn[standard]` ya trae `--proxy-headers` activo por defecto; se deja explícito por claridad.
- `DATABASE_URL` es obligatoria (no tiene valor por defecto): sin ella, la aplicación ni arranca.

### 1.4 Dockerfile del frontend (ejemplo)

El frontend es estático: se compila en una etapa de Node y se sirve con Caddy. `npm run build` ejecuta `astro check && astro build`, así que un error de tipos rompe la imagen (es lo que queremos).

```dockerfile
# EJEMPLO. frontend/Dockerfile (contexto: frontend/)
# syntax=docker/dockerfile:1

# ---- Etapa 1: compilar el sitio estático ----
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# SITE_URL se "hornea" en el HTML (canónicas, Open Graph, sitemap, robots.txt): hay que pasarla
# al construir. Debe ser la URL pública final, con https y sin barra final.
ARG SITE_URL
ENV SITE_URL=${SITE_URL}
RUN test -n "$SITE_URL" || (echo "Falta --build-arg SITE_URL=https://tu-dominio" && exit 1)
RUN npm run build          # genera /app/dist

# ---- Etapa 2: Caddy sirve dist y hace de proxy de /api ----
FROM caddy:2-alpine AS runtime
COPY --from=build /app/dist /srv
COPY deploy/Caddyfile /etc/caddy/Caddyfile
```

El `Caddyfile` vive en `deploy/`, fuera de `frontend/`. Para que el `COPY` funcione, usa la raíz del repositorio como contexto en compose (`context: .`, `dockerfile: frontend/Dockerfile`) y escribe las rutas como `frontend/package.json`, etc. Alternativa más simple: montar el `Caddyfile` como volumen (como en el compose de abajo) y quitar esa línea `COPY`.

### 1.5 Caddyfile (ejemplo)

Con `trailingSlash: 'never'` y `build.format: 'file'`, Astro genera `login.html`, `app/dashboard.html`, etc. y las URL públicas son `/login`, `/app/dashboard` (sin barra final). Cloudflare Pages sirve `/login` desde `login.html` con 200; con `'directory'` respondía 308 hacia `/login/`, en contra de las canónicas y del sitemap. Por eso `try_files` prueba el archivo, luego `{path}/index.html` y luego `{path}.html`.

```caddyfile
# EJEMPLO. deploy/Caddyfile
# Caddy obtiene y renueva el certificado TLS solo (Let's Encrypt), si el DNS apunta al servidor
# y los puertos 80 y 443 están abiertos.
{$SITE_ADDRESS:horbit.example.com} {
	encode zstd gzip

	# --- API: proxy al backend en la red interna ---
	handle /api/* {
		# Caddy reescribe X-Forwarded-For con la IP real del cliente (no confía en la que llegue)
		# mientras no declares `trusted_proxies`. Se deja explícito:
		reverse_proxy backend:8000 {
			header_up X-Forwarded-For {remote_host}
			health_uri /api/health
			health_interval 30s
		}
		# Sin `header` aquí: SecurityMiddleware ya pone nosniff, X-Frame-Options, Referrer-Policy,
		# Cache-Control: no-store y HSTS. Duplicarlas no aporta nada.
	}

	# --- Estático: frontend/dist ---
	handle {
		root * /srv
		# /login -> login/index.html ; /app/dashboard -> app/dashboard/index.html
		try_files {path} {path}/index.html {path}.html
		file_server

		header {
			X-Content-Type-Options nosniff
			X-Frame-Options DENY
			Referrer-Policy strict-origin-when-cross-origin
			Strict-Transport-Security "max-age=31536000; includeSubDomains"
			# CSP básica. Astro inserta scripts y estilos en línea, por eso 'unsafe-inline'.
			# Probar en el navegador (consola) y endurecer con hashes si se puede.
			Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
			# HTML siempre revalidado: así un despliegue nuevo se ve al instante.
			Cache-Control "no-cache"
			-Server
		}

		# Archivos con hash en el nombre: inmutables durante un año.
		@assets path /_astro/*
		header @assets Cache-Control "public, max-age=31536000, immutable"
	}

	# --- Página 404: devuelve 404.html CON estado 404 (no 200) ---
	# Solo para 404: un 502 del backend no debe mostrar la página "no encontrada".
	@notfound expression {http.error.status_code} == 404
	handle_errors @notfound {
		root * /srv
		rewrite * /404.html
		file_server
	}
}
```

Comprobaciones: `caddy validate --config deploy/Caddyfile` y, ya en marcha, `curl -I https://dominio/no-existe` debe mostrar `404`. Si `Cache-Control: no-cache` global pisa el de `/_astro/*`, ejecuta `curl -I` sobre un archivo de `_astro` y ajusta el orden. Con `header @assets` se aplica después y lo reemplaza.

### 1.6 `docker-compose.prod.yml` (ejemplo)

PostgreSQL y el backend no publican puertos: solo Caddy escucha hacia fuera. La red tiene una subred fija para que Caddy tenga una IP conocida y estable, que es la que uvicorn acepta en `--forwarded-allow-ips`.

```yaml
# EJEMPLO. docker-compose.prod.yml  (uso: docker compose -f docker-compose.prod.yml --env-file .env up -d)
services:
  db:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - horbit-pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER} -d ${POSTGRES_DB}"]
      interval: 5s
      timeout: 3s
      retries: 10
    networks: [internal]          # sin "ports": no se expone a Internet

  backend:
    build:
      context: ./backend
    image: horbit-backend:${HORBIT_TAG:-latest}
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    env_file: .env                # ENVIRONMENT, DATABASE_URL, ALLOWED_ORIGINS, SMTP_*, etc.
    environment:
      FORWARDED_ALLOW_IPS: 172.28.0.10   # IP fija de Caddy (abajo). Nunca '*'.
    networks: [internal]

  caddy:
    build:
      context: ./frontend
      args:
        SITE_URL: ${SITE_URL}
    image: horbit-web:${HORBIT_TAG:-latest}
    restart: unless-stopped
    depends_on:
      backend:
        condition: service_healthy
    environment:
      SITE_ADDRESS: ${SITE_ADDRESS}      # solo el dominio, sin https://
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"                     # HTTP/3
    volumes:
      - caddy-data:/data                  # certificados: NO perderlo (límites de Let's Encrypt)
      - caddy-config:/config
    networks:
      internal:
        ipv4_address: 172.28.0.10

networks:
  internal:
    ipam:
      config:
        - subnet: 172.28.0.0/24

volumes:
  horbit-pgdata:
  caddy-data:
  caddy-config:
```

Ajusta el `COPY deploy/Caddyfile` del Dockerfile del frontend o móntalo con `- ./deploy/Caddyfile:/etc/caddy/Caddyfile:ro` en `caddy`.

### 1.7 Variables de entorno

Nombres exactos de `backend/app/core/config.py` (pydantic-settings no distingue mayúsculas). Ejemplo de `.env` de producción al final de la tabla.

| Variable | Defecto | Producción | Notas |
|---|---|---|---|
| `ENVIRONMENT` | `production` | `production` | Valores: `development`, `test`, `production`. En producción se apagan `/api/docs` y `/api/openapi.json` y se envía HSTS. |
| `DATABASE_URL` | obligatoria | `postgresql+psycopg://horbit:CLAVE@db:5432/horbit` | Driver `psycopg` (v3). Dentro de Docker el host es `db` y el puerto `5432` (el `5433` es solo el del host en desarrollo). Si la clave tiene caracteres especiales, codifícala en URL. |
| `ALLOWED_ORIGINS` | `http://localhost:4321,http://127.0.0.1:4321` | `https://horbit.example.com` | Lista separada por comas, **origen exacto** (esquema + dominio, sin barra final ni ruta). Si falla, todo POST/PATCH/DELETE da 403. |
| `FRONTEND_URL` | `http://localhost:4321` | `https://horbit.example.com` | Base de los enlaces de los correos (recuperación de contraseña). |
| `COOKIE_SECURE` | `true` | `true` | Solo `false` en desarrollo local sin HTTPS. |
| `SESSION_TTL_DAYS` | `30` | `30` | Duración de la sesión. |
| `PASSWORD_RESET_TTL_MINUTES` | `60` | `60` | Validez del enlace de recuperación. |
| `SMTP_HOST` | vacío | host del proveedor | Si falta en producción, los correos **no se envían** (solo se registra un error). Imprescindible para recuperar contraseñas (L-07). |
| `SMTP_PORT` | `1025` | `587` | Puerto del proveedor (587 con STARTTLS). |
| `SMTP_USERNAME` | vacío | usuario SMTP | Se usa solo si también hay `SMTP_PASSWORD`. |
| `SMTP_PASSWORD` | vacío | clave SMTP | Secreto. |
| `SMTP_USE_TLS` | `false` | `true` | Ejecuta `STARTTLS`. El código no soporta SMTPS directo (puerto 465), usa 587. |
| `MAIL_FROM` | `Horbit <no-reply@horbit.local>` | `Horbit <no-reply@horbit.example.com>` | El dominio debe tener SPF, DKIM y DMARC, o los correos irán a spam. |

Variables que **no** son de `config.py` pero usa esta guía:

| Variable | Dónde | Notas |
|---|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Contenedor `db` | Deben coincidir con `DATABASE_URL`. |
| `SITE_URL` | Argumento de compilación del frontend | `https://horbit.example.com`. Solo se lee al construir. |
| `SITE_ADDRESS` | Caddy | Dominio sin esquema. |
| `FORWARDED_ALLOW_IPS` | Contenedor backend | IP del proxy, la consume `--forwarded-allow-ips`. |
| `API_PROXY_TARGET` | Solo `astro dev/preview` y E2E | No se usa en producción: ahí el proxy es Caddy. |

```bash
# EJEMPLO. .env (en el servidor, permisos 600, fuera de git)
POSTGRES_USER=horbit
POSTGRES_PASSWORD=<genera-una-clave-larga>      # p. ej. openssl rand -base64 32 (sin / ni + si va en la URL)
POSTGRES_DB=horbit

ENVIRONMENT=production
DATABASE_URL=postgresql+psycopg://horbit:<la-misma-clave>@db:5432/horbit
ALLOWED_ORIGINS=https://horbit.example.com
FRONTEND_URL=https://horbit.example.com
COOKIE_SECURE=true
SESSION_TTL_DAYS=30
PASSWORD_RESET_TTL_MINUTES=60

SMTP_HOST=smtp.proveedor.example
SMTP_PORT=587
SMTP_USERNAME=<usuario>
SMTP_PASSWORD=<clave>
SMTP_USE_TLS=true
MAIL_FROM=Horbit <no-reply@horbit.example.com>

SITE_URL=https://horbit.example.com
SITE_ADDRESS=horbit.example.com
HORBIT_TAG=2026-12-03
```

### 1.8 Paso a paso

**Requisitos:** un servidor con Docker y Compose, un dominio con el registro DNS `A` (y `AAAA`) apuntando a él, y los puertos 80 y 443 abiertos.

1. **Preparar el servidor.** Clona el repositorio en `/opt/horbit`, crea `.env` (permisos `chmod 600 .env`) y comprueba que el dominio resuelve.
2. **Compilar.** `docker compose -f docker-compose.prod.yml --env-file .env build`. Falla si no hay `SITE_URL`, si `astro check` encuentra errores o si `uv.lock` no coincide con `pyproject.toml`.
3. **Primer arranque.** `docker compose -f docker-compose.prod.yml --env-file .env up -d`. El orden es: PostgreSQL sano, backend (aplica `alembic upgrade head` y arranca uvicorn), Caddy (pide el certificado).
4. **Migraciones.** Ya se aplicaron al arrancar el backend. Para verlo: `docker compose -f docker-compose.prod.yml logs backend | head -30`. Para ejecutarlas a mano o con varias réplicas: `docker compose -f docker-compose.prod.yml run --rm backend alembic upgrade head`.
5. **Verificar.**
   ```bash
   curl -s https://horbit.example.com/api/health          # {"status":"ok"}
   curl -sI https://horbit.example.com/no-existe | head -1 # HTTP/2 404
   curl -sI https://horbit.example.com/login | head -1     # HTTP/2 200
   curl -s -o /dev/null -w "%{http_code}\n" https://horbit.example.com/api/docs   # 404: docs apagadas
   ```
   Después, en el navegador: registra una cuenta, inicia sesión, recarga `/app/dashboard` (la cookie debe persistir) y revisa que la consola no muestre errores de CSP. Prueba "Olvidé mi contraseña" para confirmar el SMTP.
6. **Comprobar que `X-Forwarded-For` es fiable.** Haz 11 inicios de sesión fallidos desde tu casa: el 11.º debe dar `429`. Luego desde otra red: no debe estar bloqueado. Si bloquea a todos a la vez, uvicorn está viendo la IP del proxy (falta o es incorrecta `--forwarded-allow-ips`).
7. **Actualizar.**
   ```bash
   cd /opt/horbit && git pull
   export HORBIT_TAG=$(git rev-parse --short HEAD)
   docker compose -f docker-compose.prod.yml --env-file .env build
   docker compose -f docker-compose.prod.yml --env-file .env up -d      # recrea solo lo que cambió
   ```
8. **Revertir.** Las imágenes se etiquetan con `HORBIT_TAG`. Vuelve a la etiqueta anterior: `HORBIT_TAG=<anterior> docker compose ... up -d`. Ojo: **las migraciones no se revierten solas.** Antes de una migración destructiva haz una copia (siguiente apartado). Si hace falta bajar el esquema: `docker compose ... run --rm backend alembic downgrade -1` (solo si la migración tiene `downgrade`). Para cambios de esquema arriesgados, aplícalos en dos despliegues (primero añadir, luego quitar) para que la versión anterior siga funcionando.

### 1.9 Copias de seguridad de PostgreSQL

Sin copias, un fallo pierde el historial de cobros de los usuarios (L-04). Una copia que no se ha restaurado nunca no es una copia: prueba la restauración antes de abrir la beta.

```bash
#!/usr/bin/env bash
# EJEMPLO. /opt/horbit/backup.sh  (chmod 700)
set -euo pipefail
cd /opt/horbit
DEST=/var/backups/horbit
mkdir -p "$DEST"
STAMP=$(date +%Y%m%d-%H%M%S)
set -a; . ./.env; set +a

# -Fc: formato personalizado, comprimido y restaurable con pg_restore.
docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$DEST/horbit-$STAMP.dump"

# Retención local: 14 días.
find "$DEST" -name 'horbit-*.dump' -mtime +14 -delete

# Copia FUERA del servidor (ejemplo con rclone hacia un bucket S3/B2/R2 ya configurado).
# rclone copy "$DEST/horbit-$STAMP.dump" remoto:horbit-backups/
```

```cron
# EJEMPLO. crontab -e  (todos los días a las 03:15, hora del servidor)
15 3 * * * /opt/horbit/backup.sh >> /var/log/horbit-backup.log 2>&1
```

**Restaurar** (en un entorno de prueba primero; en producción detén el backend para que no escriba):

```bash
docker compose -f docker-compose.prod.yml stop backend
docker compose -f docker-compose.prod.yml exec -T db \
  psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS $POSTGRES_DB;" -c "CREATE DATABASE $POSTGRES_DB;"
docker compose -f docker-compose.prod.yml exec -T db \
  pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner < /var/backups/horbit/horbit-AAAAMMDD-HHMMSS.dump
docker compose -f docker-compose.prod.yml start backend
curl -s https://horbit.example.com/api/health
```

Una copia diaria permite perder hasta 24 horas de datos. Si no es aceptable, usa un PostgreSQL gestionado con recuperación a un punto en el tiempo (sección 2). Guarda también el `.env` en un gestor de secretos: sin él, el dump no basta.

---

## 2. Dónde desplegar

Las dos familias son las del roadmap: PaaS con PostgreSQL gestionado o VPS con Docker Compose y Caddy.

> **Precios: orientativo, verificar precio vigente (consultado en diciembre de 2026).** Salen de las páginas oficiales citadas en [Fuentes](#fuentes); varias son dinámicas y algunas fuentes de terceros se contradicen. Donde no pude verificar un dato, lo digo. Las latencias a Colombia son **estimaciones por distancia, no mediciones**: mídelas con tu proveedor antes de decidir.

### 2.1 Cómo cumple cada opción el mismo origen

| Opción | Cómo se logra |
|---|---|
| **VPS** | Es el diseño de la sección 1: `docker-compose.prod.yml` con Caddy, backend y PostgreSQL. Control total del encabezado `X-Forwarded-For` y de la IP del proxy. |
| **PaaS, un solo contenedor** | Una imagen que ejecuta Caddy (estáticos + proxy de `/api`) y uvicorn en el mismo contenedor (un script de arranque que lanza `alembic upgrade head`, `uvicorn ... --host 127.0.0.1 --forwarded-allow-ips=127.0.0.1` en segundo plano y `caddy run` en primer plano). La plataforma pone su balanceador delante y PostgreSQL es el servicio gestionado. |
| **PaaS, dos servicios** | Sitio estático + servicio web, unidos por enrutamiento de la plataforma (reescritura de `/api/*` hacia el servicio). **No verifiqué** que Render, Railway o Fly ofrezcan esa reescritura por ruta bajo un mismo dominio; confírmalo en su documentación antes de elegir este camino. Sin eso, queda el contenedor único. |

**Advertencia sobre la IP real en un PaaS.** Con un balanceador de la plataforma delante, Caddy verá la IP del balanceador, no la del usuario. Si Caddy reescribe `X-Forwarded-For` con esa IP, todos los usuarios compartirán límite de intentos (y 50 fallos por IP bloquearían a todos). Hay que declarar el rango del balanceador en `trusted_proxies` de Caddy para que conserve la IP real, y comprobar en la plataforma qué cabecera trae la IP del cliente. Esto **debe probarse** con el paso 6 de la sección 1.8, y `--forwarded-allow-ips` seguirá siendo solo `127.0.0.1`.

### 2.2 Comparativa

| | **Render** | **Railway** | **Fly.io** | **Hetzner Cloud** | **DigitalOcean** | **AWS Lightsail** |
|---|---|---|---|---|---|---|
| Tipo | PaaS | PaaS | PaaS (máquinas) | VPS | VPS | VPS |
| PostgreSQL | Gestionado (planes desde 0,1 CPU/256 MB) | Plantilla de base de datos con volumen; copias gestionadas: no verificado | Managed Postgres | Propio en la VM (Docker) | Propio en la VM (existe PostgreSQL gestionado, precio no verificado) | Base gestionada de Lightsail |
| Copias de seguridad | Recuperación a un punto en el tiempo: 3 días en Hobby, 7 en Pro | No verificado | Incluidas en todos los planes | Tú: `pg_dump` + copia externa. Opción de copias de VM diarias, de pago | Tú: `pg_dump`. Copias de Droplet: 20 % (semanal) o 30 % (diaria) del precio | Instantáneas a 0,05 USD/GB-mes; la base gestionada tiene sus copias |
| TLS y dominio propio | Automático | Automático (no verificado en detalle) | Automático (no verificado en detalle) | Caddy (Let's Encrypt) | Caddy | Caddy |
| Regiones | Oregón, Ohio, Virginia, Fráncfort, Singapur | California, Virginia, Ámsterdam, Singapur | Managed Postgres: Fráncfort, São Paulo, Ashburn, Los Ángeles, Chicago (la doc se contradice; ver `fly platform regions`) | Alemania, Finlandia, Singapur, Ashburn (EE. UU. este), Hillsboro | No verificado en esta consulta (hay Nueva York) | Virginia (us-east-1), São Paulo y otras |
| Más cercana a Colombia | Virginia / Ohio | Virginia | Ashburn o São Paulo | Ashburn | Nueva York (no verificado) | Virginia o São Paulo |
| Latencia estimada a Colombia | Virginia suele rondar 60-100 ms (estimación, no medida) | igual | Ashburn igual; São Paulo, similar o mayor | igual (Ashburn) | igual | igual |
| Esfuerzo operativo | Bajo | Bajo | Medio (CLI `flyctl`, volúmenes, redes) | Alto (parches, seguridad, firewall, copias) | Alto | Alto |

Ninguna ofrece región en Colombia en lo que pude verificar. Para una app con datos que viajan poco (JSON pequeños), 60-100 ms a Virginia es aceptable.

### 2.3 Coste mensual orientativo para una beta pequeña

Supuesto: una instancia de la app (Caddy + uvicorn, 1 worker) y una base de datos pequeña. **Orientativo, verificar precio vigente, diciembre de 2026. USD salvo que se indique. No incluye impuestos, tráfico extra ni el dominio.**

| Opción | Cálculo con los precios que pude leer | Total aprox. | Pendiente de verificar |
|---|---|---|---|
| Render | Servicio web 0,5 CPU/512 MB: 7. PostgreSQL 256 MB: 6 (o 1 GB: 19). Almacenamiento ampliable: 0,30/GB | **13 a 26** | Cuota del espacio de trabajo (las fuentes se contradicen: Hobby a 0, Pro desde 19 o 25) y si 512 MB basta para la app. |
| Railway | Plan Hobby: 5 al mes, que incluyen 5 de consumo; lo que exceda se cobra aparte | **desde 5, según consumo** | Consumo real de una app + base de datos y si las copias de la base están incluidas. |
| Fly.io | Managed Postgres plan Developer (256 MB): 4; Basic (1 GB): 38; ambos con copias. La máquina de la app: no la consulté | **desde 4 más la máquina** | Precio de la máquina y de IP; la lista de regiones. El plan de 256 MB es muy justo. |
| Hetzner | VM de 2 vCPU/2 GB en Europa: unos 4 a 6 EUR (según fuentes de terceros). En EE. UU. es más caro y las fuentes se contradicen | **unos 5 a 25, sin confirmar** | Precio exacto en Ashburn y si el plan sigue disponible allí. |
| DigitalOcean | Droplet 1 GB: 6; 2 GB: 12; copias diarias +30 % | **6 a 16** | Región y precio del PostgreSQL gestionado. |
| AWS Lightsail | VM 1 GB: 7 (IPv4 público); 2 GB: 12. Base gestionada 1 GB: 15 (30 con alta disponibilidad) | **12 a 27** (VM + base gestionada) o 7 a 12 con la base en la VM | Que São Paulo tiene precio igual (la página dice que ahí viene con la mitad de transferencia). |

El VPS con PostgreSQL en la propia VM es lo más barato, pero el coste real incluye tu tiempo: parches, firewall, monitorización y restauraciones.

### 2.4 Recomendación

**Para la beta: un PaaS con PostgreSQL gestionado, en una región de EE. UU. este (Virginia/Ohio).** Es lo que apunta el roadmap, y por buenas razones: las copias (L-04) y el TLS quedan resueltos sin operar un servidor, y el esfuerzo del equipo se queda en el producto. Entre las tres:

- **Render** es la opción más directa: servicio web y PostgreSQL gestionado con recuperación a un punto en el tiempo, precios claros (13 a 26 USD/mes) y región en Virginia/Ohio. Es mi primera elección.
- **Fly.io** merece mirarse si quieres São Paulo o copias incluidas desde el plan más barato, a cambio de más trabajo con `flyctl`.
- **Railway** es la más barata de partida, pero no pude verificar copias de la base: no la elijas sin comprobar ese punto.

Sea cual sea, empaqueta la app como **un contenedor con Caddy + uvicorn** (sección 2.1), `--workers 1` y la prueba del paso 6.

**Cuándo tiene sentido un VPS:**

- Quieres el coste más bajo y tienes quien opere el servidor (Hetzner o DigitalOcean).
- Necesitas control total del proxy y de `X-Forwarded-For`, sin las dudas del balanceador de un PaaS.
- Ya hay varios servicios que compartir en la misma máquina.
- La factura del PaaS supera claramente la de una VM más una copia externa.

Si pasas a VPS, usa exactamente la sección 1, automatiza las copias fuera del servidor y prueba la restauración con calendario. Cuando necesites más de un worker o réplica, mueve antes el limitador de intentos a PostgreSQL o Redis (L-10).

---

## 3. Cómo hacer CI

### 3.1 Qué es y qué protege aquí

La **integración continua** (CI) ejecuta automáticamente las comprobaciones del proyecto en un servidor limpio cada vez que alguien sube un cambio o abre un pull request. Si algo falla, el cambio no entra a `main`. En Horbit protege:

- **El dinero:** los 184 tests de backend (cálculo de importes, redondeo, aislamiento entre usuarios, CSRF, límites de intentos y H-01) corren contra PostgreSQL real.
- **El tipado y el estilo:** `ruff` y `mypy --strict` en el backend; `astro check` y Prettier en el frontend.
- **Que compila:** `npm run build` ejecuta `astro check && astro build`, la misma orden que usará la imagen de producción.
- **Los flujos completos:** Playwright con axe (accesibilidad WCAG 2.2 AA) contra la aplicación real.
- **"Funciona en mi máquina":** el servidor de CI parte de cero, sin `.env` ni base de datos preexistente.

### 3.2 Workflow de ejemplo

> **Implementado:** el workflow real está en [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) y prevalece sobre este ejemplo. Diferencias: Python sale de `backend/.python-version` (3.14) y Node de `frontend/.nvmrc` (24); el backend añade `alembic check`; Prettier está declarado en `frontend/package.json`; y las acciones usan sus versiones vigentes (checkout v7, setup-node v7, setup-uv v10, upload-artifact v7).

`.github/workflows/ci.yml`. Cada comando coincide con `backend/pyproject.toml`, `frontend/package.json`, `frontend/playwright.config.ts` y `backend/tests/conftest.py`.

Puntos que conviene saber:

- La suite de backend usa `TEST_DATABASE_URL`; por defecto apunta a `localhost:5433/horbit_test`. El ejemplo publica el contenedor en el puerto 5433 y fija la variable de forma explícita. La suite **borra y recrea el esquema `public`** de esa base: no apuntes nunca a una base real.
- El E2E arranca por sí mismo uvicorn (:8001) y `astro preview` (:4322) desde `playwright.config.ts`. Solo necesita PostgreSQL con las migraciones aplicadas y `uv` y Node instalados. Como el E2E usa `http://127.0.0.1`, se fija `COOKIE_SECURE=false` y `ENVIRONMENT=development`, igual que en local.
- `frontend/package.json` **no declara `prettier`** (solo llega de forma indirecta con `@astrojs/check`). Con `npx prettier` funciona, pero la versión depende de esa dependencia transitiva. Recomendado: `npm i -D prettier` para fijarla. Tampoco hay scripts `lint` ni `format`: el workflow llama a las herramientas directamente.
- Antes de activar `prettier --check`, ejecútalo en local: si hay archivos sin formatear, el job fallará desde el primer día.

```yaml
# EJEMPLO. .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:

# Un push nuevo a la misma rama cancela la ejecución anterior.
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read          # mínimo necesario

jobs:
  # ---------------------------------------------------------------- Backend
  backend:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    defaults:
      run:
        working-directory: backend
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: horbit
          POSTGRES_PASSWORD: horbit_dev_password
          POSTGRES_DB: horbit_test
        ports:
          - 5433:5432                     # mismo puerto que usa conftest.py por defecto
        options: >-
          --health-cmd "pg_isready -U horbit -d horbit_test"
          --health-interval 5s --health-timeout 3s --health-retries 10
    env:
      # La suite recrea el esquema de esta base con Alembic. Es solo para CI.
      TEST_DATABASE_URL: postgresql+psycopg://horbit:horbit_dev_password@localhost:5433/horbit_test
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v5
        with:
          python-version: "3.12"
          enable-cache: true
          cache-dependency-glob: backend/uv.lock
      - run: uv sync --frozen                         # instala dependencias + grupo dev
      - run: uv run ruff check app tests
      - run: uv run ruff format --check app tests
      - run: uv run mypy app
      - run: uv run pytest -q

  # --------------------------------------------------------------- Frontend
  frontend:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci
      - run: npm run build                            # astro check && astro build
        env:
          SITE_URL: https://horbit.example.com        # solo para comprobar que compila
      - run: npx vitest run                           # pruebas unitarias (jsdom)
      - run: npx prettier --check src e2e

  # -------------------------------------------------------------------- E2E
  e2e:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    needs: [backend, frontend]                        # no gastar minutos si lo básico ya falla
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_USER: horbit
          POSTGRES_PASSWORD: horbit_dev_password
          POSTGRES_DB: horbit
        ports:
          - 5433:5432
        options: >-
          --health-cmd "pg_isready -U horbit -d horbit"
          --health-interval 5s --health-timeout 3s --health-retries 10
    env:
      # Playwright arranca uvicorn con este entorno (ver playwright.config.ts).
      ENVIRONMENT: development
      COOKIE_SECURE: "false"                          # el E2E va por http://127.0.0.1
      DATABASE_URL: postgresql+psycopg://horbit:horbit_dev_password@localhost:5433/horbit
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v5
        with:
          python-version: "3.12"
          enable-cache: true
          cache-dependency-glob: backend/uv.lock
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - name: Backend (dependencias y esquema)
        working-directory: backend
        run: |
          uv sync --frozen
          uv run alembic upgrade head
      - name: Frontend (dependencias y navegador)
        working-directory: frontend
        run: |
          npm ci
          npx playwright install --with-deps chromium
      - name: E2E
        working-directory: frontend
        run: npx playwright test                      # levanta uvicorn :8001 y astro preview :4322
        env:
          SITE_URL: http://127.0.0.1:4322
      - name: Subir informe si falla
        if: failure()
        uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: |
            frontend/test-results/
            frontend/playwright-report/
          if-no-files-found: ignore
          retention-days: 7
```

Notas de ajuste:

- Con `CI` definido (GitHub Actions lo hace), `playwright.config.ts` pasa a `forbidOnly`, sin `reuseExistingServer` y con el reporter `github`.
- `frontend/test-results/` guarda trazas de los tests fallidos (`trace: 'retain-on-failure'`). Si más tarde añades el reporter HTML, aparecerá `playwright-report/`.
- Si el E2E falla por `403 forbidden_origin`, revisa que `ALLOWED_ORIGINS` no esté definido en el entorno del job: el `playwright.config.ts` ya fija el suyo para el proceso de uvicorn.
- Los E2E crean usuarios `e2e-…@example.com` en la base `horbit`; en CI es una base desechable.
- Cuando el CI sea estable, `needs` en el job E2E ahorra minutos; si prefieres feedback rápido en paralelo, quítalo.

### 3.3 Proteger `main`

En GitHub: **Settings → Branches → Add branch ruleset** (o *branch protection rule*) para `main`:

1. **Require a pull request before merging** (al menos una aprobación si hay más personas).
2. **Require status checks to pass** y marca `backend`, `frontend` y `e2e` (aparecen tras la primera ejecución). Activa **Require branches to be up to date**.
3. **Block force pushes** y **Restrict deletions**.
4. Opcional: **Require linear history** y **Require conversation resolution**.

Así, nadie (tú incluido) sube a `main` un cambio con tests rotos.

### 3.4 Secretos

- Los secretos reales (`POSTGRES_PASSWORD`, `SMTP_PASSWORD`, claves de despliegue) van en **Settings → Secrets and variables → Actions**, y se leen con `${{ secrets.NOMBRE }}`. Nunca en el YAML.
- **No subas `.env` ni `backend/.env`** al repositorio. Comprueba que `.gitignore` los cubre y usa solo `backend/.env.example` (sin valores reales).
- El CI de este ejemplo **no necesita secretos**: las claves de PostgreSQL son de una base efímera que muere con el job.
- Usa **Environments** (p. ej. `production`) para los secretos de despliegue, con revisores obligatorios.
- Los pull requests desde forks no reciben secretos: es lo deseado.
- Si un secreto se filtra en un commit, rótalo; borrarlo del historial no basta.

### 3.5 Siguiente paso: despliegue continuo (CD)

Cuando el CI sea fiable, despliega automáticamente tras pasar los tres jobs en `main`. Dos esbozos, **de ejemplo**:

**A. PaaS con imagen propia (recomendado en la beta).** La mayoría de plataformas puede reconstruir al detectar un push a `main`; la forma más segura es que la plataforma solo despliegue si CI pasó. En Render, por ejemplo, el servicio puede configurarse con *Auto-Deploy: After CI checks pass* (verificar en su documentación vigente), o desplegar por *deploy hook*:

```yaml
# EJEMPLO. .github/workflows/deploy.yml (Render con deploy hook; adaptar a tu plataforma)
name: Deploy
on:
  workflow_run:
    workflows: [CI]
    types: [completed]
    branches: [main]

jobs:
  deploy:
    if: ${{ github.event.workflow_run.conclusion == 'success' }}
    runs-on: ubuntu-latest
    environment: production            # con revisores si quieres aprobación manual
    steps:
      - name: Disparar el despliegue
        run: curl -fsS -X POST "${{ secrets.RENDER_DEPLOY_HOOK_URL }}"
      - name: Esperar y verificar
        run: |
          for i in $(seq 1 30); do
            if curl -fsS https://horbit.example.com/api/health | grep -q '"status":"ok"'; then exit 0; fi
            sleep 10
          done
          echo "El despliegue no respondió a tiempo" && exit 1
```

**B. VPS por SSH.**

```yaml
# EJEMPLO. paso final de deploy.yml para un VPS
      - name: Desplegar por SSH
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.VPS_HOST }}
          username: deploy
          key: ${{ secrets.VPS_SSH_KEY }}
          script: |
            cd /opt/horbit && git pull --ff-only
            export HORBIT_TAG=$(git rev-parse --short HEAD)
            docker compose -f docker-compose.prod.yml --env-file .env build
            docker compose -f docker-compose.prod.yml --env-file .env up -d
            curl -fsS https://horbit.example.com/api/health
```

Antes de automatizarlo: haz copia antes de cada despliegue con migraciones, deja una forma clara de volver atrás (sección 1.8) y añade la monitorización de `/api/health` y de errores del bloque 0 (L-06).

---

## Fuentes

Documentación del repositorio y archivos revisados: `README.md`, `docs/PROJECT_STATUS.md`, `docs/product/roadmap.md`, `docs/architecture/system-architecture.md`, `docs/architecture/security-architecture.md`, `docs/decisions/architecture-decisions.md` (ADR-004 y ADR-005), `backend/pyproject.toml`, `backend/app/core/config.py`, `backend/app/main.py`, `backend/app/core/middleware.py`, `backend/app/core/rate_limit.py`, `backend/app/core/mailer.py`, `backend/alembic.ini`, `backend/alembic/env.py`, `backend/tests/conftest.py`, `backend/tests/integration/test_auth.py`, `frontend/package.json`, `frontend/astro.config.mjs`, `frontend/playwright.config.ts`, `docker-compose.yml`.

Despliegue gratuito (sección 0), consultadas en diciembre de 2026 vía Context7:

- Render, Blueprint (`autoDeployTrigger`, `region`, `dockerfilePath`, `dockerContext`, `sync: false`): <https://render.com/docs/blueprint-spec>
- Render, `PORT` y servicios web: <https://render.com/docs/web-services>; plan gratuito: <https://render.com/docs/free>; health checks: <https://render.com/docs/health-checks>
- Cloudflare Pages, Functions (rutas, `_routes.json`, TypeScript, secretos, precios): <https://developers.cloudflare.com/pages/functions/> (subpáginas `routing`, `typescript`, `bindings`, `pricing`)
- Cloudflare Pages, imagen de compilación (`.nvmrc`, `NODE_VERSION`): <https://developers.cloudflare.com/pages/configuration/build-image/>
- Neon, conexión directa vs agrupada: <https://neon.com/docs/connect/connection-pooling>; copias y restauración: <https://neon.com/docs/guides/backup-restore>
- Brevo, relé SMTP: <https://developers.brevo.com/docs/smtp-integration>
- GitHub Actions, `schedule` y desactivación a los 60 días: <https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule>
- `actions/upload-artifact`: <https://github.com/actions/upload-artifact>
- age: <https://github.com/FiloSottile/age>

Proveedores de la comparativa (sección 2; consultadas en diciembre de 2026; precios orientativos, verificar precio vigente):

- Render, precios: <https://render.com/pricing.md> y <https://render.com/pricing>
- Render, regiones: <https://render.com/docs/regions>
- Render, planes de PostgreSQL: <https://render.com/docs/postgresql-refresh>
- Railway, planes: <https://docs.railway.com/pricing/plans>
- Railway, regiones: <https://docs.railway.com/reference/regions>
- Fly.io, Managed Postgres: <https://docs.fly.io/mpg/overview> y <https://fly.io/docs/mpg>
- Fly.io, precios: <https://fly.io/pricing>
- Hetzner Cloud, Regular Performance: <https://www.hetzner.com/cloud/regular-performance> (precios de terceros contradictorios; verificar en el configurador de Hetzner)
- DigitalOcean, Droplets: <https://www.digitalocean.com/pricing/droplets>
- AWS Lightsail: <https://aws.amazon.com/lightsail/pricing>
