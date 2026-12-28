# Horbit

Registro de horas, actividades e ingresos por hora para trabajadores independientes en Colombia.
Cronometras o anotas el tiempo de cada actividad, por empresa, ves cuánto vale tu semana o tu mes y
descargas el **reporte de horas en PDF**, con cada registro, para que la empresa las apruebe, y la
**cuenta de cobro en PDF**, con el resumen por actividad. Los dos pueden llevar espacio para firmas.

- Moneda por defecto COP (también USD y EUR por empresa, sin mezclar monedas en los totales).
- Formato es-CO (`$ 1.250.000`, `dd/mm/aaaa`) y zona horaria `America/Bogota` por defecto, configurable.
- La cuenta de cobro es un **soporte de actividades**: no es una factura electrónica ni un documento
  tributario oficial, y el PDF lo dice.

## Funcionalidades

| Módulo | Qué hace |
|---|---|
| Cuenta | Registro, inicio y cierre de sesión, recuperación de contraseña por correo, cambio de contraseña (cierra las demás sesiones). |
| Empresas | Alta, edición, archivo y eliminación; tarifa por hora, moneda y color por empresa. |
| Actividades | CRUD con cinco estados (pendiente, en curso, en aprobación, entregada, cancelada), prioridad con orden manual, tarifa propia opcional, filtros y búsqueda. |
| Tiempo | Registros manuales y cronómetro (uno activo por usuario, persiste al recargar o cambiar de dispositivo). Registros que cruzan la medianoche cuentan para el día en que empezaron. |
| Calendario | Vistas de mes, semana y día; bloques planificados (discontinuos) frente a trabajados (sólidos); un bloque planificado se convierte en registro o arranca el cronómetro. |
| Dashboard | Horas e ingresos de hoy, la semana y el mes; horas por día, por empresa, próximos bloques y actividades por estado, con selector de período. |
| Reportes | Totales por empresa y período, resumen por actividad, detalle de registros, **Enviar a aprobación** (reporte de horas en PDF o enlace temporal de solo lectura, de 30 minutos a 24 horas) y **Exportar cuenta de cobro PDF**. |
| Configuración | Perfil, tarifa y moneda por defecto, zona horaria, formato de hora, inicio de semana y vista inicial del calendario. |

Toda la lógica de negocio (duraciones, importes, redondeo, atribución de días, validaciones) vive en el
backend. El frontend no calcula dinero: incluso la vista previa del importe al registrar horas la
calcula la API (`POST /api/v1/time-entries/quote`).

## Tecnologías

- **Backend:** Python 3.12+ (probado con 3.14), FastAPI, SQLAlchemy 2 + psycopg 3, Alembic, Pydantic 2,
  argon2id para contraseñas, ReportLab para el PDF. Gestión con [uv](https://docs.astral.sh/uv/).
- **Base de datos:** PostgreSQL 16 (restricciones de exclusión con `tstzrange` contra solapes y un único
  cronómetro por usuario).
- **Frontend:** Astro 7 (salida estática) + React 19 + TypeScript estricto, Tailwind CSS 4, TanStack
  Query 5, React Router 8, React Hook Form + Zod 4, GSAP 3 (solo en la landing).
- **Pruebas:** pytest (unitarias e integración contra PostgreSQL), Vitest + Testing Library, Playwright
  (E2E contra la app real) con axe-core (WCAG 2.2 AA).
- **Servicios locales:** Docker Compose con PostgreSQL y Mailpit (correo de desarrollo). Ningún servicio de pago.

## Arquitectura

Monolito modular: un backend que es la única fuente de verdad y un frontend estático que lo consume
por la misma origen (`/api` detrás de un proxy).

```
Navegador ──► frontend estático (Astro: landing, acceso y app React en /app/*)
     │
     └── /api/v1 ──► FastAPI ──► PostgreSQL
                       │
                       └── SMTP (Mailpit en local) para recuperar la contraseña
```

- Sesión por cookie `HttpOnly` (`SameSite=Lax`, `Secure` en producción) con el token guardado como hash
  SHA-256; protección CSRF por verificación del encabezado `Origin` en las peticiones que modifican datos.
- Cada consulta se filtra por el usuario de la sesión (aislamiento entre cuentas).
- Importes: duración × tarifa, redondeado una sola vez por registro (ROUND_HALF_UP); los totales son la
  suma de importes ya redondeados.
- Instantes en UTC; los días y períodos se calculan desde la medianoche local del usuario.

Detalle en [`docs/architecture/`](docs/architecture/) y decisiones en
[`docs/decisions/architecture-decisions.md`](docs/decisions/architecture-decisions.md).

## Requisitos

- Docker con Docker Compose
- Python 3.12 o superior y `uv` 0.5 o superior
- Node.js 22 o superior (probado con 24) y npm

## Instalación

```bash
git clone <url-del-repositorio> horbit && cd horbit

# 1. Servicios locales: PostgreSQL (puerto 5433) y Mailpit (SMTP 1025, web 8025)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env          # ajusta los valores si hace falta
uv sync                       # crea el entorno e instala dependencias (incluye las de desarrollo)
uv run alembic upgrade head   # crea el esquema
cd ..

# 3. Frontend
cd frontend
npm install
npx playwright install chromium firefox webkit   # solo para las pruebas E2E
cd ..
```

## Variables de entorno

### Backend (`backend/.env`, plantilla en `backend/.env.example`)

| Variable | Para qué | Valor local |
|---|---|---|
| `ENVIRONMENT` | `development` o `production` | `development` |
| `DATABASE_URL` | Conexión a PostgreSQL | `postgresql+psycopg://horbit:horbit_dev_password@localhost:5433/horbit` |
| `TEST_DATABASE_URL` | Base de datos que la suite de pruebas recrea | `…/horbit_test` |
| `ALLOWED_ORIGINS` | Orígenes del navegador que pueden modificar datos (coma) | `http://localhost:4321,http://127.0.0.1:4321` |
| `FRONTEND_URL` | URL pública del frontend (enlaces de los correos) | `http://localhost:4321` |
| `COOKIE_SECURE` | `true` en producción (HTTPS) | `false` |
| `SESSION_TTL_DAYS` | Duración de la sesión | `30` |
| `PASSWORD_RESET_TTL_MINUTES` | Validez del enlace de recuperación | `60` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS`, `MAIL_FROM` | Envío de correo | Mailpit: `localhost`, `1025`, vacío, vacío, `false` |

Los secretos van solo en `.env` (ignorado por git) o en las variables del entorno de despliegue; nunca
en el repositorio.

### Frontend (variables de proceso al compilar o servir)

| Variable | Para qué | Por defecto |
|---|---|---|
| `SITE_URL` | URL pública del sitio: URL canónica, Open Graph y `sitemap.xml` | `http://localhost:4321` |
| `API_PROXY_TARGET` | Backend al que el servidor de desarrollo o `astro preview` reenvía `/api` | `http://127.0.0.1:8000` |

En producción compila con `SITE_URL=https://tu-dominio npm run build`.

## Base de datos y migraciones

`docker compose up -d db` levanta PostgreSQL 16 en `127.0.0.1:5433`. El script
`docker/postgres-init/01-test-db.sql` crea también la base `horbit_test` la primera vez que arranca el
volumen.

```bash
cd backend
uv run alembic upgrade head                                 # aplicar migraciones
uv run alembic revision --autogenerate -m "descripción"     # crear una migración nueva
uv run alembic downgrade -1                                 # revertir la última
```

## Ejecutar

```bash
# Backend (http://127.0.0.1:8000; documentación OpenAPI en /api/docs fuera de producción)
cd backend && uv run uvicorn app.main:app --reload --port 8000

# Frontend (http://localhost:4321; reenvía /api al backend)
cd frontend && npm run dev
```

Abre `http://localhost:4321`, crea una cuenta y agrega tu primera empresa. Los correos de recuperación
de contraseña llegan a Mailpit: `http://localhost:8025`.

### Despliegue

`npm run build` genera `frontend/dist/`, un sitio estático. Sírvelo con cualquier servidor web y reenvía
`/api/` al backend en **el mismo origen** (la cookie de sesión y la verificación de `Origin` lo
requieren). Para rutas inexistentes, sirve `404.html` con estado 404 (nginx: `error_page 404 /404.html;`).

Despliegue beta actual (presupuesto 0): Cloudflare Pages sirve el frontend y una Pages Function
(`frontend/functions/api/[[path]].ts`) reenvía `/api/*` al backend en Render. La función añade las cabeceras
`X-Horbit-Proxy-Secret` y `X-Horbit-Client-IP` (copiada de `CF-Connecting-IP`). Uvicorn corre con un solo
worker y `--no-proxy-headers`: no confía en `X-Forwarded-For`, solo en esas cabeceras, y solo si el secreto
coincide. En producción `PROXY_SECRET` es obligatorio (mínimo 32 caracteres), igual que `COOKIE_SECURE=true`,
`ALLOWED_ORIGINS` con el dominio público, `FRONTEND_URL` y SMTP reales. La guía completa (sección 0 y Docker)
está en [`docs/deployment.md`](docs/deployment.md).

Los límites de intentos cuentan por la IP del cliente, guardados en PostgreSQL (tabla `rate_limit_hits`).

## Pruebas

```bash
# Backend: unitarias + integración contra PostgreSQL (recrea horbit_test con Alembic)
cd backend
uv run pytest -q
uv run ruff check app tests
uv run mypy app

# Frontend: tipos, compilación y pruebas unitarias
cd frontend
npx astro check
npm run build
npx vitest run

# E2E con Playwright contra la app real (necesita PostgreSQL en marcha).
# Compila el frontend, lo sirve en :4322 y levanta un backend propio en :8001.
npm run e2e
```

La suite E2E cubre los criterios de aceptación de extremo a extremo (acceso con redirección, empresas,
actividad con horas, cronómetro que sobrevive a recargar, navegación del calendario, totales del
reporte, descarga del PDF, cambio de nombre) y una revisión de accesibilidad con axe en todas las
pantallas. Cada prueba crea su propio usuario (`e2e-…@example.com`) en la base de datos de desarrollo.

## Estructura del proyecto

```
horbit/
├── backend/
│   ├── app/
│   │   ├── core/          configuración, base de datos, errores, seguridad, límites de intentos
│   │   ├── domain/        reglas puras de tiempo y dinero (sin base de datos)
│   │   ├── modules/       auth, users, companies, tasks, time_entries, planning, dashboard, reports
│   │   └── main.py        aplicación FastAPI
│   ├── alembic/           migraciones
│   └── tests/             unit/ e integration/
├── frontend/
│   ├── src/
│   │   ├── pages/         landing (index.astro), acceso y /app/[...section]
│   │   ├── layouts/       Base y AuthLayout
│   │   ├── components/    formularios de acceso y piezas de la landing
│   │   ├── app/           aplicación React: api/, features/, lib/, ui/
│   │   ├── scripts/       animación de la landing (GSAP)
│   │   └── styles/        tokens y estilos globales (Tailwind 4)
│   ├── e2e/               pruebas Playwright
│   └── public/            favicon e imagen para compartir
├── docs/
│   ├── product/           visión, requisitos, historias y criterios de aceptación
│   ├── specifications/    especificación por módulo con sus criterios AC-…
│   ├── architecture/      sistema, base de datos, contratos de API y seguridad
│   ├── decisions/         decisiones de arquitectura (ADR)
│   ├── design/            sistema de diseño y flujos UX
│   ├── quality/           estrategia de pruebas, revisiones, auditoría y validación
│   ├── team/              organización del equipo multiagente
│   └── PROJECT_STATUS.md  estado del proyecto
├── docker/                inicialización de PostgreSQL
└── docker-compose.yml     PostgreSQL y Mailpit
```

El estado detallado (qué está hecho, qué falta, pruebas y limitaciones) está en
[`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md). La hoja de ruta de lanzamiento y de las fases
siguientes está en [`docs/product/roadmap.md`](docs/product/roadmap.md).
