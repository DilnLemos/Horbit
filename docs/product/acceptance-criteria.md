# Criterios de aceptación — matriz de trazabilidad

Los criterios detallados viven en cada especificación (`docs/specifications/*.spec.md`) con identificadores `AC-<MÓDULO>-NN`. Esta matriz los enlaza con su evidencia de verificación. Un criterio solo pasa a **Verificado** cuando una prueba automatizada o el informe del Blind Validator lo demuestra.

| Módulo | Spec | Criterios | Evidencia | Estado |
|---|---|---|---|---|
| Autenticación | `auth.spec.md` | AC-AUTH-01…17 | `backend/tests/integration/test_auth.py`, `test_security.py`, `frontend/e2e/auth.spec.ts` | Pendiente |
| Empresas | `companies.spec.md` | AC-COMP-01…10 | `test_companies.py`, `e2e/main-flow.spec.ts` | Pendiente |
| Actividades | `tasks.spec.md` | AC-TASK-01…10 | `test_tasks.py`, `e2e/main-flow.spec.ts` | Pendiente |
| Tiempo | `time-tracking.spec.md` | AC-TIME-01…12 | `tests/unit/test_billing.py`, `test_timecalc.py`, `test_time_entries.py`, `test_timer.py`, `e2e/timer.spec.ts` | Pendiente |
| Calendario | `calendar.spec.md` | AC-CAL-01…08 | `test_planning.py`, `e2e/calendar.spec.ts` | Pendiente |
| Dashboard | `dashboard.spec.md` | AC-DASH-01…06 | `test_dashboard.py` | Pendiente |
| Reportes | `reports.spec.md` | AC-REP-01…13 | `test_reports.py`, `test_report_shares.py`, `SharedReportPage.test.tsx`, `e2e/main-flow.spec.ts`, `e2e/reports.spec.ts` | Pendiente |
| PDF | `pdf-export.spec.md` | AC-PDF-01…10 | `test_reports_pdf.py`, `e2e/reports.spec.ts` | Pendiente |
| Configuración | `settings.spec.md` | AC-SET-01…12 | `test_users.py`, `test_account.py`, `e2e/settings.spec.ts` | Pendiente |

El estado final de cada criterio se registra en `docs/PROJECT_STATUS.md`.
