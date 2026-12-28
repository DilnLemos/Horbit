# F1-22 · Selectores, calendario y selector de hora con el diseño de Horbit

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-22 — Selectores, calendario y selector de hora con el diseño de Horbit (absorbe F1-13)
- **Issue:** #24
- **Rama:** feat/designed-pickers
- **Spec viva:** docs/specifications/controls.spec.md (AC-CTRL-01…04; área nueva), time-tracking.spec.md (AC-TIME-16), tasks.spec.md (AC-TASK-17)

## 1. Spec

### Contexto
Al registrar horas se despliegan juntas las actividades de todas las empresas, y es difícil encontrar la
correcta. Además, los desplegables, las fechas y las horas de la app abren las listas planas del
navegador, sin la identidad de Horbit. Esta unidad cambia todos esos controles, hace que la actividad se
elija por empresa y cierra los tres detalles de Actividades que quedaron de F1-14. El usuario la quiere
terminada antes de publicar.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| Pedido del usuario (2026-12-28) | Primero la empresa y después sus actividades; diseño propio en todos los desplegables, el calendario y la hora; revisar toda la app |
| roadmap F1-13 | Rediseñar la selección de tareas al asignar horas: más rápido y con menos errores |
| roadmap F1-22 y F1-14 · Cierre | Lista de estado con color e iconos, botones en móvil y columna «Fecha límite» de 1024 a 1280 px |
| tasks.spec.md | Orden de las actividades, cerradas al final; color con texto e icono (AC-TASK-15) |
| time-tracking.spec.md · Registro manual | Hora en la zona del usuario; cruce de medianoche; validaciones |
| calendar.spec.md | La actividad y la empresa de un bloque son opcionales; convertir exige una de las dos (AC-CAL-06) |
| companies.spec.md | Una empresa archivada sale de los selectores y sigue en reportes |
| settings.spec.md · Visualización | Formato de 24 h o 12 h, inicio de semana y zona horaria |
| ADR-003, ADR-007 | Calendario propio, sin dependencias pesadas; la zona del usuario define los días |
| 01-direccion-creativa.md · §4 | Solar solo para lo vivo, hoy y el foco; colores de pegatina solo para empresas |
| 02-movimiento.md · §3 | Menú: entra en 160 ms y sale en 120 ms desde su control; con movimiento reducido, solo `opacity` |
| PRODUCT.md · Accessibility y principio 4 | WCAG 2.2 AA, teclado; acciones frecuentes a un clic |
| ux-flows.md · Reglas transversales | Esc cierra y el foco vuelve al control; error junto a su campo |
| api-contracts.md | Fechas, horas, tope de 500 y códigos de error; no cambian |

**Precisiones sobre las fuentes:**
- F1-14 eligió el `<select>` de la casa y aceptó la lista del sistema donde el navegador no admite otra. El pedido del 2026-12-28 lo reemplaza: ya no se acepta en ningún navegador.
- En móvil, el diseño de F1-14 muestra solo «+», pero PRODUCT.md pide las acciones frecuentes a un clic. Lo resuelve D3.

### Alcance
Se crea `controls.spec.md` (AC-CTRL-01…04) y se agregan AC-TIME-16 y AC-TASK-17.

**Controles que cambian** (inventario comprobado con el código):
| Tipo | Dónde | Criterio |
|---|---|---|
| Actividad | Registrar horas y editar registro, iniciar cronómetro, planificar bloque, convertir bloque | AC-TIME-16, AC-CTRL-01 |
| Empresa | Filtro de Actividades, actividad nueva o editada, planificar bloque, convertir bloque, cronómetro, Reportes | AC-CTRL-01 |
| Estado | Filas, tarjetas y detalle de Actividades, su filtro, actividad nueva o editada | AC-CTRL-01, AC-TASK-17 |
| Prioridad | Actividad nueva o editada | AC-CTRL-01 |
| Período | Tablero y Reportes | AC-CTRL-01 |
| Moneda | Empresa nueva o editada | AC-CTRL-01 |
| Zona horaria | Configuración | AC-CTRL-01 |
| Administración | Rol y orden de usuarios, autor de la bitácora | AC-CTRL-01 |
| Fecha | Registrar horas, corregir la hora de fin, planificar bloque, actividad (límite y registro inicial), período personalizado | AC-CTRL-02 |
| Hora | Registrar horas, corregir la hora de fin, planificar bloque, actividad (registro inicial), correo diario en Configuración | AC-CTRL-03 |

El acceso, la página compartida del reporte y las páginas públicas no tienen desplegables, fechas ni horas.

Requisitos del cambio:
- R1. Cuando se elige una actividad, el sistema debe pedir primero la empresa y listar solo las suyas. (usuario; F1-13)
- R2. Cuando se cambia de empresa, el sistema debe quitar la actividad elegida, para no guardar horas en otra empresa. (F1-13; calendar.spec.md)
- R3. Cuando se edita algo ya guardado, el control debe mostrar su valor aunque ya no se ofrezca. (companies.spec.md; tasks.spec.md)
- R4. Todo desplegable debe abrir una lista de Horbit en cualquier navegador. (usuario)
- R5. El calendario debe usar el inicio de semana y la zona horaria del usuario. (usuario; settings.spec.md; ADR-007)
- R6. La hora no se debe elegir en una lista vertical de textos y se debe poder escribir a mano. (usuario; settings.spec.md)
- R7. Los valores guardados, los enlaces con filtros y lo que recibe la API no deben cambiar. (api-contracts.md)
- R8. Los controles deben funcionar con teclado, lector de pantalla, dedo, a 375 px y dentro de un diálogo. (PRODUCT.md; ux-flows.md; 02-movimiento.md)
- R9. Al elegir una actividad se deben ofrecer las 3 recientes, y las listas largas se deben poder buscar. (usuario, D1)
- R10. Al registrar horas debe haber «Ahora» y duraciones que completan el fin. (usuario, D2)
- R11. Actividades debe cerrar los tres detalles que quedaron de F1-14. (roadmap F1-22)

### Escenarios
| # | Dado | Cuando | Entonces | Referencia |
|---|---|---|---|---|
| E1 | Dos empresas, A y B, con actividades | Se registran horas y se elige A | Solo salen las de A; las entregadas, al final | Usuario; tasks.spec.md |
| E2 | E1, con una actividad de A elegida | Se cambia a B y se guarda | Actividad vacía: «Elige la actividad.» junto al campo; no se guarda | F1-13 |
| E3 | Registro de una actividad cancelada, de una empresa archivada | Se edita solo la nota | Empresa y actividad salen elegidas; solo viaja la nota | companies.spec.md |
| E4 | Registro en una empresa en COP | Se cambia a una actividad de una empresa en USD | 422 `currency_mismatch`, con el mensaje de hoy | api-contracts.md |
| E5 | Registro nuevo sobre otro que ya existe | Se guarda | 409 `time_overlap`: el diálogo sigue abierto con lo elegido | time-tracking.spec.md |
| E6 | Formato de 12 h | Se escribe 9:07 p. m. | Se muestra así y se guarda como 21:07 en la zona del usuario | settings.spec.md; ADR-007 |
| E7 | Inicio 22:00 | Se elige 02:00 como fin | «Termina el día siguiente.», como hoy | time-tracking.spec.md |
| E8 | Navegador en Madrid, usuario en Bogotá, 20:00 en Bogotá | Se abre el calendario | «Hoy» es el día de Bogotá | ADR-007 |
| E9 | Registro de cronómetro con segundos | Se edita sin tocar fecha ni horas | Conserva sus instantes exactos | time-tracking.spec.md |
| E10 | «Registrar horas» abierto, con un control desplegado | Se pulsa Esc | Se cierra solo el control; el foco vuelve a él | ux-flows.md |
| E11 | Bloque sin actividad ni empresa | Se elige solo la empresa y se convierte | Se crea la actividad con el título del bloque | calendar.spec.md |

### Fuera de alcance
- **Menú para reportar errores y enviar sugerencias:** unidad siguiente (F1-10), antes de publicar (usuario, 2026-12-28). Los desplegables de Reportes sí entran.
- **Controles que no son desplegables:** segmentados, opciones de Configuración, casillas, color de empresa, preguntas de la portada y menú de mover actividades.
- **Backend, API, datos y dependencias nuevas:** no hacen falta para estos criterios.
- **Crear una empresa o una actividad desde el propio selector:** nadie lo pidió. El cronómetro conserva «Nueva actividad».
- **Atajos de teclado globales:** F1-06. **Órbitas y planetas:** F1-15 y F1-19.
- **«Horas por día» sin barras a 1280 px con el período de un mes** (pendiente de F1-14): sin unidad asignada.

### Decisiones abiertas
- D1. ¿Qué ayudas quieres para encontrar rápido una actividad, además de elegir primero la empresa? — opciones:
  - a) Ninguna: empresa y después sus actividades.
  - b) Un campo para buscar en las listas largas (empresas, actividades y zona horaria) cuando pasan de 8 opciones.
  - c) Lo de b y, arriba, las 3 últimas actividades en las que registraste horas, para elegirlas con un toque sin pasar por la empresa.
  - **Recomendación:** c. Lo habitual es seguir con algo reciente. Usa datos que la API ya entrega, sin cambiar el backend. Recordar la última empresa se descarta: las recientes ya lo cubren, y una empresa preelegida facilita registrar en la equivocada.
  - **Respuesta:** c (usuario, 2026-12-28): recientes y búsqueda.
- D2. ¿Quieres atajos al indicar la hora? — opciones:
  - a) Ninguno: elegir o escribir inicio y fin.
  - b) Un botón «Ahora» en las horas de inicio y fin al registrar horas.
  - c) «Ahora» y duraciones de 30 min, 1 h, 2 h y 4 h, que completan la hora de fin a partir del inicio.
  - **Recomendación:** c, solo al registrar horas (también al crear una actividad con horas). Muchas veces se recuerda cuánto se trabajó, no a qué hora se terminó. En planificar bloque y en Configuración no aporta lo mismo.
  - **Respuesta:** c (usuario, 2026-12-28): «Ahora» y duraciones, solo al registrar horas y al crear una actividad con horas.
- D3. En móvil, ¿cómo quedan los botones de la cabecera de Actividades? El diseño aprobado muestra solo «+»; hoy hay dos botones redondos. — opciones:
  - a) Un solo «+» que abre dos opciones: «Nueva actividad» y «Registrar horas».
  - b) Los dos botones, como hoy, con el diseño ajustado.
  - c) Un solo «+» que crea una actividad; las horas se registran desde Inicio o desde el detalle de la actividad.
  - **Recomendación:** a. Queda como el diseño aprobado, cada acción se lee con su nombre y no se pierde ninguna. Cuesta un toque más que hoy. AC-TASK-17 está escrito con esta opción; con b o c cambia su parte de móvil.
  - **Respuesta:** a (usuario, 2026-12-28): un «+» con dos opciones.
- D4. ¿Dónde quedan las reglas comunes de estos controles? — opciones:
  - a) En un área nueva de las especificaciones, «Controles de selección» (`controls.spec.md`, criterios `AC-CTRL`).
  - b) Repartidas entre las áreas que ya existen.
  - **Recomendación:** a. Los usan ocho pantallas distintas y repartirlas las duplicaría. Es lo que se hizo con los avisos en F1-16. No cambia nada de lo que ves en la app. El archivo ya está escrito así, a la espera de tu respuesta.
  - **Respuesta:** a (usuario, 2026-12-28).

### Resuelto con la opción más simple
- **Período personalizado:** sigue con «Desde», «Hasta» y «Aplicar», cada fecha con el calendario nuevo; no hay un calendario de rango.
- **Fechas:** se eligen en el calendario, también con el teclado; no se escriben a mano.
- **Minutos:** de cinco en cinco al elegir; cualquiera al escribir.
- **Actividades cerradas:** se ofrecen las mismas que hoy en cada pantalla.
- **Tope de 500:** se cuenta por empresa, no sobre el total de la cuenta.
- **Fecha límite:** se puede quitar, como hoy.
- **Forma del selector de hora** (rejilla, esfera u otra): la propone el diseño y la aprueba el usuario en Figma.

### Restricciones técnicas
- Sin dependencias nuevas ni cambios en el backend (ADR-003; pedido).
- Diseño en Figma aprobado antes del código, en escritorio y móvil (CLAUDE.md; perfil, fase de diseño).
- Colores, sombras y movimiento del rediseño 2026 (01-direccion-creativa.md; 02-movimiento.md).
- Las conversiones de fecha y hora usan la zona del usuario (ADR-007); el frontend no calcula dinero (CLAUDE.md; ADR-006).
- AC-CTRL-01 exige comprobar también Firefox y el motor de Safari.
- Las pruebas que hoy usan los controles del navegador se adaptan sin perder lo que comprueban.

### Criterios del cambio (copia textual de la spec viva)
- AC-CTRL-01. (E2E) Cuando se abre un desplegable de empresa, actividad, estado, prioridad, período, moneda, zona horaria o de administración (rol, orden y autor), entonces aparece una lista con el diseño de Horbit y la opción actual marcada, también en Firefox y en el motor de Safari, y no queda en la app ningún desplegable del sistema; los estados y las prioridades muestran color, icono y texto, y las empresas su color y su nombre; elegir una opción filtra o guarda lo mismo que antes, y los enlaces con filtros siguen funcionando; y las listas de empresa, actividad y zona horaria con más de 8 opciones tienen un campo para buscar que ignora mayúsculas y tildes y avisa si no hay resultados
- AC-CTRL-02. (E2E) Cuando se elige una fecha en registrar horas, actividad, planificar bloque, corregir la hora de fin o período personalizado, entonces se abre un calendario propio con la semana según el inicio elegido en Configuración y «hoy» según la zona horaria del usuario, aunque el navegador esté en otra; se puede cambiar de mes y de año, y quitar la fecha límite; en el período, los días que dejarían «Desde» después de «Hasta» no se pueden elegir; y a la API llega la misma fecha que antes para ese día
- AC-CTRL-03. (E2E) Cuando se indica una hora en registrar horas, actividad, planificar bloque, corregir la hora de fin o el correo diario de Configuración, entonces se puede elegir sin recorrer una lista vertical de textos, de cinco en cinco minutos, y también escribir a mano con cualquier minuto (por ejemplo, 09:07); se muestra en 24 h o 12 h según Configuración; una hora incompleta o imposible se marca en su campo y no se guarda; al registrar horas, también al crear una actividad con horas, «Ahora» pone en inicio o en fin la hora actual de la zona del usuario, y las duraciones de 30 min, 1 h, 2 h y 4 h completan el fin a partir del inicio, aunque termine el día siguiente; y a la API llega el mismo valor que antes para esa hora
- AC-CTRL-04. (E2E) Cuando se usa cualquiera de estos controles, entonces se abre, se recorre, se elige y se cierra solo con el teclado, y el foco vuelve al control; un lector de pantalla recibe su etiqueta, su valor, si está abierto y su error; dentro de un diálogo se ve completo y se puede usar, y Esc o tocar fuera cierra solo el control, sin cerrar el diálogo ni perder lo escrito; a 375 px no se sale de la pantalla y en táctil cada opción, día y botón mide al menos 44 × 44 px; con `prefers-reduced-motion: reduce` abre y cierra sin desplazamiento ni escala; y axe no encuentra fallos WCAG 2.2 AA con el control abierto
- AC-TIME-16. (E2E) Cuando se elige una actividad al registrar horas, iniciar el cronómetro, planificar un bloque o convertirlo en trabajo real, entonces primero se elige la empresa y después se listan solo las actividades de esa empresa que cada pantalla ya ofrecía, en el orden de Actividades; cambiar de empresa quita la actividad elegida; una empresa sin actividades disponibles lo dice; encima salen hasta 3 actividades recientes, las últimas distintas con horas registradas que esa pantalla ofrece, y elegir una completa de una vez su empresa y su actividad; con más de 500 en una empresa, la lista avisa que está recortada; al editar un registro o entrar desde una actividad, su empresa y su actividad ya salen elegidas aunque estén canceladas, archivadas o fuera de ese tope; y un bloque sin actividad se puede seguir guardando, o convertir solo con su empresa
- AC-TASK-17. (E2E) Cuando se usa la pantalla Actividades, entonces el selector de estado de cada fila, de cada tarjeta y del detalle abre una lista con el color, el icono y el texto de los cinco estados, y elegir uno lo guarda; a 375 px la cabecera muestra un solo botón «+», desde el que se puede crear una actividad o registrar horas; y a 1024 y a 1279 px la tabla muestra la columna «Fecha límite» sin desplazamiento horizontal ni textos encimados

## 2. Diseño

### Diseño visual
Figma `LgsfKmELcmEVc6WxqhLR9D`, [página 16](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D?node-id=169-2629) (`169:2629`). Tamaños: 1440, 1280, 1024, 390 (Administración y Reportes) y 375; diálogos al ancho real.

- **Aprobado:** 2026-12-28
- **Condición del usuario:** el fondo de Horbit se mantiene como está hoy en la app, el universo con tonos morados y azules (`.universe` en `global.css`, `Universe.tsx`). El fondo más oscuro de Figma es solo del dibujo: no se copia. El marco y la cinta de estrellas de los paneles usan esos mismos tonos, no un negro plano.

**Pantallas** (abierto = control desplegado)
| Pantalla | Nodos |
|---|---|
| Registrar horas, escritorio | inicial `172:3843`, empresa `172:4044`, actividad `172:4344`, fecha `172:4627`, hora `172:4959`, completo `172:5300`, errores `172:5520` |
| Registrar horas, 375 | inicial `172:5719`, empresa `172:5918`, actividad `172:6221`, fecha `172:6507`, hora 24 h `172:6842`, 12 h `172:7174`, día siguiente `172:7494` |
| Cronómetro; corregir fin | `174:6231`; `174:6376` |
| Planificar; convertir | `174:6670`, 375 `174:6924`; `174:7032` |
| Nueva actividad | empresa `174:7279`, estado `174:7594`, prioridad `174:7856`, fecha límite `174:8107`, 375 `174:8451` |
| Actividades 1280 | empresa `175:7961`, filtro de estado `175:8296`, estado de fila `175:8580` |
| Actividades 1024 | «Fecha límite» `175:9524` |
| Actividades 375 | «+» `175:9834`, estado `175:10297`, empresa `175:10707` |
| Tablero | período `175:11178`, personalizado `175:11592` |
| Reportes | empresa `175:12173`, período `175:12568`, 390 `175:12915` |
| Administración | rol `175:13219`, autor `175:13525`, orden 390 `175:13753` |
| Moneda; zona; hora del correo | `174:8559`; `174:8603`; `174:8684` |

**Componentes nuevos:** Campo · selector `169:2982`, Opción `169:3035`, Día `169:3052`, Celda de hora `169:3061`, Reciente `171:4319`; listas desde `170:2858` (sin resultados `170:3179`, cargando `170:3215`, vacía `170:3533`, recortada `170:3622`); calendario `171:3483` (meses `171:3802`); hora `171:3928`. **Reutilizados:** Botón, Campo, Planeta, Fase, Barras, iconos, tokens y estilos.

**Decisiones**
| Elegido | Descartado y por qué |
|---|---|
| Panel con marco espacio de 4 px y hoja de papel; cinta de estrellas en paneles con contexto | Panel oscuro completo: peor lectura |
| Campos Empresa → Actividad; elegir empresa lleva el foco a Actividad y la abre si es obligatoria | Panel de dos columnas: no sirve para «solo empresa» |
| Recientes sobre los campos | Dentro de la lista: un clic más |
| Hora: rejilla de horas y minutos a la vista | Esfera: dos pasos y objetivos menores de 44 px |
| Texto del campo = escribir; reloj o Alt+↓ = rejilla | Abrir siempre: estorba al escribir |
| «Ahora» junto a la etiqueta; duraciones bajo las horas | Dentro del panel: oculto |
| 375: listas cortas ancladas; empresa, actividad, zona, fecha y hora en hoja inferior | Todo anclado: se recorta |
| Texto en tinta en la opción resaltada; el icono conserva su color | Texto de color: 4,2:1 |

Elegido = contorno de tinta y visto (en estados, su color). Hoy = tinte Solar y punto. Fuera de rango = tachado. Hora: elegir hora o minuto no cierra y conserva lo ya elegido; se cierra con «Listo», Esc o tocando fuera (pedido del usuario al revisar, 2026-12-28).

**Movimiento:** panel, `opacity` y `scale(.95→1)` desde el campo, 160 ms `--ease-out-expo`; sale en 120. Hoja, `translateY` 500 ms `--ease-drawer`; sale en 350. Resaltado y cambio de mes, sin animar. Movimiento reducido: solo opacidad.

**Accesibilidad:** objetivos de 44 px en táctil; textos ≥ 4,5:1; foco Solar de la casa, 3,1:1 sobre blanco (en botones sobre la hoja gris da 2,8:1: conservar además el contorno de tinta). Tab: recientes, empresa, actividad, fecha, inicio, fin, duraciones. Flechas recorren, Inicio/Fin saltan, RePág/AvPág cambian de mes, Enter elige y Esc cierra solo el control. Estrellas y órbita, `aria-hidden`. El panel no se recorta con el diálogo.

### Decisiones
Comprobado en Chromium 159, Firefox 159 y WebKit 27.2 (`popover` dentro de un `<dialog>` modal): no se recorta, Esc cierra solo el panel y tocar fuera no cierra el diálogo ni pulsa lo de debajo.

| Decisión | Elegida | Descartada | Por qué |
|---|---|---|---|
| Capa | `popover="auto"` transparente a pantalla completa; el panel va dentro y tocar la capa lo cierra | Portal en el diálogo; popover del tamaño del panel | El portal se recorta; con el otro, el toque atraviesa y puede pulsar «Cancelar» |
| Posición | Medir el campo al abrir, como `MoveControl`; con `sheet`, hoja inferior bajo 640 px | CSS anchor positioning | Falta en navegadores en uso |
| Base | `Picker` (capa, foco, marco) y tres controles: `Select`, `DateField`, `TimeField` | Librería; un componente por pantalla | Sin dependencias (ADR-003) ni copias |
| ARIA | Lista corta: `combobox` con el foco en el campo y `aria-activedescendant`. Con búsqueda, fecha y hora: panel `dialog` | `menu` o `button` | Patrones APG; `button` no admite `aria-invalid` |
| Formularios | `Controller` con `field.ref` en el disparador | `<select>` oculto | RHF enfoca el primer error y no queda nada nativo |
| Actividades por empresa | `GET /tasks?company_id&status&limit=500` | Filtrar las 500 de la cuenta | Tope por empresa, orden de la API |
| Recientes | `GET /time-entries?limit=100` (inicio descendente); si faltan, 2000, el tope | `last_ended_at` de 500 actividades | Depende del orden de la lista |
| Valor que ya no se ofrece | Se antepone el `current` del registro o bloque | Pedirlo aparte | Ya viene en la respuesta |
| Hora inválida | El campo emite `INVALID_TIME` y conserva lo escrito | Emitir el texto | `wallInterval` acepta hoy «25:99» |
| 12 h sin «a. m./p. m.» | Se marca incompleta | Adivinar | Guardaría 12 horas de error |
| Duraciones | Sumar sobre el instante, en la zona del usuario | Sumar minutos al texto | Cambio de horario |
| Fondo | Marco y cinta con la clase `.universe` actual, sin `canvas`, y estrellas CSS fijas | Otro `Universe` por panel | Mismos tonos; el fondo no se toca |
| Foco en hoja gris | Regla limitada a `.picker` y `.picker-trigger`: contorno de tinta más anillo Solar | Cambiar `:focus-visible` | Solo controles nuevos |
| Firefox | Proyectos `firefox` y `webkit` para `controls.spec.ts`; instalar Firefox en `ci.yml` | Comprobarlo solo en local | Evita regresiones. **Aprobado** (usuario, 2026-12-28) |

### Archivos por área
Rutas desde `frontend/src/app/`.

| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| ui | `Picker.tsx`, `Select.tsx`, `DateField.tsx`, `TimeField.tsx` | crear | CTRL-01…04 |
| ui | `Field.tsx` | quitar `Select`, `IconSelect`, `CHEVRON` | CTRL-01 |
| ui | `Dialog.tsx` | foco inicial: incluir `form [role=combobox]` | CTRL-04 |
| estilos | `../styles/global.css` | `.picker*`; quitar `.rich-select` y reglas de `select`, `date` y `time` | CTRL-01, 04 |
| lib | `clock.ts` (crear), `interval.ts`, `format.ts` | hora escrita, `endAfter`, formato de hora de pared | CTRL-03 |
| api | `hooks.ts` | `useRecentTasks` | TIME-16 |
| tasks | `ActivityPicker.tsx` (crear); `TaskSelect.tsx` (borrar) | empresa → actividad | TIME-16 |
| tasks | `options.tsx` (crear), `StatusSelect.tsx`, `TaskDialog.tsx`, `TaskDetail.tsx` | estado, prioridad, `defaults.task` | CTRL-01, TASK-17 |
| companies | `CompanySelect.tsx` (crear), `CompanyDialog.tsx` | empresa; moneda | CTRL-01 |
| entries | `EntryDialog.tsx`, `TimeShortcuts.tsx` (crear) | «Ahora» y duraciones | CTRL-03, TIME-16 |
| calendar, timer | `PlannedDialog.tsx`, `PlannedDetail.tsx`, `TimerProvider.tsx` | controles nuevos | TIME-16, CTRL-02, 03 |
| activities | `ActivitiesPage.tsx` | filtros, «+», fecha límite | TASK-17 |
| resto | `PeriodPicker.tsx`, `ReportsPage.tsx`, `SettingsPage.tsx`, `reminders.ts`, `admin/{ui,UsersPage,AuditPage}.tsx` | controles nuevos | CTRL-01…03 |
| pruebas | ver estrategia; `playwright.config.ts`, `.github/workflows/ci.yml` | — | CTRL-01 |

### Interfaces
```ts
// Picker: abre con flushSync + showPopover(); al cerrar devuelve el foco de forma explícita.
type Option = { value: string; label: string; icon?: ReactNode; text?: ReactNode };
Select({ value, onChange(value), options, placeholder, search?, sheet?, prefix?, icon?,
         loading?, emptyText?, note?, disabled?, ref, id, 'aria-*' })   // busca si search y > 8
DateField({ value, onChange, min?, max?, clearable?, ref, ...aria })    // AAAA-MM-DD | ''
TimeField({ value, onChange, ref, ...aria })                            // HH:mm | '' | INVALID_TIME
parseTime(text, format): string | null      isTime(v): boolean          // 00:00–23:59
endAfter(date, start, minutes, tz): string
useRecentTasks(statuses): { task: TaskRef; company: CompanyRef }[]      // clave ['entries','recent',…]
ActivityPicker({ companyId, taskId, onChange(companyId, taskId), statuses, current?,
                 optional?, errors, companyRef, taskRef })
EntryDefaults.taskId → task?: Task
```
- `TimeField` acepta «09:07», «907», «0907» y, en 12 h, «9:07 p. m.» o «9:07 pm». `wallInterval` y los esquemas usan `isTime`.
- **Estados:** registrar horas, todos menos `cancelled`; cronómetro y calendario, `pending` e `in_progress`. Empresas activas, más `current`.
- `useTasks` conserva los datos anteriores: con `isPlaceholderData` la lista muestra «cargando», nunca las de otra empresa.
- Recientes: sin repetir y sin registros en curso. Con cero, no se muestran.
- El cronómetro sabe si hay actividades por `stats.open_tasks_count`.
- Convertir: `task_id` si se eligió; si no, `company_id`.
- E9: se conserva `timesChanged`.
- Dentro del panel, Enter no envía el formulario y ningún disparador va envuelto en `<label>`.
- `StatusSelect` usa `aria-disabled` al guardar, para no perder el foco.
- Hoja móvil: sigue a `visualViewport` para no quedar bajo el teclado; la búsqueda no se enfoca sola en táctil.
- Tabla desde 1024: orden 48, prioridad 72, estado 168, fecha 96, horas 96, importe 112, cronómetro 64 px; `colSpan` 8 (6 sin prioridad).

**Movimiento:** transiciones CSS como `.move-menu`; al cerrar, `pointer-events: none`. El resaltado no se anima.

### Migración
No.

### Dependencias nuevas
Ninguna.

### Estrategia de pruebas
| Criterio | Prueba | Qué afirma | Tipo |
|---|---|---|---|
| CTRL-01 | `e2e/controls.spec.ts` (3 motores) | Lista propia y opción marcada en cada pantalla; búsqueda sin tildes; URL y PATCH iguales | E2E |
| CTRL-01 | `src/app/no-native-controls.test.ts` | Ningún `<select>`, `<datalist>` ni `type` de fecha u hora en `src` | Vitest |
| CTRL-02 | `ui/DateField.test.tsx`; `controls.spec.ts` | Inicio de semana, «hoy» de Bogotá con navegador en Madrid, límites, quitar, fecha enviada | ambas |
| CTRL-03 | `lib/clock.test.ts`, `interval.test.ts`, `ui/TimeField.test.tsx`; `controls.spec.ts` | 9:07 p. m. → 21:07; 25:99 y sin sufijo, error; 22:00 + 4 h → 02:00; «Ahora» | ambas |
| CTRL-04 | `ui/Select.test.tsx`; `controls.spec.ts`; `iphone.spec.ts`; `a11y.spec.ts` | Teclado, Esc y toque fuera, foco; 375 px y 44 px; movimiento reducido; axe abierto | ambas |
| TIME-16 | `tasks/ActivityPicker.test.tsx`; `e2e/timer.spec.ts`, `calendar.spec.ts` | Solo su empresa, cambio que vacía, recientes, tope, `current`, bloque solo con empresa | ambas |
| TASK-17 | `e2e/tasks.spec.ts` | Cinco estados y guardado; «+»; columna a 1024 y 1279 sin desborde | E2E |

**Se adaptan, sin quitar lo que afirman:** `tasks`, `timer`, `notifications`, `reports`, `settings`, `a11y` e `iphone` (E2E); `EntryDialog`, `TaskDialog` y `TimerProvider` (Vitest). `e2e/support.ts` gana `pick()` y `pickDate()`; `test-setup.ts`, el popover que falta en jsdom. Las horas siguen con `fill()`, sobre `getByRole('textbox')`.

### ADR candidatos
ADR-020 (aprobado por el usuario, 2026-12-28): controles de selección propios sobre la Popover API, sin librería; reemplaza el `<select>` elegido en F1-14.

### Conceptos que se aprenden
- **Capa superior:** el navegador pinta el `popover` sobre todo, incluso sobre un diálogo.
- **`combobox` y `listbox`:** cómo un lector de pantalla entiende un control propio.
- **Hora de pared e instante:** «02:00» solo es un momento exacto junto con fecha y zona.

## 3. Tareas
Una sola unidad, en seis entregas verificables. Cada una empieza por sus pruebas en rojo.

**A · Base y listas**
- [x] T1. [tester] Rojo: `Select.test.tsx`, `controls.spec.ts` (listas, Esc, toque fuera), `pick()` y popover en `test-setup.ts` → CTRL-01, 04
- [x] T2. [desarrollador] `Picker`, `Select`, estilos y foco inicial de `Dialog` (ui) → CTRL-01, 04
- [x] T3. [desarrollador] Empresa, estado, prioridad, moneda, zona, período y administración (companies, tasks, activities, shared, reports, settings, admin) → CTRL-01, TASK-17
- [x] T4. [desarrollador] Proyectos en `playwright.config.ts` y Firefox en `ci.yml` (aprobado) → CTRL-01

**B · Actividad por empresa**
- [x] T5. [tester] Rojo: `ActivityPicker.test.tsx`, `timer.spec.ts`, `calendar.spec.ts` → TIME-16
- [x] T6. [desarrollador] `useRecentTasks`, `ActivityPicker` y sus cuatro pantallas; borrar `TaskSelect` (api, tasks, entries, timer, calendar) → TIME-16

**C · Fecha**
- [x] T7. [tester] Rojo: `DateField.test.tsx`, `controls.spec.ts` (fecha), `pickDate()` → CTRL-02
- [x] T8. [desarrollador] `DateField` y sus siete usos (ui, entries, tasks, timer, calendar, shared) → CTRL-02

**D · Hora**
- [x] T9. [tester] Rojo: `clock.test.ts`, `interval.test.ts`, `TimeField.test.tsx`, `controls.spec.ts` (hora) → CTRL-03
- [x] T10. [desarrollador] `clock.ts`, `endAfter`, `TimeField` y sus usos; validar «Corregir la hora de fin» (lib, ui, entries, tasks, timer, calendar, settings) → CTRL-03
- [x] T11. [desarrollador] `TimeShortcuts` en registrar horas y actividad nueva (entries, tasks) → CTRL-03

**E · Pantalla Actividades**
- [x] T12. [tester] Rojo: `tasks.spec.ts` («+», fecha límite a 1024 y 1279) → TASK-17
- [x] T13. [desarrollador] Menú «+» sobre `Picker` y columnas de la tabla (activities) → TASK-17

**F · Limpieza y cierre**
- [x] T14. [tester] Rojo: `no-native-controls.test.ts`; `iphone.spec.ts` y `a11y.spec.ts` con cada control abierto → CTRL-01, 04
- [x] T15. [desarrollador] Borrar `Select`, `IconSelect`, `PillSelect`, `CHEVRON`, `.rich-select` y las reglas nativas (ui, admin, estilos) → CTRL-01

## 4. Cierre

**ADR:** ADR-020, controles de selección propios sobre la Popover API, sin librería.

**Desvíos del diseño**
- Zona horaria: la ciudad sale del identificador IANA, sin tildes («Bogota»), porque `Intl` no da nombres de ciudad.
- `TimeField` entrega la hora en cuanto lo escrito es válido, además de al salir del campo: hacerlo solo al salir movía el botón de guardar bajo el clic.
- `PageHeader compact` ya no reduce la base en móvil: con un solo «+», a 320 px el título quedaba en 220 px.
- Error de carga: «No pudimos cargar las empresas.» y «No pudimos cargar las actividades.», con «Reintentar», no estaban en Figma.
- Cronómetro: si fallan las empresas, el diálogo muestra el error sin botones.
- Ajustes de la revisión visual: al convertir un bloque, empresa y actividad van una debajo de otra; el selector de modo del cronómetro ocupa todo el ancho, igual que «Corregir la hora de fin» en móvil.

**Riesgos abiertos**
- Falta probar en un iPhone real: el motor emulado no cubre el comportamiento de iOS.
- Cambio de horario: en la hora repetida, una duración puede dejar el fin en el día siguiente (comentario `shortcut:` en `lib/interval.ts`). En Bogotá no ocurre.
- El filtro «Hecha por» de la bitácora ofrece hasta 100 administradores (límite anterior a esta unidad).
- Se listan hasta 500 actividades por empresa; la lista avisa cuando está recortada.

**Pendiente para otra unidad:** reportar errores y enviar sugerencias (F1-10, antes de publicar) y lo demás de «Fuera de alcance».

**Verificación:** 2026-12-28, PASS. Cumplen los 6 criterios (AC-CTRL-01…04, AC-TIME-16 y AC-TASK-17). Pasan 417 pytest (backend sin cambios frente a `dev`), 291 Vitest y 148 E2E; axe no encuentra fallos dentro de los controles abiertos a 375, 768, 1280 y 1920.

**Pendiente, anterior a esta unidad:** en móvil, la figura del tablero y las dos tablas de Reportes se desplazan en horizontal y no reciben foco de teclado.
