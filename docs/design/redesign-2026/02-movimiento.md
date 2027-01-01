# HORBIT · Rediseño 2026 — Especificación de movimiento

Estado: propuesta de diseño (fase 1). No hay código implementado. Figma: página **07 · Movimiento**
y prototipos en **04 · App · Escritorio** y **06 · Responsive**.

Base: filosofía de animación de Emil Kowalski (skills `animate`, `emil-design-eng`). Cada animación pasa
dos filtros antes de existir: **frecuencia** (¿cuántas veces al día la ve el usuario?) y **propósito**
(retroalimentación, continuidad espacial, indicación de estado, evitar un cambio brusco, explicación o
deleite). Si no supera los dos, no se anima.

## 1. Principios

1. **El trabajo no se mueve por estilo.** Cifras, tablas y el calendario son datos que se leen: no hay
   conteos animados en el app. La única órbita continua del app es «Tu órbita», cuyos planetas giran
   despacio; el resto del movimiento continuo vive en acceso y landing.
2. **Solar se mueve solo si está vivo.** El movimiento persistente en Solar es el del cronómetro en
   marcha (satélite del dial y anillo del planeta activo).
3. **Nace de donde viene.** Menús y popovers escalan desde su disparador; las hojas inferiores suben desde
   el borde; los avisos salen por donde entraron.
4. **Rápido para lo frecuente.** Navegación y menús ≤ 200 ms; diálogos 250 ms; hojas 500 ms con curva de
   cajón. Nada de UI supera 300 ms salvo diálogos, hojas y avisos.
5. **Solo `transform` y `opacity`** (y `clip-path` en landing). Nunca `width`, `height`, `top` o `left`.
6. **Interrumpible.** Transiciones (no keyframes) para todo lo que se puede disparar dos veces seguidas.
7. **Movimiento reducido = menos y más suave, no cero.** Se quitan desplazamientos, escalas y bucles; se
   conservan fundidos cortos que explican el cambio.

## 2. Tokens

Se **extiende** el token que ya existe en `frontend/src/styles/global.css`; no se crea un sistema paralelo.

| Token | Valor | Uso |
|---|---|---|
| `--ease-out-expo` (existente) | `cubic-bezier(0.22, 1, 0.36, 1)` | Entradas **y salidas** de UI, presión de botón, menús, diálogos |
| `--ease-in-out` (nuevo) | `cubic-bezier(0.77, 0, 0.175, 1)` | Movimiento en pantalla: planetas que cambian de sitio, indicador del raíl y de segmentados, revelados de landing |
| `--ease-drawer` (nuevo) | `cubic-bezier(0.32, 0.72, 0, 1)` | Hojas inferiores móviles |
| `ease` | nativo | Cambios de color en hover, avisos |
| `linear` | nativo | Movimiento constante: satélite del cronómetro, spinner orbital, marquesina, brillo de esqueletos |

Se eliminan del borrador anterior la curva de salida `cubic-bezier(.4,0,1,1)` (era ease-in: retrasa
justo el momento que el usuario mira) y el rebote `out-back` en UI.

| Duración | Valor | Uso |
|---|---|---|
| `--dur-instant` | 0 ms | Atajos de teclado, resaltado en listas al navegar con flechas, tic del cronómetro |
| `--dur-press` | 120 ms | Color de hover, cambio de fase, fundido de contenido al navegar |
| `--dur-quick` | 160 ms | Presión de botón (`scale(.97)`), menús y desplegables (entrada), mensajes de error |
| `--dur-base` | 200 ms | Indicador del raíl y segmentados, iconos que se intercambian, aviso que sale |
| `--dur-dialog` | 250 ms | Diálogos y su velo |
| `--dur-move` | 300 ms | Planetas que se reacomodan al cambiar de período |
| `--dur-toast` | 400 ms | Entrada de avisos |
| `--dur-sheet` | 500 ms | Hojas inferiores móviles |
| Landing | 600–900 ms | Revelados y titulares (marketing, tier de explicación) |

Salidas: misma curva, ~30 % más cortas (menú 120 ms, diálogo 180 ms, hoja 350 ms, aviso 200 ms).

## 3. Inventario (app)

| Elemento | Frecuencia → propósito | Herramienta · propiedades | Curva · duración | Movimiento reducido |
|---|---|---|---|---|
| Botón (presión) | Decenas/día → retroalimentación | CSS `:active` · `transform: scale(.97)` | `--ease-out-expo` 160 ms | Se mantiene (solo color si el usuario lo pide) |
| Hover de botón, fila, pastilla | Decenas/día → estado | CSS · `background-color`, `border-color` | `ease` 120 ms, solo `@media (hover:hover) and (pointer:fine)` | Igual |
| Navegar entre secciones | Decenas/día → evitar cambio brusco | Fundido del contenido de la hoja, `opacity` .0→1 | 120 ms | Sin fundido |
| Indicador activo del raíl / segmentados | Decenas/día → continuidad | La pastilla activa se desliza (`transform`) | `--ease-in-out` 200 ms | Cambio instantáneo |
| Menú, desplegable, selector de empresa | Decenas/día → continuidad | `opacity` 0→1 + `scale(.95→1)`, `transform-origin` en el disparador | Entrada 160 ms, salida 120 ms, `--ease-out-expo` | Solo `opacity` |
| Resaltado dentro de un menú (flechas/escritura) | Cientos/día → ninguno | — | **Sin animación** | — |
| Información emergente (raíl compacto) | Decenas/día → explicación | `opacity` + `scale(.97)` desde el icono | 125 ms; 400 ms de espera la primera vez, 0 al pasar al siguiente | Solo `opacity` |
| Diálogo (confirmar, exportar PDF) | Ocasional → continuidad | Centrado: `opacity` + `scale(.96→1)`; velo `opacity` a la vez | 250 ms entrada, 180 ms salida | Solo `opacity` 150 ms |
| Hoja inferior móvil (Más, Cronómetro) | Ocasional → continuidad | `translateY(100%→0)`; arrastrar para cerrar con resorte `{duration:.5, bounce:.2}` | `--ease-drawer` 500 ms; salida 350 ms | Fundido 200 ms, sin desplazamiento |
| Aviso | Ocasional → retroalimentación | Entra desde abajo: `translateY(100%)` + `opacity`; **sale por abajo**; deslizar a la derecha lo descarta | `ease` 400 ms / salida 200 ms | Solo `opacity` |
| Notificación de error de formulario (menos de 640 px) | Ocasional → retroalimentación | Entra desde arriba: `translateY` desde fuera de la pantalla + `opacity`; **sale por arriba** (los demás avisos siguen por abajo); sin deslizar para descartar | `ease` 400 ms / salida 200 ms | Solo `opacity` 200 ms / salida 150 ms |
| Iniciar cronómetro | Pocas veces/día → indicación de estado | La tarjeta pasa de Reposo a En marcha: fundido del fondo, `play` → `stop` (`scale(.9→1)` + `opacity`), aparece el punto Solar | 200 ms `--ease-out-expo` | Fundido 150 ms |
| Tic del cronómetro (cada segundo) | 3600/h → ninguno | Cifras tabulares, cambio instantáneo | **Sin animación** | — |
| Satélite del dial (móvil) | Constante mientras corre → estado vivo | `rotate` en CSS `animation` lineal, 1 vuelta = 60 min, `animation-delay` negativo sincronizado con el tiempo transcurrido | `linear` | Salta una vez por minuto |
| Anillo del planeta en marcha | Constante mientras corre → estado vivo | `opacity` .45 ↔ 1 alternado | `--ease-in-out` 2000 ms | Anillo fijo al 100 % |
| Detener y guardar | Pocas veces/día → retroalimentación | Aviso «Registro guardado.» + un solo pulso del planeta (`scale(1→1.6)`, `opacity` .5→0) | 480 ms `--ease-out-expo` | Sin pulso; solo el aviso |
| Tu órbita · cambio de período | Ocasional → continuidad | Los planetas viajan a su nueva posición y tamaño (`transform`) | `--ease-in-out` 300 ms | Cambio instantáneo |
| Tu órbita · hover en planeta | Decenas/día → explicación | Etiqueta como información emergente desde el planeta | 125 ms | Solo `opacity` |
| Indicadores (KPI) al cambiar de período | Ocasional → evitar cambio brusco | **Sin conteo animado**: el valor nuevo entra con `opacity` .6→1 | 120 ms | Instantáneo |
| Fase de una actividad | Ocasional → indicación de estado | El glifo lunar se rellena: fundido + `scale(.9→1)` | 160 ms | Fundido |
| Calendario · cambiar vista o semana | Decenas/día → continuidad | Contenido entra 8 px en la dirección elegida + `opacity` | 160 ms `--ease-out-expo` | Solo `opacity` |
| Calendario · línea «ahora» | Constante → estado vivo | Se reposiciona una vez por minuto, sin transición | Instantáneo | Igual |
| Esqueleto de carga | Por carga → evitar cambio brusco | Solo si la carga supera 300 ms; brillo diagonal (`translateX` de un pseudo-elemento) | `linear` 1,4 s | Estático |
| Spinner orbital (botones, PDF) | Por espera → estado | Satélite Solar que recorre el anillo (`rotate`) | `linear` 900 ms; aparece tras 400 ms para no parpadear | Texto «Generando…» sin giro |
| Exportar PDF | Ocasional → estado | Vista previa → «Generando PDF…» (indeterminado: el servidor no informa progreso) → aviso «Cuenta de cobro descargada» | Diálogo 250 ms; aviso 400 ms | Fundidos |
| Mensaje de error de campo | Ocasional → retroalimentación | Aparece con `opacity` + `translateY(-4px→0)`; **sin sacudida** | 160 ms | Solo `opacity` |
| Estado vacío (primera vez) | Raro → deleite | El satélite del planeta neutro da una sola vuelta al montarse | `--ease-in-out` 900 ms, una vez | Sin vuelta |
| Paso de bienvenida completado | Raro → deleite | El visto se dibuja (`clip-path` del trazo) | 300 ms | Aparece ya dibujado |

Fuera de alcance: el calendario actual no permite arrastrar bloques; no se especifica arrastre para no
inventar una función. Si se añade, usará resortes y captura de puntero (receta «drag» de `animate`).

## 4. Acceso (iniciar sesión, crear cuenta, recuperar)

Visita rara → se permite movimiento continuo decorativo en el panel espacial.

- Planetas orbitando: `rotate` lineal, 60–140 s por vuelta según el anillo; se pausan con
  `document.visibilitychange` y fuera de pantalla.
- Marquesina «Registra · Planifica · Cobra»: `translateX` lineal, 30 s por ciclo, en bucle sin costura.
- Formulario: sin animación de entrada (el usuario viene a escribir). Errores como en el inventario.
- Movimiento reducido: órbitas y marquesina detenidas en una pose compuesta.

## 5. Landing (GSAP + ScrollTrigger)

Marketing → tier de explicación y deleite. Se amplía `frontend/src/scripts/landing.ts`, que ya usa
`gsap.matchMedia()` con las condiciones `reduce` / `motion`.

| Momento | Qué pasa | Implementación |
|---|---|---|
| Entrada del hero | El titular en Big Shoulders se revela línea a línea; el sistema solar aparece con los planetas entrando a su órbita | `clip-path: inset(0 0 100% 0 → 0)` por línea, 600 ms `--ease-in-out`, escalonado 60 ms; planetas `scale(.9)` + `opacity`, escalonado 50–120 ms |
| Órbitas del hero | Giro continuo lento | Timeline `repeat:-1`, `ease:"none"`; se pausa fuera de vista (`ScrollTrigger` `onToggle`) |
| «Un día en órbita» (sección fijada) | Al hacer scroll avanza un día: el cronómetro gira, aparecen bloques en la línea de tiempo y cada empresa se vuelve un planeta | `pin: true`, `scrub: 0.6`, una timeline por etiquetas; solo `transform`/`opacity` |
| Hojas apiladas | Las pantallas del producto se apilan como páginas al hacer scroll | `scrub` con `y` y `scale(.96→1)` de la hoja siguiente |
| Pegatinas | Las etiquetas de color aparecen una vez por sección con rotación | `scale(.9→1)`, `rotate(-6°→final)`, `opacity`, 480 ms `--ease-out-expo`, `once: true` |
| Marquesina | Velocidad base lineal; acelera levemente con la velocidad de scroll | `Observer`/`ScrollTrigger.getVelocity()` limitado con `gsap.utils.clamp` |
| Cifras del hero | Conteo a la cifra final (solo landing) | 900 ms `--ease-out-expo`, una vez |

Movimiento reducido: sin `pin` ni `scrub`; las secciones se muestran completas; revelados reemplazados
por fundidos de 200 ms; órbitas y marquesina quietas; cifras ya finales.

Rendimiento: `will-change` solo durante la animación; nada anima propiedades de layout; las estrellas son
un único lienzo o un fondo estático, no cientos de nodos animados.

## 6. Prototipos en Figma

- **04 · App · Escritorio**: Reportes → «Exportar cuenta de cobro PDF» → vista previa → «Descargar PDF» →
  generando (avanza solo a los 1,5 s) → listo con aviso. «Cancelar» vuelve a Reportes.
- **06 · Responsive**: Actividades (móvil) → toca el cronómetro del dock → hoja del cronómetro sube
  (Smart Animate, `--ease-drawer` 500 ms) → «Cerrar» la baja. Dashboard (móvil) → «Más» → hoja «Más».

Figma no reproduce todo (bucles lineales, resortes, sincronía con el reloj); esos casos quedan descritos
en esta especificación y en las láminas de la página 07.

## 7. Revisión antes de implementar (fase 2)

Pasar cada animación por `review-animations` y el rendimiento por `animation-performance`: perfil de
60 fps en Chrome DevTools, revisión a 2–5× de duración para afinar la sensación y prueba real con
`prefers-reduced-motion: reduce`.
