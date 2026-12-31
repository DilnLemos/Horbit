# Arquitectura del sistema

## Vista general

```
┌────────────────────────── Navegador ──────────────────────────┐
│  Astro (HTML estático)                                         │
│   ├─ /                 Landing (SEO, GSAP)                     │
│   ├─ /login /register /forgot-password /reset-password         │
│   └─ /app/*            Isla React SPA (react-router + Query)   │
└───────────────┬────────────────────────────────────────────────┘
                │ fetch('/api/v1/…', credentials: 'include')  JSON
                ▼  (mismo origen: proxy de Astro en dev / proxy inverso en prod)
┌──────────────────────── Backend FastAPI ───────────────────────┐
│ core/      config · db · seguridad · errores · middleware       │
│ domain/    timecalc · billing · periods   (funciones puras)     │
│ modules/   auth · users · companies · tasks · time_entries ·    │
│            planning · dashboard · reports(+pdf) · feedback      │
│            cada módulo: router → service → models               │
└───────────────┬────────────────────────────────────────────────┘
                ▼ SQLAlchemy 2 (psycopg 3)          SMTP (Mailpit en local)
          PostgreSQL 16  ← migraciones Alembic
```

## Responsabilidades

| Capa | Hace | No hace |
|---|---|---|
| Frontend | Presentación, navegación, formularios, validación de UX, formato `es-CO`, conversión de fecha/hora "de pared" a instante con la zona del usuario | Calcular importes, decidir qué es facturable, agregar totales |
| Router (backend) | HTTP: parseo/validación Pydantic, códigos de estado, cookies | Reglas de negocio |
| Service | Reglas de negocio, autorización (todo se filtra por `user_id`), transacciones | Formato de presentación |
| Domain | Cálculo puro de duraciones, importes, redondeo, límites de período | I/O |
| Models | Esquema y restricciones de integridad | Lógica |

## Módulos del backend

| Módulo | Dueño de | Depende de |
|---|---|---|
| `auth` | Registro, login, sesiones, recuperación y cambio de contraseña | `users` |
| `users` | Perfil y preferencias (`/me`) | — |
| `companies` | CRUD, archivado, color | `users` (valores por defecto) |
| `tasks` | CRUD, estados, tarifa efectiva, agregados por tarea | `companies`, `time_entries` |
| `time_entries` | Registros manuales, cronómetro, cotización, validaciones de tiempo | `tasks`, `domain` |
| `planning` | Eventos planificados, conversión a registro, vista de calendario | `tasks`, `time_entries` |
| `dashboard` | KPIs y series | `time_entries`, `tasks`, `planning` |
| `reports` | Reporte de cuenta de cobro (JSON y PDF) | `time_entries`, `companies` |
| `feedback` | Reportes de errores y sugerencias, solo por correo (sin tabla, ADR-021) | `core/mailer`, `users` |

Regla: un router solo llama a su propio servicio; los servicios pueden llamar a servicios de otros módulos, nunca a sus routers.

## Estructura de carpetas

```
backend/
  app/
    main.py                 # create_app(): middlewares, routers, manejadores de error
    core/                   # config, db, security, errors, middleware, rate_limit, mailer
    domain/                 # timecalc.py, billing.py, periods.py (puras y probadas)
    modules/<modulo>/       # router.py, schemas.py, service.py, models.py
    models.py               # registro de modelos para Alembic
  alembic/versions/         # migraciones versionadas
  tests/                    # unit/ (dominio) e integration/ (API + DB)
frontend/
  src/
    pages/                  # rutas Astro
    layouts/  components/   # landing y layout base
    app/                    # SPA React
      api/                  # cliente HTTP y tipos del contrato
      components/ui/        # sistema de componentes
      features/<modulo>/    # pantallas y componentes por módulo
      lib/                  # formato, fechas/zonas, utilidades
    styles/global.css       # tokens de diseño (Tailwind v4 @theme)
  e2e/                      # Playwright
docs/
```

## Flujo de una petición autenticada

1. El navegador envía la cookie `horbit_session`.
2. `OriginCheckMiddleware` rechaza métodos que modifican si `Origin` no está permitido.
3. `get_current_user` busca `sha256(token)` en `sessions`, comprueba expiración y carga el usuario.
4. El servicio filtra cada consulta por `user_id`; un recurso ajeno responde **404** (no se revela su existencia).
5. Los errores de dominio (`DomainError`) se transforman en `{"error": {"code", "message", "details"}}`.

## Ejecución local

- `docker compose up -d` → PostgreSQL 16 (puerto 5433) y Mailpit (SMTP 1025, UI 8025).
- Backend: `uv run alembic upgrade head` y `uv run uvicorn app.main:app --reload` (puerto 8000).
- Frontend: `npm run dev` (puerto 4321, proxy `/api` → 8000).

## Despliegue de referencia

Cloudflare Pages sirve `frontend/dist` y una Pages Function reenvía `/api/*` al backend (uvicorn en Render, un worker, `--no-proxy-headers`) con PostgreSQL en Neon. Variables de entorno según `backend/.env.example`. `COOKIE_SECURE=true` obligatorio con HTTPS. La URL de Render es pública: el proxy añade `X-Horbit-Proxy-Secret` (`PROXY_SECRET`, obligatorio en producción) y `X-Horbit-Client-IP`; el backend rechaza con 403 lo que llega sin el secreto (salvo `GET /api/live`, la sonda de vida que no toca la base de datos) y cuenta los límites de intentos con esa IP. Detalle operativo en `docs/deployment.md`.
