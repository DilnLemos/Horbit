# Organización del equipo multiagente

La misión pide diez roles. Se asignaron según dónde aporta valor la independencia y según el coste de coordinar varios autores sobre el mismo código (ADR-013).

| # | Rol | Ejecución | Propiedad / alcance |
|---|---|---|---|
| 1 | Product Manager | Proceso principal | `docs/product/*`, priorización MVP, ambigüedades |
| 2 | Software Architect | Proceso principal | `docs/architecture/*`, `docs/decisions/*` |
| 3 | UX/UI Designer | Proceso principal con skills `ui-ux-pro-max`, `design-taste-frontend`, `impeccable` y Figma MCP | `docs/design/*`, tokens, componentes UI |
| 4 | Backend Developer | Proceso principal | `backend/**` |
| 5 | Frontend Developer | Proceso principal | `frontend/**` |
| 6 | QA Engineer | Proceso principal (suites) | `backend/tests/**`, `frontend/e2e/**`, `docs/quality/testing-strategy.md` |
| 7 | Code Reviewer | **Subagente independiente** | Solo lectura; informe en `docs/quality/code-review.md` |
| 8 | Blind Validator | **Subagente independiente** | Ejecuta la app y comprueba criterios sin leer las afirmaciones del autor; informe en `docs/quality/validation-report.md` |
| 9 | Security Auditor | **Subagente independiente** | Solo lectura + pruebas contra la API local; informe en `docs/quality/security-audit.md` |
| 10 | Integration Coordinator | Proceso principal | Coherencia `api-contracts.md` ↔ `frontend/src/app/api/types.ts` ↔ schemas Pydantic |

## Reglas de coordinación

- **Un solo escritor por archivo**: los subagentes auditores no modifican código; reportan hallazgos con archivo, línea y escenario de fallo. Las correcciones las aplica el dueño del módulo.
- **Veto**: un hallazgo crítico o alto de Reviewer, Security Auditor o Blind Validator bloquea el estado "Completada" de la spec afectada hasta que se corrija y se añada una prueba de regresión.
- **Revisión cruzada**: el autor no aprueba su propio trabajo; la aprobación final de cada spec requiere el informe del Blind Validator.
- Los informes de los subagentes se guardan tal cual en `docs/quality/` para trazabilidad.
