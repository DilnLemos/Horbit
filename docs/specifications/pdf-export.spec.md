# Spec — Exportación PDF de cuenta de cobro

**Estado:** En implementación · **Requisitos:** RF-G4 · **Dependencias:** reports · **Dueño:** Backend (ReportLab) + Frontend (botón)

## Contenido

1. Encabezado: logotipo vectorial de Horbit (planeta + órbita), título **"Cuenta de cobro — Soporte de actividades"**.
2. Bloque "Profesional": nombre, documento (si existe), correo.
3. Bloque "Empresa": nombre, NIT (si existe), correo (si existe).
4. Período del reporte y fecha/hora de generación (zona del usuario).
5. Tabla de actividades: #, Fecha, Actividad (título + descripción breve), Inicio, Fin, Duración (H:MM:SS), Tarifa/h, Importe. Encabezado repetido en cada página; filas sin partirse entre páginas.
6. Resumen por actividad y bloque de totales: total de actividades, total de horas (H:MM:SS y decimal), **Total a cobrar en COP** (o la moneda de la empresa).
7. Pie de página en todas las páginas: "Generado con Horbit · Página X de Y" y el aviso **"Este documento es un soporte de actividades. No es una factura electrónica ni un documento tributario oficial."**

Formato: moneda `es-CO` (`$ 1.234.567`), fechas `dd/mm/aaaa`, horas en 24 h o 12 h según preferencia. Tamaño Carta. Nombre de archivo: `horbit-cuenta-de-cobro-<empresa>-<desde>_<hasta>.pdf`.

**Parámetro opcional `number`** (`GET /reports/pdf?company_id=…&from=…&to=…&number=4`): entero de 1 a 9999, el número del reporte que el usuario escribe a mano (p. ej. el 3.º o el 5.º que envía). Si se indica, el PDF muestra `N{number}°` en negrita (Geist Bold 14 pt) en la esquina superior derecha de la cabecera de cada página; el texto «Cada hora cuenta.» y el subtítulo se desplazan a su izquierda. Sin él, el PDF es idéntico al anterior. Fuera de rango o no entero → 422. No se persiste ni cambia el nombre de archivo ni el JSON de `GET /reports`.

**Tipografía:** el PDF incrusta Geist (la fuente de la interfaz, SIL OFL 1.1) como TTF estático Regular y Bold, en `backend/app/modules/reports/fonts/` junto a su licencia `OFL.txt`; se registra una sola vez al importar `pdf.py` con `TTFont` + `registerFontFamily` (así `<b>` usa Bold). Cubre latín extendido, `€`, `→`, etc. Un carácter que Geist no tenga (emoji) no rompe la generación: se dibuja como el glifo «sin definir» (.notdef, un recuadro) y el resto del texto sigue siendo legible. El recorte con «…» (`_fit`) mide con la misma fuente.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-PDF-01 | `GET /reports/pdf` devuelve `application/pdf` descargable con nombre de archivo correcto |
| AC-PDF-02 | El texto extraído contiene nombre del profesional, empresa, período, total y aviso legal |
| AC-PDF-03 | El total impreso coincide con `totals.amount` del reporte JSON |
| AC-PDF-04 | Con 300 registros se generan varias páginas, todas con "Página X de Y" correcto |
| AC-PDF-05 | Un período sin registros genera un PDF válido con total $ 0 y mensaje "Sin actividades en el período" |
| AC-PDF-06 | El botón **Exportar cuenta de cobro PDF** descarga el archivo desde la UI |
| AC-PDF-07 | Con `number` el PDF muestra `N{number}°` en la esquina superior derecha de cada página; sin él no aparece; fuera de 1–9999 → 422; el diálogo de exportación lo pide («Número de reporte») y no descarga sin él |
