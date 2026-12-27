# F1-14 · Prioridad, orden manual y estados con color en las actividades

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-14 — Prioridad de las tareas y orden manual, con los cambios de estados y filtro que pidió el usuario
- **Issue:** #22
- **Rama:** feat/task-priority-order
- **Spec viva:** docs/specifications/tasks.spec.md (AC-TASK-11…16)

## 1. Spec

### Contexto
La lista de Actividades se ordena hoy por última modificación: lo importante se pierde y no hay forma
de fijar un orden propio. Esta unidad agrega la prioridad (alta, media, baja), ordena la lista por ella
y permite mover actividades a mano. También da color a los estados, cambia el texto «Completada» por
«En aprobación» y convierte el filtro de estado en un desplegable de una sola opción.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| Pedido del usuario (2026-12-26) | Colores de prioridad y de estado, «En aprobación» solo como texto, orden manual, filtro de un solo estado; diseño en Figma antes del código |
| Decisión del usuario (2026-12-26) | «Lo movido se queda» |
| roadmap F1-14 | Orden alta, media, baja; además se reordena a mano sin importar la prioridad, por ejemplo subir una baja al primer lugar |
| tasks.spec.md · Comportamiento, AC-TASK-01, 04 y 07 | Estados y transiciones; estado inicial; la API filtra por varios estados |
| RF-C2, RF-C3; US-09 | Los cinco estados y su cambio rápido |
| ADR-008 | Un solo ciclo de vida con cinco valores y cualquier transición |
| dashboard.spec.md; reports.spec.md | El tablero cuenta por estado; Reportes muestra el estado de cada actividad |
| settings.spec.md · Tus datos, AC-SET-09 | Un CSV por tabla, con encabezados en español |
| api-contracts.md · Errores y `/tasks` | 401 `not_authenticated`, 404 `not_found`, 422 `validation_error`; hoy, orden `updated_at` desc |
| 01-direccion-creativa.md §4.1 | Solar, solo para lo vivo; colores de pegatina, solo para empresas; estados en tinta, sin color |
| PRODUCT.md · Accessibility | WCAG 2.2 AA y uso completo por teclado |
| CLAUDE.md · Producción; deployment.md §0.5 | Migración aditiva y API compatible hacia atrás |

**Contradicciones ya resueltas por el usuario:**
- La dirección creativa §4.1 dice que los estados van «en tinta, no color». Manda el pedido: llevan color.
- RF-C2, PRODUCT.md, la dirección creativa §4.5 y US-09 dicen «Completada». Manda «En aprobación».

### Alcance
Cambios en `tasks.spec.md`:
- **Agregados:** «Prioridad y orden», «Color y texto», «Filtro de estado» y AC-TASK-11 a 16.
- **Modificado:** el texto visible de `completed` en «Estados».
- AC-TASK-01 a 10 no cambian. AC-TASK-07 sigue vigente en la API; la pantalla envía un solo estado.

Requisitos:
- R1. Cuando se crea o edita una actividad, el sistema debe permitir elegir prioridad alta, media o baja; si no se elige, es media. (roadmap F1-14)
- R2. Cuando nadie ha movido nada, la lista debe ir por prioridad. Una actividad nueva entra al final de su grupo y, si cambia de prioridad, se reubica en el grupo nuevo. (decisión del usuario)
- R3. Cuando se mueve una actividad, debe conservar su lugar sin importar su prioridad. Desde cualquier página debe poder llevarse al primer lugar. (decisión del usuario; roadmap F1-14)
- R4. Cuando se reordena, debe poder hacerse con ratón, táctil y teclado, y sin arrastrar. (PRODUCT.md · Accessibility)
- R5. Cada cuenta debe ver y mover solo sus actividades. (AC-TASK-02; api-contracts.md · Errores)
- R6. Cada prioridad y cada estado deben distinguirse por color y además por texto y forma. (pedido del usuario; PRODUCT.md · Accessibility)
- R7. `completed` debe verse como «En aprobación» en toda la interfaz y en la descarga de datos, sin cambiar su valor ni sus transiciones. (pedido del usuario; ADR-008)
- R8. El filtro de estado debe ser un desplegable de una sola opción, con «Todos los estados». (pedido del usuario)
- R9. Los enlaces del tablero a `/app/activities?status=<estado>` deben seguir funcionando. (dashboard.spec.md; deployment.md §0.5.2)

### Escenarios
| # | Dado | Cuando | Entonces |
|---|---|---|---|
| E1 | Lista A (alta), M (media), B (baja), sin mover | Se crea otra media, M2 | A, M, M2, B (R2) |
| E2 | E1 | B se mueve al principio | B, A, M, M2, también tras recargar (R3) |
| E3 | E2 | Se crea otra alta, A2 | B, A, A2, M, M2: B sigue primera (R2, R3) |
| E4 | E3 | M2 pasa a alta | B, A, A2, M2, M (R2) |
| E5 | E3 | B pasa a media | A, A2, M, M2, B: deja de contar como movida (R2) |
| E6 | Orden X1, Y1, X2, Y2, con X y Y de empresas distintas | Se filtra por la empresa X y X2 se sube | X2, X1, Y1, Y2: lo oculto conserva su orden (R3, D2) |
| E7 | 60 actividades abiertas, página 2 | La primera de la página se sube un puesto | Pasa a ser la última de la página 1 y se anuncia su posición (R3, R4) |
| E8 | Una actividad de otra cuenta, o que ya no existe | Se intenta mover, o mover otra junto a ella | 404 `not_found`; el orden no cambia (R5) |
| E9 | Sin sesión | Se intenta mover | 401 `not_authenticated` (R5) |
| E10 | `priority=urgente` | Se crea o edita | 422 `validation_error`; no se guarda nada (R1) |
| E11 | Una actividad | Se pide moverla junto a sí misma | 422 `validation_error`; el orden no cambia (R3) |
| E12 | Se suelta una actividad y falla la red | Llega el error | Vuelve a su lugar y sale un aviso (R3) |
| E13 | Una actividad `completed` | Se ve en la lista, el tablero o Reportes | Dice «En aprobación»; la API sigue devolviendo `completed` (R7) |
| E14 | Enlace guardado con `?status=pending&status=completed` | Se abre | Filtra por el primero, «Pendiente» (R8, R9) |

### Fuera de alcance
- **Conectar «En aprobación» con el envío a la empresa (F1-21):** son independientes, por decisión del usuario.
- **Cambiar valores, transiciones o marcas de tiempo de los estados:** solo cambia el texto.
- **Retirar de la API el filtro por varios estados:** se conserva (AC-TASK-07).
- **Filtrar por prioridad, elegir otros criterios de orden o un botón para restablecer el orden:** no se pidió. Sin unidad.
- **Mover varias a la vez, o arrastrar de una página a otra:** para cruzar páginas están las acciones sin arrastre. Sin unidad.
- **Mostrar la prioridad en Reportes, PDF, enlace temporal, calendario o tablero:** sin unidad.
- **Cambiar «En progreso» por «En curso» en la descarga de datos:** diferencia anterior a esta unidad. Sin unidad.
- **Color e iconos en la lista abierta del selector de estado de cada fila:** por ahora es la lista del sistema, solo con texto. Decidido por el usuario (2026-12-26); va en la siguiente unidad, junto con las otras dos diferencias con Figma (botones de móvil y columna «Fecha límite» por debajo de 1280 px).

### Decidido por el usuario
- Reordenar a mano, con el modelo «Lo movido se queda».
- «Completada» pasa a «En aprobación» solo como texto; no se conecta con F1-21.
- El filtro es un desplegable de una sola opción, con «Todos los estados».
- Entregadas y canceladas van al final de la lista, sin moverse a mano (D1). Se puede reordenar con filtros activos (D2).
- Hay un solo orden por cuenta, no uno por empresa. Se aplica también al detalle de empresa y a los selectores de actividad (cronómetro, registrar horas y calendario), que hoy agrupan por empresa y ordenan por título. Los grupos por empresa se conservan. (confirmado en el GATE 1)

### Supuestos
Presentados al usuario, sin objeción:
- S1. Las actividades existentes quedan en prioridad media.
- S2. El texto nuevo también va en la descarga de datos.

Aprobados con el plan en el GATE 1 (2026-12-26):
- S3. Las existentes conservan entre sí el orden que tienen hoy: al publicar, ninguna cambia de sitio por la prioridad.
- S5. `actividades.csv` agrega al final la columna «Prioridad» (Alta, Media, Baja), como se hizo con los recordatorios en `perfil.csv`.
- S6. Las actividades creadas desde el cronómetro o al convertir un bloque del calendario quedan en media, sin preguntar.
- S7. La prioridad se elige al crear y editar, y se ve en la lista y en el detalle. No se cambia desde la fila.
- S8. En `actividades.csv`, el encabezado de la fecha «Completada» también pasa a «En aprobación».

### Decisiones abiertas
- D1. En «Todos los estados», ¿dónde van las actividades entregadas y canceladas? Sin una regla, el trabajo nuevo entra debajo de lo ya terminado de su misma prioridad y, con más de 50, puede quedar en la página 2.
  — opciones: a) al final de la lista, sin control para moverlas; si se reabren, vuelven a su lugar. b) mezcladas con las demás, según su prioridad o el lugar que les dieron a mano.
  — **Recomendación:** a. Deja arriba lo que falta por hacer, que es el objetivo de F1-14. «En aprobación» sigue entre las abiertas.
  — **Respuesta:** a (usuario, 2026-12-26)
- D2. ¿Se puede reordenar con un filtro o una búsqueda activos?
  — opciones: a) sí: la actividad queda justo al lado de la que se ve junto a ella, y las ocultas conservan su orden. b) no: el control se deshabilita y se explica que hay que quitar los filtros.
  — **Recomendación:** a. Filtrar por empresa y ordenar lo de ese cliente es un uso natural. A cambio, el movimiento también cambia el lugar en la lista completa.
  — **Respuesta:** a (usuario, 2026-12-26)

### Restricciones técnicas
- Diseño en Figma aprobado antes del código. (usuario; CLAUDE.md)
- Migración `0008`, aditiva y en un solo paso. Si rellena datos, es riesgosa: hay que avisar y proponer la copia `backup` antes de publicar. (perfil · Producción 1 y 2)
- El frontend se publica antes que el backend, y este rechaza los campos que no conoce. En esos minutos la pantalla debe funcionar con actividades sin `priority`, y crear o editar sin tocar la prioridad no debe fallar. (deployment.md §0.5.2)
- El frontend anterior debe seguir funcionando con el backend nuevo: `priority` es opcional al escribir. (deployment.md §0.5.2)
- Solar queda para lo vivo y el foco, y los colores de pegatina para las empresas: prioridad y estado no los usan. (01-direccion-creativa.md §4.1)
- WCAG 2.2 AA: texto 4,5:1, iconos y bordes necesarios 3:1, alternativa al arrastre y `prefers-reduced-motion`. (PRODUCT.md · Accessibility)
- El orden lo decide el backend, con consultas filtradas por cuenta. (ADR-001; security-architecture.md)
- Una dependencia nueva para arrastrar necesitaría la aprobación del usuario. (contrato común, F)

### Criterios del cambio (copia textual de la spec viva)
- AC-TASK-11. Cuando se crea o edita una actividad con `priority` `high`, `medium` o `low`, entonces la respuesta, la lista y el detalle devuelven ese valor; si se crea sin `priority`, también desde el cronómetro o al convertir un bloque planificado, queda en `medium`; otro valor → 422 `validation_error` y no se guarda nada
- AC-TASK-12. Cuando se pide la lista sin haber movido nada, entonces sale por prioridad alta, media y baja; una actividad nueva entra al final de su grupo; al cambiar de prioridad pasa al final del grupo nuevo; las movidas a mano conservan su lugar; editar otro campo o registrar horas no cambia el orden; las entregadas y canceladas van después de todas las demás; y tras la migración las actividades existentes quedan en `medium` y conservan entre sí el orden que tenían
- AC-TASK-13. Cuando se mueve una actividad junto a otra, entonces queda justo a su lado y las demás conservan su orden relativo, incluidas las que oculta un filtro o están en otra página, y el orden se mantiene al volver a pedir la lista; mover no cambia su prioridad, estado, horas ni importe; si cualquiera de las dos es ajena o no existe → 404 `not_found`; si son la misma, o alguna está entregada o cancelada → 422 `validation_error`; sin sesión → 401 `not_authenticated`; en ningún error cambia el orden
- AC-TASK-14. (E2E) Cuando se reordena la lista, entonces se puede arrastrar con ratón y con el dedo desde un control de al menos 44 × 44 px en táctil que no impide desplazar la página, y también subir un puesto, bajar un puesto o mover al principio sin arrastrar, solo con teclado o con toques, incluso si el destino está en otra página; el foco se queda en la actividad movida o, si salió de la página, en la lista; un lector de pantalla recibe la posición nueva; el orden sigue igual al recargar; y si falla el guardado, la actividad vuelve a su lugar y sale un aviso
- AC-TASK-15. Cuando se muestra una prioridad o un estado, entonces cada una de las tres prioridades y cada uno de los cinco estados tiene un color propio, acompañado siempre de su texto y de un icono, con los mismos colores de estado en Actividades, detalle, tablero y Reportes, y axe no encuentra fallos WCAG 2.2 AA; `completed` se lee «En aprobación» en todas las pantallas y en `actividades.csv`, y «Completada» ya no aparece; la API sigue usando `completed`
- AC-TASK-16. (E2E) Cuando se filtra por estado en Actividades, entonces un desplegable ofrece «Todos los estados» y los cinco estados, y solo permite elegir uno; elegirlo actualiza la lista y la dirección y vuelve a la primera página; el enlace del tablero `/app/activities?status=<estado>` abre con ese estado elegido; una dirección con varios estados usa el primero válido; y «Limpiar filtros» vuelve a «Todos los estados»

## 2. Diseño

### Diseño visual
- **Aprobado:** 2026-12-26
- **Figma:** [15 · Prioridad, orden y estados](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D/?node-id=158-2629), `fileKey` `LgsfKmELcmEVc6WxqhLR9D`, página `158:2629`.
- **Tamaños:** 1280, 768 y 375. Tablero y Reportes, a 1440, sobre sus pantallas existentes.

| Pantalla | Estado y nodo | AC-TASK |
|---|---|---|
| Lámina | colores, contraste, daltonismo `163:14355` | 15 |
| Actividades, 1280 | reposo `159:3271` · filtro abierto `159:4576` · filtrada `159:5923` · sin resultados `159:6757` · carga `160:14688` | 12, 15, 16 |
| Reordenar, 1280 | foco `159:7481` · arrastrando `159:8260` · menú `159:9105` · guardando `159:9911` · error `159:10690` · pasó a otra página `160:13897` | 14 |
| Móvil, 375 | reposo `160:8280` · filtro `160:8781` · arrastrando `160:8956` · menú `160:9337` · error `160:9693` | 14–16 |
| Tableta, 768 | reposo `163:13267` | 15 |
| Crear y editar | cerrado `160:10413` · prioridad abierta `160:10669` · 375 `160:13829` | 11 |
| Detalle | `160:10956` | 11, 15 |
| Tablero · Reportes | `160:11266` · `160:11866` | 15 |

El error al cargar la lista no cambia.

**Tokens nuevos** (`--color-status-*`, `--color-priority-*`)

| | Texto e icono | Borde y barra | Fondo | Texto/fondo |
|---|---|---|---|---|
| Pendiente | `#7A5200` | `#A87400` | `#FFF3CF` | 6,25 |
| En curso | `#1B5FD9` | `#4A80EC` | `#E4EDFF` | 4,85 |
| En aprobación | `#5A1E9E` | `#7E3FC4` | `#EFE4FC` | 8,12 |
| Entregada | `#0B7A55` | `#2A9670` | `#D6F5E7` | 4,60 |
| Cancelada | `#636574` | `#80818F` | `#F1F2F6` | 5,15 |
| Alta · Media · Baja | `#9E0B42` · `#086779` · `#5A6D90` | — | — | 8,14 · 6,51 · 5,22 (blanco) |

- **Reutilizado:** raíl, dock, botones, campos, planetas, elemento de menú, estado vacío, fases lunares.
- **Nuevo:** `Estado · color` `158:2736`, `Prioridad` `158:2773`, `Mover` `158:2819`, fila `159:2903`, tarjeta `159:3061`, `Filtro de estado` `159:3247`, menú `159:3157` (primera de la lista: `159:3186`), avisos `159:3270`.

| Decisión | Descartado | Por qué |
|---|---|---|
| Estado en cápsula; prioridad sin ella, con tres barras | Dos cápsulas; flechas; semáforo | No se confunden en la fila; las flechas parecen «mover» y el ámbar ya es Pendiente |
| Un control: arrastrar mueve, pulsar abre el menú | Asa y botón «…» aparte | Una sola parada de tabulación |
| Destino: línea de tinta; origen: hueco punteado | Línea Solar | Solar es para lo vivo y el foco |
| Separador «Entregadas y canceladas», sin control | Control deshabilitado | Explica por qué no se mueven |
| Tarjetas hasta 1023 px | Tabla desde 768 | Con la prioridad, la tabla no cabe |
| Estado y Prioridad juntos; Empresa a todo el ancho | Botones segmentados | La opción activa, en tinta, taparía el color |
| `<select>` de la casa, con icono | Lista propia | Teclado y móvil resueltos. La lista abierta con iconos es la meta: si el navegador no la admite, sale la del sistema, solo con texto |

**Movimiento**
- Menú: 160 ms al abrir y 120 al cerrar, desde el control.
- La fila levantada sigue el puntero sin retraso; las demás se acomodan en 200 ms (`transform`); al fallar, vuelve en 250 ms.
- Espera orbital solo pasados 400 ms.
- Movimiento reducido: sin desplazamientos; solo opacidad.

**Accesibilidad**
- Bordes: 3,17:1 o más. Con daltonismo el color no basta: distinguen forma y texto.
- Foco: anillo Solar de 2 px (3,1:1 sobre blanco). «Mover «título»» va primero en la fila; luego estado, título y cronómetro.
- Táctil: control, estado, opciones y cierre de 44 px. Solo el control bloquea el desplazamiento.
- Tras mover, el foco sigue en el control y se anuncia «Puesto 3 de 55». Si sale de la página, el foco va a la lista y sale el aviso.
- Iconos decorativos (`aria-hidden`); en la tabla, la prioridad se lee «Prioridad alta».

### Decisiones
| Decisión | Elegida | Alternativa descartada | Por qué |
|---|---|---|---|
| Orden | `position` entera por cuenta y `moved`; insertar suma 1 a las siguientes | Decimales entre vecinas | Sin límite de precisión |
| Entregadas y canceladas | Conservan `position`; la consulta las pone al final | Moverlas al cerrar | Al reabrir vuelven a su lugar. Cuentan en «Final del grupo» |
| Concurrencia | Bloquear la fila de `users` antes de leer | Restricción única | Los cambios de orden van en serie. Empates: `created_at`, `id` |
| Mover | Indicar la vecina y el lado | Número de puesto | El puesto cambia con filtros y páginas; la vecina no |
| Vecina de otra página, o primera | `GET /tasks`, mismos filtros, `limit=1` y su `offset` | Parámetros nuevos | La API ya lo da |
| Arrastre | Pointer Events propios | dnd-kit | Lista vertical simple; el teclado usa el menú |
| Guardado | La fila queda donde se soltó hasta recibir la lista nueva | Caché optimista | Nada que deshacer si falla |
| Menú | Un `popover` nativo compartido, con botones | `role="menu"` propio | El navegador da Esc, foco y cierre |
| Lista con color | `appearance: base-select` dentro de `@supports` | Lista propia | Chrome y Edge 135+, Safari 27+. Firefox: solo texto (degradación aprobada); cerrado, el control siempre cumple AC-TASK-15 |
| Selectores de actividad | `TaskSelect` deja de ordenar por título; sigue agrupando por empresa | Dejarlo | Taparía el orden de la API |

### Archivos por área
| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| Migración | `backend/alembic/versions/0008_task_priority_order.py` | crear | 11, 12 |
| `modules/tasks` | `models.py`, `schemas.py`, `rules.py`, `service.py`, `router.py` | modificar | 11–13 |
| Otros módulos | `time_entries/service.py`, `planning/service.py` (colocar lo que crean) | modificar | 11, 12 |
| | `users/export.py` | modificar | 15 |
| `app/api` | `types.ts`, `hooks.ts` | modificar | 11, 14 |
| `app/lib` | `format.ts` | modificar | 11, 15 |
| Estilos y `app/ui` | `global.css`, `misc.tsx`, `Field.tsx` | modificar | 15 |
| `features/activities` | `reorder.ts` (cálculo puro), `MoveControl.tsx` (arrastre y menú) | crear | 14 |
| | `ActivitiesPage.tsx` | modificar | 14–16 |
| `features/tasks` | `TaskDialog`, `TaskDetail`, `StatusSelect`, `TaskSelect` | modificar | 11, 12, 15 |
| `features/dashboard` | `DashboardPage.tsx` (barra) | modificar | 15 |

### Interfaces
**Modelo:** `priority String(8)`, `moved bool`, `position int | None`. `CLOSED_STATUSES = ("delivered", "cancelled")`.

**`rules.py`** (sin `commit`, filtrado por `user_id`):
- `lock_order(db, user)`: `with_for_update(key_share=True)`; coloca una a una, con `flush`, las filas sin `position`. Se llama primero, **antes** de cargar la actividad.
- `place_in_group(db, user, task)`: `moved=False`; primer valor no nulo de: máx. no movida de igual prioridad + 1; mín. no movida de prioridad menor; máx. de prioridad igual o mayor + 1; 1. Excluye a la propia.
- `insert_at(db, user, task, position)`: suma 1 desde esa posición, salvo a ella (`id IS DISTINCT FROM`), con `updated_at=Task.updated_at` y `synchronize_session=False`.

**Orden:** cerradas al final, `position` (nulas al final), `created_at`, `id`.

**API:**
- `priority: "high"|"medium"|"low"`, opcional al escribir; sale en `Task`, no en `TaskRef`.
- `POST /tasks/{task_id}/move` `{target_id, side: "before"|"after"}` → `204`; 401; 404 `not_found`; después, 422 `validation_error`.

**Frontend:**
- `priority?: TaskPriority`. Si falta (backend anterior), se ocultan prioridad y control. `TaskDialog` la envía solo si difiere de `task?.priority ?? 'medium'`.
- `useMoveTask()`: espera la recarga de `['tasks']`; si falla, recarga solo con 4xx.
- `dropTarget(ids, from, to)`: al subir, `before` de la que ocupa el destino; al bajar, `after`.
- Puesto = `offset` + índice + 1, en una región `role="status"`; si sale de la página, foco en la lista y aviso.
- No se mueve mientras guarda o con `isPlaceholderData`. «Bajar» no cruza a las cerradas.
- Arrastre: umbral de 5 px, `setPointerCapture`, `touch-action: none` en el control, desplazamiento en los bordes; lo cancelan Esc, `pointercancel` o un cambio de la lista. Después anula el clic. `useLayoutEffect` quita los `transform` al llegar el orden nuevo.

**Usos de la lista:**
| Uso | Cambio |
|---|---|
| Actividades | Abiertas, separador y cerradas; tabla desde `lg`; filtro con el primer `status` válido |
| `StatusSelect` | Entre abiertas, igual que hoy. Al cerrar o reabrir, también recarga `['tasks']` |
| Detalle de empresa, registrar horas | Cerradas al final |
| Cronómetro, calendario | Al cerrar sale; al reabrir vuelve a su lugar |

**Tokens:** `--color-status-{pending,progress,approval,delivered,cancelled}` (más `-edge` y `-soft`) y `--color-priority-{high,medium,low}`. `STATUS_TONE`, en `misc.tsx`, reemplaza a `tone`, `pillTone` y `statusBar` y colorea `PhaseGlyph`.

### Migración
`0008`, aditiva en un paso:
1. `priority` NOT NULL, `server_default 'medium'`, con `ck_tasks_priority`; `moved` NOT NULL, `server_default false`; `position` entera y nula.
2. `UPDATE` en SQL: `row_number()` por cuenta, según `updated_at DESC, id`. No toca `updated_at`.

`downgrade` quita las columnas. **Es riesgosa** (rellena todas las filas): exige la copia `backup` antes de publicar.

Lo que inserte el backend anterior queda en `medium` y sin posición: sale tras las abiertas y se coloca en el siguiente cambio.

### Dependencias nuevas
Ninguna.

### Estrategia de pruebas
| Criterio | Prueba (archivo) | Qué afirma | Tipo |
|---|---|---|---|
| AC-TASK-11 | `test_tasks.py`, `test_timer.py`, `test_planning.py` | Valor en respuesta, lista y detalle; `medium` por defecto en las tres vías; 422 sin guardar | integración |
| AC-TASK-12 | `test_tasks.py` | E1, E3–E5; las cuatro reglas; cerrar y reabrir; editar u horas no reordena; fila sin posición; creaciones simultáneas | integración |
| | `test_migration_0008.py` | Orden y `updated_at` intactos; vuelve a `head` en `finally` | integración |
| AC-TASK-13 | `test_tasks.py` | E2, E6, E7, E11; cerrada → 422; movimientos simultáneos; orden intacto tras error | integración |
| | `test_security.py` | 401; 404 con cualquiera de las dos ajena | integración |
| AC-TASK-14 | `reorder.test.ts` | Vecina y lado al subir y bajar | Vitest |
| | `e2e/tasks.spec.ts` | Ratón, táctil (CDP), teclado, cruce de página, foco, anuncio, recarga, fallo de red | E2E |
| AC-TASK-15 | `format.test.ts`, `test_account.py` | «En aprobación»; CSV con «Prioridad» al final | Vitest, integración |
| | `e2e/a11y.spec.ts` | Todos los estados y prioridades, con menú y detalle abiertos | E2E |
| AC-TASK-16 | `e2e/tasks.spec.ts` | Opciones, dirección, página 1, enlace del tablero, varios estados, limpiar | E2E |
| R1, despliegue | `TaskDialog.test.tsx` | Sin tocar la prioridad, no se envía | Vitest |

**Existentes que se rompen:** ninguna encontrada (sin ejecutar).

### ADR candidatos
ADR-019 (propuesto): orden manual con `position` entera, marca `moved` y bloqueo por cuenta.

### Conceptos que se aprenden
- Migración aditiva, pero riesgosa por rellenar datos.
- Mover «junto a otra» frente a un número de puesto.
- Bloqueo de fila.
- Mejora progresiva.

## 3. Tareas
- [x] T1. [tester] Pruebas en rojo: backend (`test_tasks.py`, `test_timer.py`, `test_planning.py`, `test_migration_0008.py`, `test_security.py`, `test_account.py`), Vitest (`reorder.test.ts`, `format.test.ts`, `TaskDialog.test.tsx`) y E2E (`tasks.spec.ts`, `a11y.spec.ts`) → AC-TASK-11 a 16
- [x] T2. [desarrollador] Migración `0008` y `tasks/models.py` (migraciones) → AC-TASK-11, 12
- [x] T3. [desarrollador] `tasks/rules.py`, `schemas.py`, `service.py`: colocar, ordenar y editar prioridad; `time_entries/service.py` y `planning/service.py` (servicios) → AC-TASK-11, 12
- [x] T4. [desarrollador] Mover: `tasks/schemas.py`, `service.py`, `router.py` (`modules/tasks`) → AC-TASK-13
- [x] T5. [desarrollador] `users/export.py` (`modules/users`) → AC-TASK-15
- [x] T6. [desarrollador] Tokens, textos y tonos: `global.css`, `format.ts`, `misc.tsx`, `Field.tsx`, `StatusSelect.tsx`, `DashboardPage.tsx` (estilos y `ui`) → AC-TASK-15
- [x] T7. [desarrollador] Prioridad: `types.ts`, `hooks.ts`, `TaskDialog.tsx`, `TaskDetail.tsx`; `TaskSelect.tsx` sin orden alfabético (`features/tasks`) → AC-TASK-11, 12, 15
- [x] T8. [desarrollador] `ActivitiesPage.tsx`: filtro, prioridad, separador, tarjetas hasta 1023 px; recarga de `StatusSelect.tsx` al cerrar o reabrir (`features/activities`, `features/tasks`) → AC-TASK-12, 15, 16
- [x] T9. [desarrollador] `reorder.ts`, `MoveControl.tsx`, `useMoveTask` en `hooks.ts` y su uso en `ActivitiesPage.tsx` (`features/activities`) → AC-TASK-14

## 4. Cierre

**ADR:** ADR-019 (orden manual con `position` entera, marca `moved` y bloqueo por cuenta).

**Desvíos del diseño.** Los tres los dejó el usuario para la siguiente tarea (F1-22):
- El selector de estado de cada fila abre la lista del sistema, sin color ni iconos.
- En móvil, «Registrar horas» queda como botón redondo con icono junto a «+» (Figma solo muestra «+»).
- La columna «Fecha límite» sigue oculta por debajo de 1280 px.

**Riesgos abiertos:**
- En Firefox, axe no da resultado en 4 pruebas de accesibilidad: el navegador se cierra durante el análisis. Las pruebas de actividades sí pasan.
- Durante los minutos del despliegue (frontend nuevo, backend anterior), elegir prioridad alta o baja al crear da 422.
- El detalle de empresa cuenta las entregadas solo entre las primeras 30 actividades.
- Ninguna prueba cubre `lock_order` en el cronómetro, al convertir un bloque del calendario ni al editar la prioridad.
- Al publicar: la migración `0008` rellena datos; lanzar `backup` antes.

**Verificación:** PASS con advertencias (2026-12-26), segunda pasada.
- Pruebas: backend 417 pasan; Vitest 189 pasan; E2E con axe 64 pasan (`chromium` e `iphone`); la prueba táctil pasa 10 de 10 con un solo worker; ruff, formato, mypy, `astro check`, prettier, compilación e ida y vuelta de la migración correctos.
- Criterios: AC-TASK-11 a 16 ✅.
- La primera pasada falló por el gesto simulado de la prueba táctil, no por la app; ya está corregido.
- Advertencias: al arrastrar, la línea de destino se dibuja por encima de la actividad levantada cuando coinciden; y ninguna prueba cubre `lock_order` en los tres casos de arriba.

**Corrección tras probar en teléfonos reales (2026-12-27):** el arrastre con el dedo funcionaba en Android, pero no en iPhone. El control ahora también cancela `touchmove`, además de usar `touch-action: none`. El usuario lo confirmó en su iPhone. Prueba en `e2e/iphone.spec.ts`; E2E 65 pasan. Las pruebas de actividades pasan también en Firefox y en WebKit de escritorio (antes de esta corrección).

**Pendiente, ajeno a esta unidad:** en el tablero, «Horas por día» sale sin barras a 1280 px con el período de un mes, porque la separación entre los 31 días ocupa todo el ancho. Ese código no cambia en esta rama.
