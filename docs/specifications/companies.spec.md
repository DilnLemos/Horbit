# Spec — Empresas

**Estado:** En implementación · **Requisitos:** RF-B1…B6 · **Dependencias:** auth · **Dueño:** Backend + Frontend

## Comportamiento

- Una empresa es un espacio de trabajo independiente del usuario: sus actividades y registros nunca se mezclan con los de otra.
- Campos: nombre (obligatorio, único por usuario sin distinguir mayúsculas), identificación (NIT) opcional, correo opcional, descripción, tarifa por hora predeterminada (≥ 0, hereda la del usuario si no se indica), moneda (hereda la del usuario), color (asignado automáticamente de la paleta, editable), estado (`active`/`archived`), fecha de creación.
- **Archivar**: la empresa desaparece de listas y selectores por defecto, conserva todo su historial y sigue disponible en reportes. No admite nuevas actividades, registros ni cronómetros. Se puede **reactivar**.
- **Eliminar**: borra la empresa con sus actividades y registros. La UI exige escribir el nombre; la API exige `?confirm=<nombre>`.
- **Detalle**: muestra actividades, registros y el resumen económico (reporte) del período elegido (mes actual por defecto).
- Cambiar la tarifa predeterminada **no** modifica registros existentes (ADR-006); solo afecta a registros futuros de tareas sin tarifa propia.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-COMP-01 | Crear con solo nombre usa la tarifa y moneda por defecto del usuario y asigna un color |
| AC-COMP-02 | Nombre duplicado (sin distinguir mayúsculas) para el mismo usuario → 409; otro usuario sí puede usarlo |
| AC-COMP-03 | Editar actualiza campos y `updated_at` |
| AC-COMP-04 | Archivar cambia estado y la excluye de `GET /companies` por defecto; `?status=archived` la incluye; restaurar la reactiva |
| AC-COMP-05 | No se pueden crear tareas, registros ni cronómetros en una empresa archivada (422 `company_archived`) |
| AC-COMP-06 | Eliminar sin `confirm` correcto → 422; con él → 204 y sus tareas/registros desaparecen |
| AC-COMP-07 | Otro usuario recibe 404 al leer, editar, archivar o eliminar la empresa |
| AC-COMP-08 | Cambiar la tarifa de la empresa no cambia el importe de registros existentes |
| AC-COMP-09 | `stats` del listado refleja tareas, abiertas, segundos e importe del mes actual |
| AC-COMP-10 | (E2E) Crear una empresa desde la UI y verla en la lista tras recargar |
| AC-COMP-11 | Cambiar la moneda de una empresa con registros → 409 `currency_locked` (los importes se derivan de la moneda; cambiarla reexpresaría el histórico). Sin registros sí se permite |
