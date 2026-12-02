# Spec — Actividades (tareas)

**Estado:** En implementación · **Requisitos:** RF-C1…C5 · **Dependencias:** companies, time-tracking · **Dueño:** Backend + Frontend

## Comportamiento

- Una actividad pertenece a una empresa del usuario. Campos: título (1–200), descripción (≤ 5000), estado, tarifa propia opcional, fecha prevista opcional.
- **Datos calculados** (backend): duración total (`tracked_seconds`), importe total (`amount`), número de registros, primer inicio y último fin, si tiene cronómetro activo, tarifa efectiva.
- La **duración total** es la suma de los registros **terminados y facturables**; el **importe total** es la suma de sus importes redondeados. Los registros no facturables se muestran pero no suman importe ni horas facturables.
- **Estados** (ADR-008): `pending` (Pendiente), `in_progress` (En curso), `completed` (Completada), `delivered` (Entregada), `cancelled` (Cancelada). Cualquier transición es válida; `completed_at`/`delivered_at` se fijan al entrar en el estado y se limpian al volver a uno anterior.
- Iniciar un cronómetro o registrar horas en una tarea `pending` la pasa a `in_progress`.
- Mover una tarea con registros a una empresa con otra moneda → 409 `currency_mismatch`.
- Una tarea `cancelled` no admite nuevos registros y sus registros se excluyen de dashboard y reportes.
- **Tarifa**: `hourly_rate = null` → hereda la de la empresa en el momento de crear cada registro. Cambiar la tarifa propia no re-tarifica registros existentes salvo que se pida explícitamente (`apply_rate_to_entries`).
- **Crear con registro inicial**: el formulario "Registrar actividad" puede incluir fecha, inicio y fin; tarea y registro se crean en una sola transacción.
- Eliminar una tarea borra sus registros (confirmación en UI).

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-TASK-01 | Crear con empresa propia → 201 con estado `pending` y `effective_hourly_rate` = tarifa de la empresa |
| AC-TASK-02 | Crear con empresa ajena → 404 |
| AC-TASK-03 | Crear con `initial_entry` crea ambos; si el registro es inválido no se crea la tarea |
| AC-TASK-04 | `PATCH status=delivered` fija `delivered_at`; volver a `in_progress` lo limpia |
| AC-TASK-05 | `tracked_seconds` y `amount` son la suma de registros terminados y facturables |
| AC-TASK-06 | Cambiar `hourly_rate` sin `apply_rate_to_entries` no cambia el importe existente; con él, sí |
| AC-TASK-07 | Filtrar por empresa, por varios estados y por texto |
| AC-TASK-08 | Eliminar → 204 y sus registros desaparecen |
| AC-TASK-09 | Registrar tiempo en tarea cancelada → 422 `task_cancelled` |
| AC-TASK-10 | (E2E) Registrar una actividad con horas desde la UI y ver duración e importe calculados |
