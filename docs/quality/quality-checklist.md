# Checklist de calidad (antes de marcar un módulo como completado)

## Código
- [ ] Tipado estricto: `mypy --strict` en backend, `tsc --noEmit` (strict) en frontend sin errores.
- [ ] Linters: `ruff check` y `ruff format --check`; `astro check`.
- [ ] Sin lógica de negocio en routers ni en el frontend (cálculos de dinero/tiempo solo en `app/domain`).
- [ ] Sin duplicación de reglas; errores de dominio con `code` y mensaje en español.
- [ ] Sin secretos en el repo; nuevas variables documentadas en `.env.example`.

## Datos
- [ ] Migración Alembic con `upgrade` y `downgrade`.
- [ ] Restricciones de integridad en BD para reglas críticas.
- [ ] Todas las consultas filtran por `user_id`.

## Pruebas
- [ ] Criterios de aceptación de la spec con prueba automatizada o evidencia de validación.
- [ ] Casos límite de `testing-strategy.md` cubiertos.
- [ ] Suite completa en verde sin pruebas omitidas.

## UX / accesibilidad
- [ ] Estados de carga (skeleton), vacío y error diseñados.
- [ ] Feedback (toast) en cada acción; confirmación en acciones destructivas.
- [ ] Foco visible, navegación por teclado, etiquetas en campos, contraste AA.
- [ ] `prefers-reduced-motion` respetado.
- [ ] Revisado en Playwright a 375, 768 y 1440 px sin errores de consola.

## Seguridad
- [ ] Endpoints nuevos protegidos y con prueba de acceso cruzado.
- [ ] Entradas con longitudes y rangos máximos.

## Entrega
- [ ] Spec actualizada con estado **Completada (verificada)** y evidencia.
- [ ] `PROJECT_STATUS.md` actualizado.
