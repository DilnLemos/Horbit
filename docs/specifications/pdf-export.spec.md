# Spec — Exportación PDF: cuenta de cobro y reporte de horas

**Estado:** En implementación · **Requisitos:** RF-G4 · **Dependencias:** reports · **Dueño:** Backend (ReportLab) + Frontend (botón)

## Dos documentos

Salen de la misma petición y del mismo cálculo (`build_report`), así que lo aprobado y lo cobrado coinciden si las horas no cambian entre uno y otro.

| | **Cuenta de cobro** | **Reporte de horas** (F1-21) |
|---|---|---|
| Para qué | Cobrar | Que la empresa apruebe las horas antes del cobro |
| Título y cabecera | "Cuenta de cobro — Soporte de actividades" | "Reporte de horas — Para aprobación" |
| Detalle de cada registro | No | Sí |
| Resumen por actividad y totales | Sí | Sí |
| Rótulo del total | "Total a cobrar" | "Valor de las horas" |
| Número de reporte | Sí | No |
| Espacio para firmas | Opcional | Opcional |
| Archivo | `horbit-cuenta-de-cobro-<empresa>-<desde>_<hasta>.pdf` | `horbit-reporte-de-horas-<empresa>-<desde>_<hasta>.pdf` |

**Parámetros opcionales** de `GET /reports/pdf`: `kind` (`billing`, por defecto, o `hours`) y `signatures` (`false` por defecto). Otro valor → 422. Sin ellos sale la cuenta de cobro sin firmas.

**Firmas:** con `signatures`, ambos documentos terminan con un bloque de nombre, firma y fecha para "Prestador" y "Aprobado por", que no se parte entre páginas. Es un espacio para firmar a mano: Horbit no registra la aprobación.

## Contenido

1. Encabezado: logotipo vectorial de Horbit (planeta con anillo, en versión simplificada; `visual-identity.spec.md`) y el título del documento.
2. Bloque "Profesional": nombre, documento (si existe), correo.
3. Bloque "Empresa": nombre, NIT (si existe), correo (si existe).
4. Período del reporte y fecha/hora de generación (zona del usuario).
5. **Solo en el reporte de horas:** tabla de registros: #, Fecha, Actividad (título + descripción breve), Inicio, Fin, Duración (H:MM:SS), Tarifa/h, Importe. Encabezado repetido en cada página; filas sin partirse entre páginas.
6. Resumen por actividad (registros, duración, tarifas e importe), con el encabezado repetido en cada página, y bloque de totales: total de actividades, total de registros, total de horas (H:MM:SS y decimal) y el total en COP (o la moneda de la empresa), con el rótulo de cada documento.
7. Pie de página en todas las páginas: "Generado con Horbit · Página X de Y" y el aviso **"Este documento es un soporte de actividades. No es una factura electrónica ni un documento tributario oficial."**

Formato: moneda `es-CO` (`$ 1.234.567`), fechas `dd/mm/aaaa`, horas en 24 h o 12 h según preferencia. Tamaño Carta.

**Parámetro opcional `number`** (`GET /reports/pdf?company_id=…&from=…&to=…&number=4`): entero de 1 a 9999, el número del reporte que el usuario escribe a mano (p. ej. el 3.º o el 5.º que envía). Solo vale para la cuenta de cobro: el reporte de horas lo ignora. Si se indica, el PDF muestra `N{number}°` en negrita (Geist Bold 14 pt) en la esquina superior derecha de la cabecera de cada página; el texto «Cada hora cuenta.» y el subtítulo se desplazan a su izquierda. Sin él, no aparece ninguna marca. Fuera de rango o no entero → 422. No se persiste ni cambia el nombre de archivo ni el JSON de `GET /reports`.

**Tipografía:** el PDF incrusta Geist (la fuente de la interfaz, SIL OFL 1.1) como TTF estático Regular y Bold, en `backend/app/modules/reports/fonts/` junto a su licencia `OFL.txt`; se registra una sola vez al importar `pdf.py` con `TTFont` + `registerFontFamily` (así `<b>` usa Bold). Cubre latín extendido, `€`, `→`, etc. Un carácter que Geist no tenga (emoji) no rompe la generación: se dibuja como el glifo «sin definir» (.notdef, un recuadro) y el resto del texto sigue siendo legible. El recorte con «…» (`_fit`) mide con la misma fuente.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-PDF-01 | `GET /reports/pdf` devuelve `application/pdf` descargable con nombre de archivo correcto |
| AC-PDF-02 | Cuando se genera la cuenta de cobro, entonces su texto contiene nombre del profesional, empresa, período, resumen por actividad (registros, duración, tarifas e importe), total y aviso legal, y no contiene la fecha, la hora de inicio, la hora de fin ni la descripción de ningún registro |
| AC-PDF-03 | El total impreso coincide con `totals.amount` del reporte JSON |
| AC-PDF-04 | Cuando el reporte de horas tiene 300 registros, o la cuenta de cobro tiene tantas actividades que no caben en una página, entonces se generan varias páginas, todas con "Página X de Y" correcto y sin perder ninguna fila |
| AC-PDF-05 | Un período sin registros genera un PDF válido con total $ 0 y mensaje "Sin actividades en el período" |
| AC-PDF-06 | El botón **Exportar cuenta de cobro PDF** descarga el archivo desde la UI |
| AC-PDF-07 | Con `number` la cuenta de cobro muestra `N{number}°` en la esquina superior derecha de cada página; sin él no aparece, y en el reporte de horas no aparece nunca; fuera de 1–9999 → 422; el diálogo de la cuenta de cobro lo pide («Número de reporte») y no descarga sin él |
| AC-PDF-08 | Cuando se pide `GET /reports/pdf` con `kind=hours`, entonces el PDF se titula «Reporte de horas — Para aprobación», lista cada registro con fecha, título y descripción breve de la actividad, inicio, fin, duración, tarifa e importe, incluye el resumen por actividad y muestra «Valor de las horas» igual a `totals.amount` del reporte JSON; no contiene «Cuenta de cobro», «Total a cobrar» ni las notas de los registros, y el archivo se llama `horbit-reporte-de-horas-<empresa>-<desde>_<hasta>.pdf`. Sin `kind` sale la cuenta de cobro; otro valor → 422 `validation_error` |
| AC-PDF-09 | Cuando se pide cualquiera de los dos PDF con `signatures=true`, entonces termina con el espacio de nombre, firma y fecha para «Prestador» y «Aprobado por», completo en una sola página; sin el parámetro o con `false`, ese espacio no aparece |
| AC-PDF-10 | (E2E) Cuando en Reportes se pulsa «Enviar a aprobación», entonces un diálogo que no pide número de reporte descarga el PDF de horas; en ese diálogo y en el de la cuenta de cobro, la casilla «Incluir espacio para firmas» empieza desmarcada y el PDF descargado trae las firmas solo si se marca |
