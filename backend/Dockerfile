# syntax=docker/dockerfile:1
# Imagen de producción del backend (Render free, Docker). Contexto de build: backend/.
# Python 3.14 = backend/.python-version. Guía: docs/deployment.md, sección 0.

# ---- Etapa 1: instalar dependencias con uv (solo producción, sin el grupo dev) ----
FROM ghcr.io/astral-sh/uv:python3.14-bookworm-slim AS builder
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev

# ---- Etapa 2: imagen final, sin uv ----
FROM python:3.14-slim-bookworm AS runtime
RUN groupadd --system --gid 10001 horbit \
 && useradd --system --uid 10001 --gid horbit --home-dir /app --shell /usr/sbin/nologin horbit
WORKDIR /app
COPY --from=builder --chown=horbit:horbit /app/.venv /app/.venv
# alembic.ini usa %(here)s: debe estar en /app junto a alembic/.
COPY --chown=horbit:horbit alembic.ini ./
COPY --chown=horbit:horbit alembic ./alembic
# app/ incluye las fuentes Geist del PDF (app/modules/reports/fonts/*.ttf).
COPY --chown=horbit:horbit app ./app

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=10000
USER horbit
EXPOSE 10000

# 1) Migraciones (Render free no tiene shell ni jobs). 2) uvicorn con 1 worker (suficiente para la
# beta) y --no-proxy-headers: la IP real llega por X-Horbit-Client-IP, autenticada con PROXY_SECRET,
# no por X-Forwarded-For. Render inyecta PORT (10000 por defecto). exec: uvicorn es PID 1 y recibe
# SIGTERM.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --workers 1 --no-proxy-headers"]
