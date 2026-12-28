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

### Aviso de cronómetro encendido (F1-05)

- **Umbral:** 2 h por defecto; se configura o se desactiva en Configuración (`settings.spec.md`). La cuenta empieza en `started_at` o en el último «Sigo trabajando».
- **En la web abierta:** al llegar al umbral aparece un aviso con **Detener** y **Sigo trabajando**, y suena una campana suave una sola vez, en una sola pestaña. La campana se silencia aparte. Si el navegador bloquea el sonido, queda el aviso visual.
- **Sigo trabajando:** reinicia la cuenta; vuelve a avisar tras otro umbral completo. No cambia el inicio, la duración ni el importe del registro.
- **Correo:** si nadie responde, 10 minutos después del umbral sale un único correo. Solo a cuentas con el correo verificado y no suspendidas. El enlace lleva a la app: el correo no detiene el cronómetro.

## Registro manual

Fecha + hora de inicio + hora de fin en la zona del usuario. Si la hora de fin es menor o igual a la de inicio, el formulario indica "termina al día siguiente" y lo envía así (cruce de medianoche). Vista previa de duración e importe vía `POST /time-entries/quote`.

## Elegir la actividad (F1-22)

- Al registrar horas, iniciar el cronómetro, planificar un bloque o convertirlo en trabajo real, primero se elige la empresa y después se listan solo sus actividades, en el orden de la lista de Actividades (`tasks.spec.md`).
- **Qué se ofrece:** al registrar horas, las de empresas activas que no están canceladas, con las entregadas al final; en el cronómetro y el calendario, las pendientes y en curso.
- **Recientes:** encima salen hasta 3 actividades, las últimas distintas con horas registradas que esa pantalla ofrece. Elegir una completa la empresa y la actividad.
- **Cambiar de empresa** quita la actividad elegida: nunca se guarda una actividad de otra empresa.
- **Valor ya guardado:** al editar un registro o abrir el formulario desde una actividad, su empresa y su actividad salen elegidas aunque ya no se ofrezcan (canceladas, de una empresa archivada o fuera del tope).
- **Tope:** se listan hasta 500 actividades por empresa; si hay más, la lista lo avisa.
- En el calendario la actividad sigue siendo opcional. Convertir un bloque solo con la empresa crea la actividad con el título del bloque.
- El diseño y el uso de los controles están en `controls.spec.md`.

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
| AC-TIME-13 | Cuando el cronómetro sigue en marcha y nadie responde, entonces sale un solo correo al cumplirse el umbral más 10 minutos (con 2 h: a las 2 h 9 min no hay correo y a las 2 h 10 min sí); no sale un segundo aunque el servicio se reinicie o dos instancias procesen el mismo aviso a la vez, y si el servicio estaba caído a esa hora el correo sale al arrancar. Una cuenta sin verificar o suspendida no lo recibe |
| AC-TIME-14 | Cuando se responde «Sigo trabajando», entonces el siguiente aviso y su correo se cuentan desde esa respuesta y `started_at` no cambia; si el cronómetro se detiene o se descarta, o el aviso se desactiva, antes del envío, no sale correo; sin cronómetro en marcha → 404 `no_running_timer`; sin sesión → 401 `not_authenticated` |
| AC-TIME-15 | (E2E) Cuando el cronómetro llega al umbral con la web abierta, entonces aparece el aviso con «Detener» y «Sigo trabajando», utilizables con el teclado, y la campana suena una vez y en una sola de las pestañas abiertas; con la campana silenciada o el sonido bloqueado por el navegador el aviso aparece igual; responder en una pestaña lo quita de las demás |
| AC-TIME-16 | (E2E) Cuando se elige una actividad al registrar horas, iniciar el cronómetro, planificar un bloque o convertirlo en trabajo real, entonces primero se elige la empresa y después se listan solo las actividades de esa empresa que cada pantalla ya ofrecía, en el orden de Actividades; cambiar de empresa quita la actividad elegida; una empresa sin actividades disponibles lo dice; encima salen hasta 3 actividades recientes, las últimas distintas con horas registradas que esa pantalla ofrece, y elegir una completa de una vez su empresa y su actividad; con más de 500 en una empresa, la lista avisa que está recortada; al editar un registro o entrar desde una actividad, su empresa y su actividad ya salen elegidas aunque estén canceladas, archivadas o fuera de ese tope; y un bloque sin actividad se puede seguir guardando, o convertir solo con su empresa |
