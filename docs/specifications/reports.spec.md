# Spec — Reportes (cuenta de cobro)

**Estado:** En implementación · **Requisitos:** RF-G1…G3 · **Dependencias:** time-tracking, companies · **Dueño:** Backend (`build_report`) + Frontend

## Comportamiento

- Entradas: **una empresa** (activa o archivada) y un período: mes específico (selector de mes) o rango personalizado (máx. 366 días).
- **Inclusión**: registros terminados (`ended_at` no nulo), facturables, cuyas tareas no estén canceladas, atribuidos al período por su fecha de inicio en la zona del usuario. Cada registro aparece una sola vez.
- **Detalle** (orden cronológico): tarea, descripción, fecha, inicio, fin, duración, tarifa, importe.
- **Resumen por actividad**: tarea, nº de registros, duración, tarifas aplicadas (una o varias), importe.
- **Totales**: nº de actividades, nº de registros, horas totales, total a cobrar. `total = Σ importes de fila`.
- La pantalla de Reportes y el detalle de empresa usan este mismo cálculo.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-REP-01 | El reporte incluye solo registros del período, de esa empresa y del usuario |
| AC-REP-02 | Excluye planificados, en curso, no facturables y de tareas canceladas |
| AC-REP-03 | `totals.amount` = Σ `entries[].amount` = Σ `tasks[].amount` exactamente |
| AC-REP-04 | Registros con tarifas distintas en la misma tarea → `rates` lista ambas y el importe es correcto |
| AC-REP-05 | Un registro que cruza el fin de mes se atribuye al mes en que inició |
| AC-REP-06 | Empresa ajena → 404; período inválido → 422 |
| AC-REP-07 | (E2E) Generar el reporte del mes desde la UI y ver los totales |
