# Spec — Registro de tiempo y cronómetro

**Estado:** En implementación · **Requisitos:** RF-D1…D8 · **Dependencias:** tasks · **Dueño:** Backend (reglas), Frontend (widget)

## Conceptos

- Un **registro de tiempo** (`time_entry`) es un intervalo real de trabajo sobre una actividad. Una actividad tiene 0..n registros.
- El **cronómetro** es un registro con `ended_at = null`. Vive en el servidor, por eso sobrevive a recargas, cierres de pestaña y cambios de dispositivo.

## Reglas de cálculo (ADR-006, ADR-007)

```
duration_seconds = floor(ended_at − started_at)           (instantes truncados al segundo)
amount           = round_half_up(hourly_rate × duration_seconds / 3600, decimales_moneda)
total            = Σ amount (ya redondeados)
```
- Decimales: COP 0, USD 2, EUR 2.
- Ejemplos de verificación: 1 h 30 min a 50.000 → 75.000; 20 min a 50.000 → 16.666,67 → **16.667**; 1 s a 36.000 → 10; 22:00→02:00 = 14.400 s.
- `hourly_rate` del registro = tarifa propia de la tarea o, si no tiene, la de la empresa, **en el momento de crear el registro**. Puede editarse por registro.

## Validaciones (backend, y en el frontend para UX)

| Regla | Error |
|---|---|
| `ended_at > started_at` | 422 `invalid_time_range` |
| Duración ≤ 24 h | 422 `entry_too_long` |
| `ended_at` ≤ ahora + 5 min; `started_at` ≤ ahora | 422 `entry_in_future` |
| Sin solape con otro registro del usuario (incluido el cronómetro activo) | 409 `time_overlap` |
| Tarea no cancelada | 422 `task_cancelled` |
| Empresa activa (al crear o iniciar) | 422 `company_archived` |
| Un solo cronómetro activo | 409 `timer_already_running` |

## Cronómetro

- **Iniciar**: con una tarea existente o creando una nueva (`company_id` + `title`). Pasa la tarea a `in_progress` si estaba `pending`.
- **Detener**: fija `ended_at = ahora` (o el `ended_at` corregido que envíe el usuario). Si supera 24 h exige corrección.
- **Descartar**: elimina el registro en curso (inicio accidental).
- La UI muestra el tiempo transcurrido calculado desde `started_at` del servidor, corrigiendo el desfase de reloj con `server_time`.
- Widget global en la barra lateral, disponible en todas las pantallas de la app.

## Registro manual

Fecha + hora de inicio + hora de fin en la zona del usuario. Si la hora de fin es menor o igual a la de inicio, el formulario indica "termina al día siguiente" y lo envía así (cruce de medianoche). Vista previa de duración e importe vía `POST /time-entries/quote`.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-TIME-01 | Duración y importe correctos para los ejemplos de verificación (unitarias) |
| AC-TIME-02 | Un registro de 22:00 a 02:00 del día siguiente dura 4 h y se atribuye al día de inicio |
| AC-TIME-03 | `ended_at ≤ started_at` → 422; > 24 h → 422; en el futuro → 422 |
| AC-TIME-04 | Un registro que se solapa con otro → 409, incluso bajo concurrencia (restricción de BD) |
| AC-TIME-05 | Iniciar cronómetro → 201; segundo inicio → 409; `GET /timer` devuelve el activo tras "recargar" |
| AC-TIME-06 | Detener calcula duración e importe; detener con `ended_at` corregido lo respeta y valida |
| AC-TIME-07 | Descartar elimina el registro en curso |
| AC-TIME-08 | Un registro en curso no suma en reportes ni importes |
| AC-TIME-09 | La tarifa del registro no cambia si después cambia la de la empresa o la tarea |
| AC-TIME-10 | Registros no facturables no suman importe ni horas facturables |
| AC-TIME-11 | `task_id` ajeno en crear/editar → 404 |
| AC-TIME-12 | (E2E) Iniciar el cronómetro, recargar la página, sigue corriendo; detenerlo crea el registro |
