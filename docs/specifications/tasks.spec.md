# Spec — Actividades (tareas)

**Estado:** En implementación · **Requisitos:** RF-C1…C5 · **Dependencias:** companies, time-tracking · **Dueño:** Backend + Frontend

## Comportamiento

- Una actividad pertenece a una empresa del usuario. Campos: título (1–200), descripción (≤ 5000), estado, tarifa propia opcional, fecha prevista opcional.
- **Datos calculados** (backend): duración total (`tracked_seconds`), importe total (`amount`), número de registros, primer inicio y último fin, si tiene cronómetro activo, tarifa efectiva.
- La **duración total** es la suma de los registros **terminados y facturables**; el **importe total** es la suma de sus importes redondeados. Los registros no facturables se muestran pero no suman importe ni horas facturables.
- **Estados** (ADR-008): `pending` (Pendiente), `in_progress` (En curso), `completed` (En aprobación), `delivered` (Entregada), `cancelled` (Cancelada). Cualquier transición es válida; `completed_at`/`delivered_at` se fijan al entrar en el estado y se limpian al volver a uno anterior.
- Iniciar un cronómetro o registrar horas en una tarea `pending` la pasa a `in_progress`.
- Mover una tarea con registros a una empresa con otra moneda → 409 `currency_mismatch`.
- Una tarea `cancelled` no admite nuevos registros y sus registros se excluyen de dashboard y reportes.
- **Tarifa**: `hourly_rate = null` → hereda la de la empresa en el momento de crear cada registro. Cambiar la tarifa propia no re-tarifica registros existentes salvo que se pida explícitamente (`apply_rate_to_entries`).
- **Crear con registro inicial**: el formulario "Registrar actividad" puede incluir fecha, inicio y fin; tarea y registro se crean en una sola transacción.
- Eliminar una tarea borra sus registros (confirmación en UI).

### Prioridad y orden (F1-14)

- **Prioridad:** `high` (Alta), `medium` (Media, por defecto) y `low` (Baja).
- **Un solo orden por cuenta.** Los filtros, la búsqueda y la paginación muestran partes de ese mismo orden.
- **Orden inicial:** alta, media y baja. Las que ya existían al publicar F1-14 quedan en `medium` y conservan entre sí el orden que tenían.
- **Lo movido se queda:** una actividad movida a mano conserva su lugar aunque sea de otra prioridad. Solo cuenta como movida la que se mueve, no las que se desplazan por ello.
- **Final del grupo:** es el lugar de una actividad nueva o que cambia de prioridad. Se usa la primera regla que se pueda aplicar:
  1. Detrás de la última no movida de su misma prioridad.
  2. Delante de la primera no movida de prioridad menor.
  3. Detrás de la última de prioridad igual o mayor, movida o no.
  4. Al principio de la lista.
- **Cambiar la prioridad** de una actividad movida la reubica así y deja de contar como movida. Guardar la misma prioridad no la mueve.
- **Mover** una actividad la deja justo al lado de otra. Las demás conservan su orden relativo, también las que no se ven. «Mover al principio» usa la primera de la lista que se está viendo, con sus filtros y contando todas las páginas.
- **Entregadas y canceladas:** van después de todas las demás, en ese mismo orden, y no se mueven a mano. Si se reabren, vuelven a su lugar.

### Color y texto (F1-14)

- Cada prioridad y cada estado tienen un color propio, siempre con su texto y un icono: el color nunca es la única señal.
- Los colores de estado son los mismos en todas las pantallas. No se usan Solar ni los colores de empresa.
- «En aprobación» es solo el texto de `completed`: no indica que las horas se hayan enviado a la empresa.

### Filtro de estado (F1-14)

- En la pantalla se elige un estado o «Todos los estados». La API sigue aceptando varios.

### Detalles de la pantalla (F1-22)

- La lista abierta del selector de estado de cada actividad muestra el color, el icono y el texto de cada estado.
- En móvil, la cabecera de Actividades muestra un solo botón «+», desde el que se crea una actividad o se registran horas.
- La columna «Fecha límite» se ve en toda la tabla, desde 1024 px.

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
| AC-TASK-11 | Cuando se crea o edita una actividad con `priority` `high`, `medium` o `low`, entonces la respuesta, la lista y el detalle devuelven ese valor; si se crea sin `priority`, también desde el cronómetro o al convertir un bloque planificado, queda en `medium`; otro valor → 422 `validation_error` y no se guarda nada |
| AC-TASK-12 | Cuando se pide la lista sin haber movido nada, entonces sale por prioridad alta, media y baja; una actividad nueva entra al final de su grupo; al cambiar de prioridad pasa al final del grupo nuevo; las movidas a mano conservan su lugar; editar otro campo o registrar horas no cambia el orden; las entregadas y canceladas van después de todas las demás; y tras la migración las actividades existentes quedan en `medium` y conservan entre sí el orden que tenían |
| AC-TASK-13 | Cuando se mueve una actividad junto a otra, entonces queda justo a su lado y las demás conservan su orden relativo, incluidas las que oculta un filtro o están en otra página, y el orden se mantiene al volver a pedir la lista; mover no cambia su prioridad, estado, horas ni importe; si cualquiera de las dos es ajena o no existe → 404 `not_found`; si son la misma, o alguna está entregada o cancelada → 422 `validation_error`; sin sesión → 401 `not_authenticated`; en ningún error cambia el orden |
| AC-TASK-14 | (E2E) Cuando se reordena la lista, entonces se puede arrastrar con ratón y con el dedo desde un control de al menos 44 × 44 px en táctil que no impide desplazar la página, y también subir un puesto, bajar un puesto o mover al principio sin arrastrar, solo con teclado o con toques, incluso si el destino está en otra página; el foco se queda en la actividad movida o, si salió de la página, en la lista; un lector de pantalla recibe la posición nueva; el orden sigue igual al recargar; y si falla el guardado, la actividad vuelve a su lugar y sale un aviso |
| AC-TASK-15 | Cuando se muestra una prioridad o un estado, entonces cada una de las tres prioridades y cada uno de los cinco estados tiene un color propio, acompañado siempre de su texto y de un icono, con los mismos colores de estado en Actividades, detalle, tablero y Reportes, y axe no encuentra fallos WCAG 2.2 AA; `completed` se lee «En aprobación» en todas las pantallas y en `actividades.csv`, y «Completada» ya no aparece; la API sigue usando `completed` |
| AC-TASK-16 | (E2E) Cuando se filtra por estado en Actividades, entonces un desplegable ofrece «Todos los estados» y los cinco estados, y solo permite elegir uno; elegirlo actualiza la lista y la dirección y vuelve a la primera página; el enlace del tablero `/app/activities?status=<estado>` abre con ese estado elegido; una dirección con varios estados usa el primero válido; y «Limpiar filtros» vuelve a «Todos los estados» |
| AC-TASK-17 | (E2E) Cuando se usa la pantalla Actividades, entonces el selector de estado de cada fila, de cada tarjeta y del detalle abre una lista con el color, el icono y el texto de los cinco estados, y elegir uno lo guarda; a 375 px la cabecera muestra un solo botón «+», desde el que se puede crear una actividad o registrar horas; y a 1024 y a 1279 px la tabla muestra la columna «Fecha límite» sin desplazamiento horizontal ni textos encimados |
