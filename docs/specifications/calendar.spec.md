# Spec — Calendario

**Estado:** En implementación · **Requisitos:** RF-E1…E6 · **Dependencias:** tasks, time-tracking · **Dueño:** Backend (planning) + Frontend (vista)

## Conceptos

| | Evento planificado | Registro real |
|---|---|---|
| Qué es | Reserva/estimación de tiempo | Trabajo efectivamente realizado |
| Tabla | `planned_events` | `time_entries` |
| Suma horas/importes | **Nunca** | Sí (si es facturable y terminado) |
| Solapes | Permitidos | Prohibidos |
| Aspecto | Contorno discontinuo, fondo translúcido, etiqueta "Planificado" | Bloque sólido con el color de la empresa |

## Comportamiento

- Vistas **mes**, **semana** y **día**; botones Anterior / Hoy / Siguiente; título con el rango visible; la vista inicial sale de las preferencias del usuario y el inicio de semana también.
- Bloques posicionados según la zona del usuario; los solapados se reparten en columnas.
- Un registro que cruza la medianoche se dibuja en ambos días (recortado a cada uno).
- El cronómetro activo se muestra como bloque real "en curso" hasta la hora actual, con una línea de "ahora".
- Filtros: mostrar planificado / real; empresa.
- Clic en un hueco (semana/día) → crear evento planificado con ese inicio (1 h por defecto). Botón "Planificar" para crear en cualquier vista.
- Clic en un bloque → panel con detalles (empresa, tarea, inicio, fin, duración, estado de la tarea) y acciones:
  - Planificado: editar, eliminar, **Registrar como trabajado** (si ya terminó), **Iniciar cronómetro**, abrir tarea.
  - Real: abrir actividad, editar registro.
- Accesible por teclado: cada bloque es un botón con etiqueta descriptiva.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-CAL-01 | Crear, editar y eliminar eventos planificados; `ends_at > starts_at` |
| AC-CAL-02 | `GET /calendar` devuelve planificados y registros que se solapan con el rango, solo del usuario |
| AC-CAL-03 | Los eventos planificados no suman horas en dashboard ni reportes |
| AC-CAL-04 | Convertir (`log`) crea un registro con el horario planificado y enlaza `converted_entry_id`; un evento futuro no se puede registrar como trabajado |
| AC-CAL-05 | Convertir (`start_timer`) inicia el cronómetro con la tarea del evento; sin tarea crea una con el título del evento |
| AC-CAL-06 | Convertir sin tarea ni empresa → 422 |
| AC-CAL-07 | `task_id`/`company_id` ajenos en un evento → 404 |
| AC-CAL-08 | (E2E) Navegar entre semanas/meses y ver bloques planificados y reales diferenciados |
