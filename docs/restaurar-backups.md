# Cómo restaurar las copias de seguridad de Horbit

Guía práctica para recuperar la base de datos a partir de las copias diarias. La explicación de cómo se configuran está en [`deployment.md`](deployment.md), secciones (f) y (g). Este documento es el procedimiento a seguir **el día que haga falta**.

## 1. Qué hay y dónde está

| Pieza | Detalle |
|---|---|
| Qué se copia | La base de datos PostgreSQL de Neon (usuarios, actividades, registros de tiempo, planificación, etc.). No se copian el código ni los secretos. |
| Cuándo | Todos los días a las 08:15 UTC (03:15 en Bogotá), por el workflow `backup` de GitHub Actions. También se puede lanzar a mano. |
| Dónde | Artefacto de la ejecución en `DilnLemos/Horbit` → Actions → backup. Nombre `horbit-AAAAMMDD-HHMM.dump.age`. |
| Cuánto se conserva | 30 días. Pasado ese plazo GitHub lo borra. |
| Cifrado | Con `age`, para la clave pública guardada en la variable `BACKUP_AGE_RECIPIENT`. El repositorio es público, así que **sin la clave privada nadie puede abrir una copia, tampoco tú**. |
| Clave privada | `~/horbit-backup-key.txt` en tu equipo. Debe tener una segunda copia fuera de línea (gestor de contraseñas y/o USB cifrado). |
| Pérdida máxima | Hasta 24 h de datos (los creados desde la última copia). |

Neon free también permite restaurar a un punto en el tiempo, pero solo de las **últimas 6 horas**. Para un error reciente (por ejemplo, borraste datos hace una hora) empieza por ahí: es más rápido y pierde menos datos. Para todo lo demás, usa las copias de este documento.

## 2. Antes de empezar

Necesitas:

- La clave privada `horbit-backup-key.txt`.
- El binario `age` (<https://github.com/FiloSottile/age/releases>). No hace falta instalarlo: sirve el binario suelto.
- `gh` con sesión iniciada (`gh auth status`) o acceso a la web de GitHub.
- Docker, para usar `pg_restore` 16 sin instalar PostgreSQL (la versión debe ser 16 o superior).
- Acceso a la consola de Neon y a Render.

## 3. Obtener y abrir la copia

### 3.1 Descargar el artefacto

El workflow sube el archivo **sin comprimir**, por lo que `gh run download` falla con `zip: not a valid zip file`. Usa una de estas dos vías.

**Web:** GitHub → Actions → `backup` → elige la ejecución → sección **Artifacts** → pulsa el nombre del artefacto.

**Terminal:**

```bash
# Ejecución más reciente (o sustituye $RUN por el id de la que quieras)
RUN=$(gh run list -R DilnLemos/Horbit --workflow backup.yml -L 1 --json databaseId -q '.[0].databaseId')
AID=$(gh api repos/DilnLemos/Horbit/actions/runs/$RUN/artifacts -q '.artifacts[0].id')
gh api repos/DilnLemos/Horbit/actions/artifacts/$AID/zip > horbit.dump.age
```

Para ver todas las copias disponibles y elegir una fecha concreta:

```bash
gh run list -R DilnLemos/Horbit --workflow backup.yml -L 30
```

### 3.2 Descifrar

```bash
age -d -i ~/horbit-backup-key.txt -o horbit.dump horbit.dump.age
```

El aviso `the encrypted file could be decrypted by a future quantum computer` es genérico para claves clásicas y se puede ignorar.

### 3.3 Comprobar que el volcado es legible

```bash
docker run --rm -v "$PWD:/w" postgres:16 pg_restore --list /w/horbit.dump | grep -E 'TABLE DATA|alembic'
```

Deben aparecer `users`, `time_entries`, `tasks`, `companies`, `planned_events`, `sessions`, `password_reset_tokens`, `rate_limit_hits` y `alembic_version`. Si el comando falla, esa copia está dañada: prueba con la del día anterior.

> `horbit.dump` contiene datos personales **en claro**. Bórralo en cuanto termines (paso 7) y no lo subas a ningún sitio.

## 4. Elegir cómo restaurar

| Situación | Opción |
|---|---|
| Quieres comprobar que las copias funcionan (hazlo cada trimestre) | **A. Simulacro** en una rama de prueba. No toca producción. |
| La base de producción está perdida, corrupta o con datos borrados | **B. Restauración real** sobre una rama nueva de Neon y cambio de `DATABASE_URL`. Es la ruta segura: la base dañada queda intacta por si hay que investigarla. |

**No restaures nunca directamente sobre la rama `main` de Neon** salvo que no te quede otra opción: `--clean` borra lo que haya y no hay vuelta atrás.

## 5. Opción A: simulacro (sin riesgo)

1. En Neon: **Branches → Create branch**, nombre `restore-test`. Copia su cadena **directa** (sin `-pooler`).
2. Restaura:

   ```bash
   docker run --rm -v "$PWD:/w" postgres:16 pg_restore --no-owner --no-acl --clean --if-exists \
     --dbname "postgresql://USUARIO:CLAVE@ep-RAMA.us-east-1.aws.neon.tech/neondb?sslmode=require" /w/horbit.dump
   ```

3. Comprueba (ver paso 6.2 de esta guía) que la versión de Alembic y los recuentos son los esperados.
4. Borra la rama `restore-test` y `horbit.dump`.

Alternativa sin Neon, 100 % local: levanta un PostgreSQL desechable.

```bash
docker run -d --name pgdrill -e POSTGRES_PASSWORD=drill -e POSTGRES_DB=drill postgres:16
docker cp horbit.dump pgdrill:/tmp/horbit.dump
docker exec pgdrill pg_restore -U postgres -d drill --no-owner /tmp/horbit.dump
docker exec pgdrill psql -U postgres -d drill -Atc "select count(*) from users"
docker rm -f pgdrill
```

## 6. Opción B: restauración real

### 6.1 Restaurar en una rama nueva de Neon

1. En Neon: **Branches → Create branch**, nombre `restore-AAAAMMDD`. Cuando pregunte por el origen, da igual: se vaciará.
2. Copia su cadena **directa** y restaura con el mismo comando del paso 5.2.
3. Si `pg_restore` termina con código 0, la rama contiene los datos de la copia.

### 6.2 Comprobar antes de usarla

Con `psql` o la pestaña SQL de Neon sobre la rama nueva:

```sql
SELECT version_num FROM alembic_version;   -- debe existir una fila (en el simulacro del 2026-12-07 fue 0003)
SELECT count(*) FROM users;                -- cifra razonable
SELECT count(*) FROM time_entries;
SELECT max(created_at) FROM users;         -- fecha cercana a la de la copia
```

### 6.3 Apuntar el backend a la rama restaurada

1. Convierte la cadena para el backend cambiando **solo el esquema**: `postgresql://...` pasa a `postgresql+psycopg://...` (el resto igual, con `sslmode=require`).
2. En Render → `horbit-api` → **Environment**, cambia `DATABASE_URL` por esa cadena y guarda (**Save, rebuild, and deploy**). El servicio se redespliega y aplica las migraciones al arrancar.
3. Espera a que el despliegue termine (primer arranque: hasta 1 minuto).

> Si la copia es anterior a una migración reciente del esquema, el backend la aplica al arrancar. Si la copia es **posterior** al código desplegado (poco probable), despliega primero el código correspondiente.

### 6.4 Verificar la aplicación

```bash
curl -s https://horbit.digital/api/live            # {"status":"ok"}
```

Después, entra en <https://horbit.digital> con una cuenta real, comprueba que ves tus actividades y registros, y crea uno nuevo para confirmar que se puede escribir.

Efectos a tener en cuenta:

- Los datos creados entre la copia y el fallo **se pierden** (máximo 24 h).
- Las **sesiones** son las de la fecha de la copia: algunos usuarios tendrán que volver a iniciar sesión.
- Los contadores del limitador de peticiones también vuelven al estado de la copia (es inofensivo).

### 6.5 Dejar todo en orden

1. Pon `DATABASE_URL` también en tus notas (sin pegarla en el repositorio ni en el chat): ahora es la rama restaurada.
2. Cambia `NEON_BACKUP_URL` (secreto de GitHub, desde la **web**, no con `gh` en una terminal no interactiva) para que las copias diarias apunten a la rama nueva. Si no lo haces, el workflow seguirá copiando la base antigua.
3. Lanza el workflow `backup` a mano y comprueba que termina en verde.
4. Cuando estés seguro de que no hace falta investigar nada, borra la rama dañada de Neon.

## 7. Limpieza

```bash
shred -u horbit.dump 2>/dev/null || rm -f horbit.dump
rm -f horbit.dump.age
```

La clave privada **no se borra**.

## 8. Si la copia no se puede abrir

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| `age: error: no identity matched any of the file's recipients` | Estás usando otra clave privada | Usa la que generó la clave pública guardada en `BACKUP_AGE_RECIPIENT`. |
| `failed to read header ... file is empty` | La descarga no completó o usaste `gh run download` | Repite el paso 3.1 con `gh api` o desde la web. |
| `pg_restore: error: unsupported version` | `pg_restore` más antiguo que 16 | Usa `postgres:16` por Docker. |
| La ejecución del día no existe | El workflow se desactivó por inactividad (60 días sin actividad en el repositorio) | Actions → backup → **Enable workflow**, y usa la última copia disponible. |
| Perdiste la clave privada | — | Las copias ya hechas **no son recuperables**. Genera una nueva (`age-keygen -pq=false`), actualiza `BACKUP_AGE_RECIPIENT` y vuelve a hacer copias. |

## 9. Estado verificado

El **2026-12-07** se hizo un simulacro completo: se lanzó el workflow, se descargó el artefacto, se descifró con la clave privada y se restauró en un PostgreSQL 16 temporal. `pg_restore` terminó sin errores y la base resultante tenía 2 usuarios, 1 entrada de tiempo, 1 tarea y la migración `0003`. Repite el simulacro cada trimestre y tras cualquier cambio de esquema importante.

## 10. Qué podemos continuar

Estado del despliegue de la beta (dominio `horbit.digital`, correo, copias y monitor ya funcionan):

**Por hacer, en orden de prioridad**

1. **Guardar la clave privada en un segundo sitio** (gestor de contraseñas o USB cifrado). Es lo único que no se puede reconstruir.
2. **Recordatorio mensual** para comprobar en Actions → backup que existe una copia de menos de 48 h. El monitor de UptimeRobot vigila la web, no las copias.
3. **Subir DMARC de `p=none` a `p=quarantine`** en unas semanas, cuando los informes en `rua@dmarc.brevo.com` confirmen que todo el correo legítimo pasa SPF y DKIM.
4. **Rol de solo lectura en Neon** para las copias, en lugar de usar el rol propietario en `NEON_BACKUP_URL`.
5. **Aviso al arrancar el backend** si falta `SMTP_PASSWORD` en producción: hoy el fallo de envío solo aparece en el log y el usuario ve éxito.
6. **Texto legal**: revisión por un abogado, y teléfono y dirección completos en la política de privacidad. La sección 1 de privacidad todavía muestra el correo personal; se dejó como está a propósito y puede cambiarse cuando decidas.
7. ~~**Sentry**~~ Hecho (2026-12-07): proyecto `horbit-api` en Sentry y `SENTRY_DSN` en Render. Pendiente solo mencionar a Sentry como encargado del tratamiento en la política de privacidad (consultarlo con el abogado).
8. **Borrar en Brevo** la clave SMTP antigua, si generaste una nueva.

**Cuando haya presupuesto**

- Un plan de pago de Render evita los arranques en frío (~20–50 s tras 15 minutos sin tráfico) y la limitación de SMTP.
- Neon de pago amplía la ventana de restauración de 6 h y elimina el límite de horas de cómputo.
- Un VPS con Caddy (alternativa descrita en `deployment.md`, secciones 1 y 2) concentra todo en un solo servidor.
