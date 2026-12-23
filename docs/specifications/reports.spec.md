# Spec — Reportes (cuenta de cobro)

**Estado:** En implementación · **Requisitos:** RF-G1…G3 · **Dependencias:** time-tracking, companies · **Dueño:** Backend (`build_report`) + Frontend

## Comportamiento

- Entradas: **una empresa** (activa o archivada) y un período: mes específico (selector de mes) o rango personalizado (máx. 366 días).
- **Inclusión**: registros terminados (`ended_at` no nulo), facturables, cuyas tareas no estén canceladas, atribuidos al período por su fecha de inicio en la zona del usuario. Cada registro aparece una sola vez.
- **Detalle** (orden cronológico): tarea, descripción, fecha, inicio, fin, duración, tarifa, importe.
- **Resumen por actividad**: tarea, nº de registros, duración, tarifas aplicadas (una o varias), importe.
- **Totales**: nº de actividades, nº de registros, horas totales, total a cobrar. `total = Σ importes de fila`.
- La pantalla de Reportes, el detalle de empresa y los dos PDF (cuenta de cobro y reporte de horas, `pdf-export.spec.md`) usan este mismo cálculo.

## Enlace temporal de solo lectura

> **Pendiente: entrega 2 de F1-21.** Todavía no existe en la aplicación. Esta sección y los criterios AC-REP-08 a AC-REP-13 describen lo que se construirá (`docs/specs/F1-21-hours-approval.md`).

- Desde «Enviar a aprobación», la persona crea un enlace para que la empresa vea las horas de un período sin cuenta de Horbit. Quien tenga el enlace puede abrirlo.
- **Copia fija:** el enlace muestra el reporte tal como estaba al crearlo, con la fecha de la copia. Si las horas cambian, se crea otro enlace.
- **Vencimiento:** 30 minutos, 1 hora, 12 horas o 24 horas (24 horas por defecto). Se puede revocar antes.
- **Contenido visible:** nombre del profesional, nombre de la empresa, período, moneda, zona horaria y formato de hora, fecha de la copia y vencimiento; por registro: fecha, título y descripción de la actividad, inicio, fin, duración, tarifa e importe; resumen por actividad y totales. Nada más: ni documento de identidad, ni correos, ni NIT, ni notas, ni identificadores.
- **El enlace se entrega una sola vez**, al crearlo: el servidor solo guarda su hash. Los enlaces vigentes se listan sin él.
- **No disponible:** un enlace inexistente, vencido, revocado o de una cuenta suspendida responde siempre lo mismo.
- **Retención:** los enlaces vencidos dejan de abrir de inmediato; su copia se borra al crear otro enlace, o al eliminar la empresa o la cuenta.
- La página no aparece en buscadores ni en el sitemap, y su título no revela datos del reporte.
- Horbit no registra la aprobación: llega por fuera.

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

### Pendientes: entrega 2 de F1-21 (enlace temporal, aún no disponible)

| ID | Criterio |
|---|---|
| AC-REP-08 | Cuando se crea un enlace con un vencimiento de 30 minutos, 1 hora, 12 horas o 24 horas, entonces la respuesta lo trae una sola vez y el enlace abre hasta un segundo antes de cumplirse ese tiempo y deja de abrir justo al cumplirse; cualquier otro vencimiento o un período inválido → 422 `validation_error`; el enlace 21 de la misma cuenta en una hora → 429 `rate_limited` |
| AC-REP-09 | Cuando, después de crear el enlace, se edita o borra un registro, o cambian la actividad, la empresa o el nombre del profesional, entonces el enlace sigue mostrando los mismos registros, importes, totales y fecha de la copia que al crearlo, y sus totales son los que tenía el reporte JSON en ese momento |
| AC-REP-10 | Cuando se abre un enlace inventado, vencido, revocado, de una cuenta suspendida, o de una empresa o cuenta eliminada, entonces la respuesta es la misma en todos los casos: 404 `share_unavailable`, con idéntico cuerpo; un enlace vigente abre sin sesión y también con la sesión de otra cuenta |
| AC-REP-11 | Cuando se abre un enlace vigente, entonces la respuesta contiene solo los campos de «Contenido visible»: ni documento de identidad, ni correos, ni NIT, ni descripción de la empresa, ni notas, ni identificadores internos; y ninguna columna de la base de datos ni la lista de enlaces vigentes contiene el token del enlace |
| AC-REP-12 | Cuando una cuenta lista o revoca enlaces, entonces solo alcanza los suyos: la lista trae los vigentes de la empresa pedida; crear o listar con una empresa ajena, o revocar un enlace ajeno o inexistente → 404 `not_found` sin cambiar nada; sin sesión → 401 `not_authenticated`; eliminar la empresa o la cuenta borra sus enlaces |
| AC-REP-13 | (E2E) Cuando en «Enviar a aprobación» se crea un enlace (24 horas preseleccionadas, sin más opciones que las cuatro) y se abre en un navegador sin sesión, entonces se ven el detalle con títulos y descripciones, el resumen, los totales y la fecha de la copia, en una página marcada `noindex`; tras pulsar «Revocar», al recargar esa página se ve que el enlace no está disponible |
