# F1-16 · Notificaciones de error en móvil

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-16 — Notificaciones de error en móvil
- **Issue:** #16
- **Rama:** feat/mobile-error-notifications
- **Spec viva:** docs/specifications/notifications.spec.md (AC-NOTI-01…06; área nueva)

## 1. Spec

### Contexto
En móvil, cuando guardar un formulario falla, el error sale en un panel al final, a menudo fuera de
la vista: la persona no se entera de qué pasó. Esta unidad avisa con una notificación al estilo del
teléfono, que baja desde arriba, se queda un momento y desaparece. El panel sigue en su sitio para
releer el mensaje.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| roadmap F1-16 | En móvil, un aviso emergente que aparece un tiempo y se quita, para que el usuario vea el error y corrija |
| Usuario (chat, 2026-12-26) | «quiero que sea el error al estilo notificación de telefono aparezca esté un momento en pantalla y luego desaparezca», y lo listado en «Decidido por el usuario» |
| ux-flows.md · Reglas transversales | El error usa el mensaje en español del backend: junto al campo si `details[].field` existe, como aviso en otro caso |
| DESIGN.md · Diálogo y avisos | Aviso de error: 7 s, `role="alert"`; botón de cierre con objetivo táctil de 44 px |
| 02-movimiento.md · §1 y §3 | Un aviso sale por donde entró, entra en 400 ms y sale en 200 ms; con movimiento reducido, solo `opacity` |
| PRODUCT.md · Accessibility | WCAG 2.2 AA, teclado y `prefers-reduced-motion` |
| api-contracts.md · Errores | Formato único de error; 409 `time_overlap`, 409 `currency_locked`, 422 `company_archived`, 422 `validation_error` |

**Precisiones sobre las fuentes:**
- La hoja de ruta dice «en vez del panel de error». El usuario lo precisó: la notificación se **suma** al panel, que permanece. Al cerrar la unidad se actualiza esa fila.
- `02-movimiento.md` dice que los avisos entran y salen por abajo. Esta notificación entra y sale por **arriba**, por decisión del usuario. Los avisos actuales no cambian.

### Alcance
Se crea la spec viva `notifications.spec.md` con AC-NOTI-01…06.

**Qué errores muestran la notificación:** los que hoy salen en el panel de error general de la app
(`FormError`): registrar horas, actividad, empresa, planificar bloque, detalle del bloque
planificado, iniciar cronómetro y las secciones de Configuración.

Requisitos del cambio:
- R1. Cuando el ancho es menor de 640 px y un formulario recibe un error general, el sistema debe mostrarlo en una notificación arriba de la pantalla, visible aunque haya un diálogo abierto. (roadmap F1-16; usuario)
- R2. La notificación debe desaparecer sola, poder cerrarse antes y no irse mientras se toca, se señala o tiene el foco. (usuario; DESIGN.md · Diálogo y avisos; PRODUCT.md · Accessibility)
- R3. El panel de error debe permanecer al final del formulario con el mismo mensaje. (usuario, decisión 2)
- R4. Cada intento fallido debe volver a avisar, aunque el mensaje sea idéntico. (roadmap F1-16)
- R5. Los errores de un campo deben seguir marcados junto a su campo, sin notificación. (usuario, decisión 3; ux-flows.md)
- R6. Desde 640 px nada debe cambiar. (usuario, decisión 1)
- R7. El mensaje debe anunciarse una sola vez a los lectores de pantalla, sin mover el foco, y respetar `prefers-reduced-motion`. (PRODUCT.md · Accessibility; 02-movimiento.md)

### Escenarios
| # | Dado | Cuando | Entonces | Referencia |
|---|---|---|---|---|
| E1 | 390 px, «Registrar horas» abierto, ya hay un registro de 09:00 a 10:00 | Se guarda otro de 09:30 a 11:00 | 409 `time_overlap`: notificación arriba, sobre el diálogo, y panel al final con el mismo mensaje | roadmap F1-16; api-contracts.md |
| E2 | E1, sin tocar nada | Pasan 7 s | La notificación se va; el panel y lo escrito siguen | Usuario; DESIGN.md |
| E3 | E1, con la notificación bajo el dedo | Pasan más de 7 s | No se va; al soltarla cuenta otros 7 s | PRODUCT.md · Accessibility |
| E4 | E2 | Se guarda otra vez sin corregir | Mismo 409: la notificación aparece de nuevo | roadmap F1-16 |
| E5 | 390 px, sin conexión, en Configuración | Se guarda el perfil | Notificación y panel con «No pudimos conectar con el servidor. Revisa tu conexión.» (sin respuesta HTTP) | ux-flows.md |
| E6 | 390 px, empresa con horas registradas | Se cambia su moneda | 409 `currency_locked`: notificación y panel | api-contracts.md |
| E7 | 390 px | La API devuelve 422 `validation_error` con un campo del formulario | Campo marcado; sin notificación ni panel | Usuario; ux-flows.md |
| E8 | 1280 px | Ocurre E1 | Solo el panel, como hoy | Usuario |
| E9 | 390 px, movimiento reducido | Ocurre E1 | Notificación con fundido, sin desplazamiento | 02-movimiento.md |
| E10 | E1, con la notificación visible | Se cierra el diálogo | La notificación también se quita | Supuesto S4 |

### Fuera de alcance
- **Escritorio y tableta (640 px o más):** sin cambios, por decisión del usuario.
- **Avisos que ya existen** (éxito y error, abajo): sin cambios (D2).
- **Páginas de acceso** (iniciar sesión, crear cuenta, recuperar): su error sale justo encima del botón que se acaba de pulsar. Sin unidad asignada.
- **Mensajes en línea que no usan el panel general:** confirmaciones, acciones de administración, enlace temporal, vista de reportes, aviso del cronómetro y corrección de la hora de fin. Aparecen junto a la acción. Sin unidad asignada.
- **Notificaciones del sistema operativo (push), vibración o sonido:** F1-07 (PWA) sería su lugar.
- **Descartar deslizando, o tocar la notificación para ir al campo:** nadie lo pidió; hay botón de cierre.
- **Cambiar los mensajes o la API**, y el desfase de las píldoras de administración, que va en su propio cambio.

### Decidido por el usuario
- Solo en móvil. En escritorio el panel sigue como está.
- La notificación baja desde arriba y desaparece sola; el panel de error sigue al final del formulario.
- Los errores de un campo siguen marcados junto a su campo.
- Sin conexión, el error de guardado sale al instante en toda la app y a todo ancho, en vez de quedar en pausa y enviarse solo al volver la red (DT10). Es la única excepción a R6.

### Supuestos
Valores por defecto, vistos y aprobados en el GATE 1 (2026-12-26):
- S1. «Móvil» es un ancho menor de 640 px, el corte con el que la app ya convierte los diálogos en hojas inferiores. Un teléfono en horizontal suele superarlo y se comporta como escritorio.
- S2. Dura 7 s, el valor de DESIGN.md para avisos de error. Los de éxito duran 4 s, poco para mensajes como el de cruce de horarios.
- S3. El tiempo se detiene al tocar, señalar o enfocar, y vuelve a empezar completo al soltar. Hay botón «Cerrar aviso», como en los avisos actuales.
- S4. Una sola a la vez. Se quita también al reintentar o cerrar el formulario, porque ya no aplica.
- S5. Aparece siempre que haya error general, aunque el panel esté a la vista: es predecible.

### Decisiones abiertas
- D1. **¿Dónde viven los criterios de esta función?** Ninguna spec viva cubre la interfaz general, y el perfil pide consultar las áreas nuevas.
  - a) **Área nueva** «Avisos de la app»: `notifications.spec.md`, prefijo `AC-NOTI`.
  - b) **Dentro de un área existente**, como `settings` (`AC-SET`).
  - **Recomendación: a).** El comportamiento es el mismo en horas, actividades, empresas, calendario y Configuración; en una sola de ellas quedaría escondido. El archivo ya está redactado como borrador con a); con b) se mueven los criterios y se renumeran antes de aprobar.
  — **Respuesta:** a) Área nueva `notifications.spec.md`, prefijo `AC-NOTI` (usuario, 2026-12-26).
- D2. **¿Los avisos de error que ya existen también deben desaparecer solos en móvil?** Son los de acciones sin formulario, como cambiar el estado de una actividad o detener el cronómetro. Hoy salen abajo y se quedan hasta cerrarlos.
  - a) **No, siguen igual.**
  - b) **Sí, con el mismo estilo:** bajan desde arriba y se van a los 7 s.
  - c) **Mismo estilo, pero se quedan hasta cerrarlos.**
  - **Recomendación: a).** Ya se ven, y no tienen un panel que conserve el mensaje: si desaparecen solos, quien no alcanzó a leerlo lo pierde (WCAG 2.2.1). El costo es que en móvil conviven dos estilos de error. c) los unifica sin perder mensajes, pero amplía el cambio. Con b) o c) hay que ajustar los criterios antes de aprobar.
  — **Respuesta:** a) Siguen igual, abajo y hasta cerrarlos (usuario, 2026-12-26).

### Restricciones técnicas
- El texto es el mensaje que ya entrega la API o el cliente; no se redacta otro. (ux-flows.md · Reglas transversales)
- Movimiento solo con `transform` y `opacity`, e interrumpible. (02-movimiento.md · §1)
- Sin migración, cambios de API, variables de entorno ni textos legales. (alcance de la unidad)

### Criterios del cambio (copia textual de la spec viva)
- AC-NOTI-01. (E2E) Cuando, a 390 px de ancho, guardar un formulario dentro de un diálogo devuelve un error general (p. ej. 409 `time_overlap`), entonces aparece arriba de la pantalla una notificación con el mismo mensaje, completa dentro de la ventana y por encima del diálogo, que sigue abierto con lo escrito; el panel de error aparece también al final del formulario. Lo mismo ocurre en un formulario sin diálogo (Configuración)
- AC-NOTI-02. Cuando pasan 7 segundos sin interacción, entonces la notificación desaparece sola y el panel de error permanece; mientras se toca, se señala o tiene el foco no desaparece, y al soltarla vuelve a contar 7 segundos; su botón «Cerrar aviso» la quita al instante. Tocarla o cerrarla no cierra el diálogo ni borra lo escrito
- AC-NOTI-03. Cuando se reintenta y vuelve el mismo error, entonces la notificación aparece otra vez con sus 7 segundos completos; nunca hay más de una a la vez, y al reintentar o cerrar el formulario la anterior se quita
- AC-NOTI-04. Cuando el ancho es de 640 px o más, entonces no aparece ninguna notificación y el panel de error se muestra como antes; cuando el error corresponde a un campo, no aparece notificación a ningún ancho y el campo queda marcado
- AC-NOTI-05. Cuando aparece la notificación, entonces el mensaje está en una sola región de alerta, de modo que un lector de pantalla lo anuncia una vez; el foco no se mueve por la notificación, «Cerrar aviso» se alcanza con el teclado aun con el diálogo abierto, y axe no encuentra fallos WCAG 2.2 AA
- AC-NOTI-06. Cuando el sistema pide `prefers-reduced-motion: reduce`, entonces la notificación aparece y desaparece sin desplazamiento, solo con un fundido, y dura los mismos 7 segundos

## 2. Diseño

### Diseño visual
- **Aprobado:** 2026-12-26 (incluido el ajuste de 20 px en Configuración)
- **Figma:** [14 · Notificaciones de error](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D/?node-id=148-2629), `fileKey` `LgsfKmELcmEVc6WxqhLR9D`, página `148:2629`.
- **Tamaños:** 390 y 320. Desde 640 px no hay diseño nuevo: nada cambia.

| Pantalla | Estado | Nodo | Criterio |
|---|---|---|---|
| Registrar horas, 390 | notificación tras el 409 | `148:2653` | AC-NOTI-01 |
| Registrar horas, 390 | pasados 7 s: panel al final | `148:2745` | AC-NOTI-01, 02 |
| Configuración, 390 | notificación y panel, sin conexión | `148:2918` | AC-NOTI-01 |
| Registrar horas, 320 | notificación, 5 líneas | `148:2826` | AC-NOTI-01 |
| Área segura | teléfono con muesca | `148:3088` | AC-NOTI-01 |
| Componente | reposo · foco en «Cerrar aviso» | `148:2630` · `148:2641` | AC-NOTI-05 |
| | dos y tres líneas | `148:3108` | AC-NOTI-01 |
| | nota de movimiento | `148:3132` | AC-NOTI-02, 06 |

- **Reutilizado:** `Dialog`, `Field`, `FormError`, `Button`, segmentado, dock, iconos `CircleAlert` y `X`, sombra flotante y colores `.space`.
- **Nuevo:** `Notificación de error` (`148:2652`), derivado de la píldora de `Toast.tsx`.

**Medidas**
- Fija arriba, a 8 px de los lados; `top: max(8px, env(safe-area-inset-top))`. Ancho máximo 448 px, centrada.
- `space-850`, borde de 1 px `line-strong`, radio 22 px, alto mínimo 52 px. Crece con el texto; nunca lo recorta.
- Icono de 18 px en `danger`; mensaje de 14 px, peso 500, interlineado 1,375, en `ink`; `X` de 16 px en `ink-2` dentro de un botón de 44 × 44. Icono y botón centrados en vertical.
- Relleno: 14 px a la izquierda, 4 px a la derecha; 10 px entre icono y texto.

| Decisión | Descartado | Por qué |
|---|---|---|
| Radio fijo de 22 px | Píldora completa | Con varias líneas, la píldora se deforma. Una línea casi se lee como píldora |
| Márgenes de 8 px | 16 px, como los avisos de abajo | El mensaje de cruce cabe en 3 líneas, no 4: tapa la cabecera del diálogo, pero no el primer campo |
| Borde `line-strong` | Sin borde, como hoy | La barra superior también es oscura: sin borde no se distinguiría |
| Solo icono, mensaje y cierre | Título, hora, acción o barra de progreso | El mensaje ya dice qué pasó y qué corregir |
| `X` en `ink-2` | `ink-3`, como hoy | Está visible 7 s: debe encontrarse rápido |
| En Configuración, 20 px sobre el panel, solo en móvil | Dejarlo pegado al último control, como hoy | Es el sitio al que se vuelve a leer. Sin cambio desde 640 px (AC-NOTI-04) |

**Movimiento**
- Entra: `translateY` desde fuera de la pantalla a 0 y `opacity`; 400 ms, `ease`. Sale por arriba en 200 ms. Transiciones interrumpibles.
- Al reintentar, la anterior sale; si vuelve el error, entra otra.
- Movimiento reducido: solo `opacity`, 200 ms al entrar y 150 ms al salir.
- **Doble toque:** su `X` queda encima del «Cerrar» del diálogo. Al cerrarla, su hueco retiene los toques 300 ms, para que un segundo toque no cierre el formulario.

**Accesibilidad**
- Contraste sobre `space-850`: texto 16,7:1; icono 6,6:1; `X` 8,9:1; foco Solar 5,8:1. Panel: 4,7:1.
- Foco: anillo Solar de 2 px por dentro del botón (`outline-offset: -2px`), para que no toque el borde.
- El foco no se mueve al aparecer. Con un diálogo abierto, «Cerrar aviso» entra en su recorrido de tabulación, después de sus controles. Al cerrarla con teclado, el foco vuelve a donde estaba.
- Icono decorativo (`aria-hidden`). El mensaje se anuncia una vez: notificación y panel no pueden ser alertas a la vez.

### Decisiones
`FormError` muestra el panel de siempre y, además, la notificación. Ningún formulario cambia su lógica.

| Decisión | Elegida | Alternativa descartada | Por qué |
|---|---|---|---|
| DT1. Verse y tocarse sobre el diálogo | `popover="manual"` con `createPortal` **dentro** del `<dialog>`; sin diálogo, en el formulario | a) Portal sin popover. b) Popover fuera del diálogo | Probado en Chromium: a) el `transform` del diálogo la descoloca; b) queda inerte. La elegida se ve, se toca y Tab llega a la `X` |
| DT2. Una sola alerta | El panel conserva `role="alert"`; la notificación no lo lleva | Mover la alerta a la notificación | Nada cambia desde 640 px |
| DT3. Corte de 640 px | `sm:hidden` (CSS) | `matchMedia` en React | Sin estado; responde al cambiar de tamaño |
| DT4. Volver a avisar | Pasar de «sin mensaje» a «con mensaje» crea otra, con `key` nueva | Contador en cada formulario | Los diez paneles ya vacían el error al reintentar |
| DT5. Una a la vez | Variable de módulo que retira la anterior | Contexto global | Configuración tiene cuatro paneles independientes |
| DT6. Pausa | `pointerenter`/`pointerleave` y `focus`/`blur` | Eventos táctiles aparte | Con el dedo, `pointerleave` llega al levantarlo (probado) |
| DT7. Doble toque | Envoltorio fijo + tarjeta animada `inert`; se desmonta a los 300 ms | Capa bloqueante aparte | Un temporizador cubre la salida y el segundo toque (probado) |
| DT8. Animación | `.toast-in`/`.toast-out` con `--toast-from` (por defecto `100%`) | Clases nuevas | Hereda tiempos y movimiento reducido |
| DT9. `Toast.tsx` | No se toca | Generalizarlo | D2: siguen igual |
| DT10. Sin conexión real (E5). **Aprobada por el usuario (2026-12-26)** | `networkMode: 'always'` en las mutaciones de `App.tsx` | Dejarlo como está | Hoy TanStack Query **pausa** el guardado sin red: el botón gira sin error y se envía solo al volver la conexión (probado). Afecta a toda la app, a todo ancho |

### Archivos por área
| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| `app/ui` | `frontend/src/app/ui/ErrorNotice.tsx` | Crear | 01-06 |
| `app/ui` | `frontend/src/app/ui/Field.tsx` | `FormError`: `className` y montaje de la notificación | 01, 04, 05 |
| `styles` | `frontend/src/styles/global.css` | `var(--toast-from, 100%)` en `@starting-style` y en `.toast-out` | 01, 06 |
| `features/settings` | `frontend/src/app/features/settings/SettingsPage.tsx` | `className="max-sm:mt-5"` en los paneles de Perfil y Recordatorios (los otros dos ya tienen separación) | 01, 04 |
| `app` | `frontend/src/app/App.tsx` | `networkMode: 'always'` en las mutaciones (DT10) | 01 (E5) |
| pruebas | `ui/ErrorNotice.test.tsx`, `e2e/notifications.spec.ts` (crear); `e2e/a11y.spec.ts` (ampliar) | | 01-06 |

### Interfaces
```tsx
// Field.tsx
FormError({ message, className }: { message?: string | null; className?: string }) // className va al panel
// ErrorNotice.tsx
ErrorNotice({ message }: { message?: string | null })
```
- **`FormError`:** el `ref` del panel guarda `el.closest('dialog')`. Desde entonces `ErrorNotice` sigue montado aunque `message` sea `null`, para animar la salida.
- **`ErrorNotice`:** guarda `{ id, message }`. Cerrada, no reaparece hasta el siguiente error.
- **Apertura:** `showPopover?.()` en `useLayoutEffect` y `hidePopover?.()` al limpiar (StrictMode). Sin soporte, queda como elemento fijo.
- **Tiempos:** `VISIBLE_MS = 7000`, `EXIT_MS = 300`; se limpian al desmontar.
- **Envoltorio** (anula los estilos nativos; lleva los eventos de DT6): `fixed inset-x-2 bottom-auto top-[max(8px,env(safe-area-inset-top))] mx-auto h-auto w-auto max-w-md overflow-visible bg-transparent sm:hidden`.
- **Tarjeta:** `space` y `[--toast-from:calc(-100%-max(8px,env(safe-area-inset-top)))]`.
- **Botón:** `type="button"`, «Cerrar aviso», `size-11`, `-outline-offset-2`. `preventDefault` en `mousedown`, para que tocarlo no mueva el foco. Al enfocarse recuerda `relatedTarget`; al cerrar, el foco vuelve allí.

### Migración
No.

### Dependencias nuevas
Ninguna.

### Estrategia de pruebas
| Criterio | Prueba (archivo) | Qué afirma | Tipo |
|---|---|---|---|
| 01 | `e2e/notifications.spec.ts` | 390 px táctil: 409 real; notificación en la ventana y encima (`elementFromPoint`); panel y lo escrito siguen. Configuración con la petición abortada (y `setOffline`) | E2E |
| 02 | `ui/ErrorNotice.test.tsx` | Sale a los 7000 ms, no antes; puntero o foco reinician la cuenta; la `X` no cierra el diálogo | Vitest |
| 02 | `e2e/notifications.spec.ts` | Dos toques seguidos en la `X`: el diálogo sigue abierto | E2E |
| 03 | `ui/ErrorNotice.test.tsx` | Mismo mensaje tras `null`: otros 7 s; dos `FormError`: solo la última; al desmontar, ninguna | Vitest |
| 04 | `e2e/notifications.spec.ts` | 1280 y 640 px: solo el panel; 639: aparece. 422 de campo: sin notificación | E2E |
| 05 | `ui/ErrorNotice.test.tsx` | Un único `role="alert"`; el foco no se mueve y vuelve al cerrar con teclado | Vitest |
| 05 | `e2e/notifications.spec.ts`, `e2e/a11y.spec.ts` | Tab desde «Guardar» llega a la `X`; axe a 390 px con diálogo y en Configuración | E2E |
| 06 | `e2e/notifications.spec.ts` | Con `reduce`, solo transiciona `opacity` | E2E |

jsdom no implementa `showPopover` ni aplica Tailwind: en Vitest, `getByText` o `{ hidden: true }`. Mutación: solo Vitest.

### ADR candidatos
Ninguno: es un patrón local de `ui/`.

### Conceptos que se aprenden
- **Capa superior:** diálogos modales y popovers se pintan sobre todo, sin `z-index`.
- **Contenido inerte:** un diálogo modal desactiva lo que está fuera; por eso la notificación vive dentro.
- **Portal de React:** pinta un componente en otro lugar del DOM.
- **Región de alerta:** el lector anuncia lo que aparece en ella; dos iguales se leerían dos veces.

## 3. Tareas

- [x] T1. [tester] Pruebas en rojo → `frontend/src/app/ui/ErrorNotice.test.tsx`, `frontend/e2e/notifications.spec.ts`, `frontend/e2e/a11y.spec.ts` → AC-NOTI-01…06
- [x] T2. [desarrollador] Variable `--toast-from` (área: `styles`) → `global.css` → AC-NOTI-01, 06
- [x] T3. [desarrollador] Notificación: ciclo de vida, pausa, foco y doble toque (área: `app/ui`) → `ErrorNotice.tsx` → AC-NOTI-02, 03, 05, 06
- [x] T4. [desarrollador] Montarla desde `FormError` (área: `app/ui`) → `Field.tsx` → AC-NOTI-01, 04, 05
- [x] T5. [desarrollador] Separación de 20 px en móvil (área: `features/settings`) → `SettingsPage.tsx` → AC-NOTI-01, 04
- [x] T6. [desarrollador] `networkMode: 'always'` en mutaciones (área: `app`) → `App.tsx` → AC-NOTI-01 (E5)
- [x] T7. [documentador] `docs/product/roadmap.md` (F1-16: la notificación se suma al panel, no lo reemplaza); `docs/design/redesign-2026/02-movimiento.md` §3 (fila propia: entra y sale por arriba; los demás avisos siguen por abajo); `docs/quality/testing-strategy.md` (E2E de AC-NOTI-01); estado de `notifications.spec.md` → AC-NOTI-01, 06

## 4. Cierre

**Hecho (sin publicar en producción).** Notificación de error en móvil sumada al panel de `FormError` y, sin conexión, guardado que falla al momento (DT10). Documentado en la hoja de ruta, `02-movimiento.md` §3, `testing-strategy.md`, `notifications.spec.md` y `auth.spec.md` (cierre de sesión fallido). ADRs: ninguno.

**Desvíos del diseño**
- `AppShell.tsx`: el nombre accesible del botón de cuenta móvil ahora incluye las iniciales; axe fallaba en Configuración a 390 px (fallo previo) y lo exigía AC-NOTI-05.
- Corrección por la revisión: `useLogout` (`hooks.ts`) solo sale con éxito o 401; si no, avisa, y la hoja «Más» se cierra para que el aviso se vea.
- Corrección por la revisión: tocar la notificación ya no quita el foco del campo.
- `popover="manual"` se asigna en el efecto, solo si existe `showPopover`.

**Pendiente**
- Probar en Safari de un iPhone real (no se probó).
- Sin unidad asignada: lo listado en «Fuera de alcance».

**Verificación (2026-12-26): PASS CON ADVERTENCIAS.**
- Pruebas: pytest 386, Vitest 182 y E2E 46, todas en verde; `ruff`, `mypy`, Prettier y `astro check` (al compilar) sin errores.
- Criterios: AC-NOTI-01 a 06 cumplidos; escenarios E1 a E10 comprobados.
- Visual: 320, 375, 390, 639, 640, 768, 1280 y 1920 px; sin desbordes ni errores de consola ajenos a los fallos provocados; axe sin fallos.
- Advertencias: los desvíos del diseño de arriba, y el movimiento se revisó a mano contra `02-movimiento.md` (`review-animations` no se puede lanzar desde un agente).
- ADRs: ninguno. Pendiente: lo de arriba, además de probar con un lector de pantalla real.
