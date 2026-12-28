# Estrategia de pruebas

## Pirámide

| Nivel | Herramienta | Qué cubre | Dónde |
|---|---|---|---|
| Unitarias de dominio | pytest | Duraciones, importes, redondeo, medianoche, límites de período, zonas horarias | `backend/tests/unit/` |
| Integración API + BD | pytest + `TestClient` + PostgreSQL real (`horbit_test`) | Cada endpoint, reglas de negocio, restricciones de BD, aislamiento entre usuarios, seguridad | `backend/tests/integration/` |
| PDF | pytest + `pypdf` (extracción de texto) | Contenido, totales, paginación, muchos registros | `backend/tests/integration/test_reports_pdf.py` |
| Unitarias frontend | Vitest + Testing Library | Formato `es-CO`, entrada de dinero, conversión de zona horaria, períodos, utilidades de calendario, intervalos que cruzan la medianoche, cronómetro, formulario de acceso | `frontend/src/**/*.test.ts(x)` |
| E2E | Playwright (`@playwright/test`) contra el frontend compilado (`astro preview`, :4322) y un backend propio (:8001) | Los ocho criterios E2E: AC-AUTH-15, AC-COMP-10, AC-TASK-10, AC-TIME-12, AC-CAL-08, AC-REP-07, AC-PDF-06, AC-SET-05. Además, AC-NOTI-01 (notificación de error en móvil). La suite corre en Chromium; `controls.spec.ts` también en Firefox y WebKit, e `iphone.spec.ts` solo en un iPhone emulado (WebKit) | `frontend/e2e/*.spec.ts` |
| Accesibilidad | Playwright + `@axe-core/playwright` (WCAG 2.2 A/AA) | Landing, acceso, la página 404 (con su estado HTTP) y cada pantalla de la app con datos reales, más el diálogo de nueva actividad | `frontend/e2e/a11y.spec.ts` |
| Validación ciega | Subagente independiente | Comprobación directa de los criterios de aceptación | `docs/quality/validation-report.md` |

## Reglas

1. **Nunca** desactivar ni marcar como `skip` una prueba para obtener verde. Si una prueba falla, se corrige el código o se documenta el defecto.
2. Las pruebas de integración usan PostgreSQL real; las restricciones de exclusión y `timestamptz` se prueban en el motor real (ADR-012).
3. Cada corrección de un defecto añade una prueba de regresión que fallaba antes.
4. Los datos de prueba se crean por API (como lo haría un usuario) salvo cuando se necesita forzar un estado imposible por API (p. ej. sesión expirada).
5. Los cálculos de dinero se verifican con valores calculados a mano en la propia prueba, no reutilizando la función bajo prueba.

## Casos límite obligatorios (dinero y tiempo)

- 20 min a 50.000 COP → 16.667 (redondeo half-up de 16.666,67).
- 1 s a 36.000 COP → 10.
- Tarifa con decimales en USD: 1 h 7 min a 33,33 → 37,22.
- 22:00 → 02:00 cruzando medianoche = 4 h atribuidas al día de inicio.
- Registro de 31/ene 23:00 → 1/feb 01:00 pertenece a enero.
- Suma de 3 registros de 20 min a 50.000 = 50.001 (suma de redondeados, documentado) frente a 1 h = 50.000.
- Cambio de tarifa de empresa después de registrar → importe histórico intacto.
- Registro en curso excluido de totales.
- Dos inicios de cronómetro simultáneos → uno falla (índice único parcial).
- Solape exacto en el borde (fin de uno = inicio del otro) → permitido (rango semiabierto `[)`).

## Comandos

```bash
cd backend && uv run pytest                 # unitarias + integración
cd frontend && npm run test                 # vitest
cd frontend && npm run e2e                  # playwright: compila, sirve en :4322 y levanta un backend en :8001
                                            # (necesita PostgreSQL en marcha; cada prueba crea su propio usuario)
```
