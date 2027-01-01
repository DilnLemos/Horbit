---
name: Horbit
description: Registro de horas y cuentas de cobro para independientes. Every hour has value.
colors:
  ground: "#0b1020"
  rail: "#10182f"
  surface: "#131b31"
  raised: "#1a2440"
  hover: "#202b4a"
  line: "#222b45"
  line-strong: "#334063"
  ink: "#e9ecf5"
  ink-2: "#aeb6cc"
  ink-3: "#8c95b0"
  on-brass: "#1a1306"
  brass: "#d9a441"
  brass-light: "#f0c878"
  brass-deep: "#3a2c12"
  danger: "#f2726f"
  success: "#5fcb8f"
  info: "#7c9cff"
  company-1: "#7c9cff"
  company-2: "#4fd1c5"
  company-3: "#f6ad55"
  company-4: "#f687b3"
  company-5: "#9ae66e"
  company-6: "#b794f4"
  company-7: "#fc8181"
  company-8: "#63b3ed"
  paper: "#f7f5f0"
  paper-ink: "#1b2033"
typography:
  display:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 4.4vw, 4rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.036em"
    fontVariation: "'wdth' 112"
  display-close:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 7vw, 6rem)"
    fontWeight: 800
    lineHeight: 0.94
    letterSpacing: "-0.036em"
    fontVariation: "'wdth' 112"
  headline:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2rem, 3.6vw, 3rem)"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "-0.012em"
  title-sm:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.55
  body:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.09em"
    fontVariation: "'wdth' 115"
  numeral:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "'tnum'"
  numeral-timer:
    fontFamily: "Archivo Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
    fontFeature: "'tnum'"
rounded:
  track: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  btn-landing: "10px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
components:
  button-primary:
    backgroundColor: "{colors.brass}"
    textColor: "{colors.on-brass}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.brass-light}"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.hover}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-ghost-hover:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-sm:
    padding: "0 12px"
    height: "32px"
  icon-button:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
    size: "32px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
    height: "40px"
  segmented:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "3px"
  segmented-option-active:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 14px"
  status-pill:
    rounded: "{rounded.full}"
    padding: "2px 10px"
    typography: "{typography.body-sm}"
  nav-item:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  nav-item-active:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  dialog:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
  timer-block:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "16px"
  timer-block-live:
    backgroundColor: "{colors.brass-deep}"
    textColor: "{colors.brass-light}"
    rounded: "{rounded.xl}"
    padding: "16px"
  toast:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
---

# Design System: Horbit

<!-- Registrado a partir del código construido (frontend/src) el 2026-12-02. Donde el documento previo docs/design/design-system.md difiere, manda el código; las diferencias se anotan en línea. -->

## Overview

**Creative North Star: "Efemérides nocturna"**

Horbit se lee como una tabla astronómica del trabajo: cada hora de cada día tiene un valor consultable. La superficie es un cielo de tinta azul (nunca negro puro), con un único tema oscuro (ADR-014). La estructura se hace con reglas de 1 px y tonos de fondo escalonados, como una tabla impresa, y sobre ella aparecen tres tipos de señal: el latón para lo que está vivo o vale dinero, los colores de empresa como series de datos y los grises de tinta para todo lo demás.

Hay dos superficies con densidades distintas. **Operate** (la app en `/app`) es densa y tranquila: texto base de 15 px, cifras tabulares en todas partes, una barra lateral fija y paneles con borde fino; su único elemento animado con intención es el cronómetro en marcha. **Persuade** (la portada y el acceso) usa la misma paleta y la misma familia tipográfica pero sube la escala: titulares condensados de hasta 112 px, secciones de pantalla completa alternando `ground` y `rail`, y un momento de autor (el dial del día) en el héroe.

La geometría de órbita (planeta blanco, anillo de latón inclinado −24°, satélite de latón) es la firma: aparece en el logotipo, en los estados vacíos, en el panel decorativo del acceso y, como dial de 24 horas, en el héroe de la portada.

**Key Characteristics:**
- Un solo tema oscuro en tinta azul; profundidad por tono, no por sombra.
- Latón escaso y con significado: vivo, dinero, acción principal.
- Planificado en trazo discontinuo, trabajado en relleno sólido, en todas las vistas.
- Una sola familia (Archivo Variable) usando peso y ancho; cifras tabulares para horas y dinero.
- Reglas de 1 px como andamio; las sombras solo para lo que flota.

## Colors

Cielo nocturno de tinta azul en cinco escalones, tres tintas grises azuladas, un latón con tres tonos y ocho colores de empresa reservados a los datos.

### Primary
- **Latón** (`brass`): fondo del botón primario (texto `on-brass`, 8,2:1), punto «en marcha», línea «ahora» del calendario, anillo de foco, `accent-color` y `caret-color`, etiqueta del KPI de ingresos, día de hoy en el calendario.
- **Latón claro** (`brass-light`): hover del botón primario y todas las cifras vivas o de dinero sobre fondo oscuro (cronómetro, ingresos del período, totales), pestaña móvil activa.
- **Latón profundo** (`brass-deep`): fondo del bloque del cronómetro en marcha (al 60 % en la barra lateral, opaco en la barra móvil) y del aviso de bienvenida (al 35 %), siempre con borde `brass` al 35–45 %.

### Secondary
- **Paleta de empresa** (`company-1` … `company-8`): azul órbita, turquesa, ámbar, rosa, lima, violeta, coral y celeste. La define el backend (`COMPANY_COLORS`) y valida que cada empresa use una de ellas. Son las series de datos: punto de empresa (un planeta pastel, ADR-022), pistas de la franja de efemérides, bloques del calendario y barras de «Por empresa».

### Tertiary
- **Estados** (`danger`, `success`, `info`): error y peligro, entregada y aviso correcto, en aprobación. Las píldoras usan el color al 15 % de fondo y el color pleno de texto. Los mensajes de error de formulario usan `danger` al 10 % de fondo, borde al 40 % y texto rosa claro `#ffb4b2` (valor literal, sin token).

### Neutral
- **Suelo** (`ground`): fondo de página y `theme-color`. También es el color del texto sobre los bloques trabajados del calendario.
- **Raíl** (`rail`): barra lateral, barra superior y pestañas móviles, cabecera fija del calendario, secciones alternas y pie de la portada, panel decorativo del acceso.
- **Superficie** (`surface`): campos, control segmentado, bloque del cronómetro en reposo, filas de la franja de efemérides, hover de filas y enlaces (al 60 %), esqueletos de carga.
- **Elevado** (`raised`): diálogos, avisos, botón secundario, opción activa del segmentado, sección activa de la navegación, fila de hoy en la franja.
- **Hover** (`hover`): hover del botón secundario.
- **Línea** (`line`): reglas, divisores, rejilla del calendario, bordes de panel.
- **Línea fuerte** (`line-strong`): bordes de controles, diálogos y avisos, encabezado de tabla, scrollbar. El hover de bordes de control usa `#44527a` como literal, sin token.
- **Tinta** (`ink`, `ink-2`, `ink-3`): texto principal (16:1), secundario (9,3:1) y metadatos o etiquetas (6,4:1).
- **Papel** (`paper`, `paper-ink`): solo la maqueta de la cuenta de cobro en la portada, que imita el PDF impreso.

### Named Rules
**La Regla del Latón.** El latón marca solo lo vivo (cronómetro en marcha, hoy, la línea «ahora»), el dinero (ingresos, importes, totales) y la acción principal de cada pantalla. Si algo en latón no está en marcha, no es dinero y no es la acción principal, sobra.

**La Regla de las Series.** Los colores de empresa solo representan datos de esa empresa. No decoran, no marcan estados y no se usan como acento de interfaz.

## Typography

**Display Font:** Archivo Variable (con `ui-sans-serif, system-ui, sans-serif`)
**Body Font:** Archivo Variable
**Label Font:** Archivo Variable, ancho expandido

**Character:** Una sola grotesca técnica autoalojada (`@fontsource-variable/archivo`, eje `wdth`, latín precargado) trabajada en dos direcciones: condensada y apretada en los titulares de la portada, expandida y espaciada en las etiquetas de almanaque. Las cifras tabulares alinean horas y dinero en columna.

### Hierarchy
- **Display** (800, `clamp(2.25rem, 4.4vw, 4rem)`, 0,98, tracking −0,036em, ancho 112 %): titular del héroe de la portada.
- **Display de cierre** (800, `clamp(2.75rem, 7vw, var(--text-display))` hasta 96 px, 0,94, tracking −0,036em, ancho 112 %): el lema «Cada hora tiene valor.» al final de la portada. El panel del acceso aún usa una versión condensada (36 px, 600, ancho 88 %).
- **Headline** (800, `clamp(2rem, 3.6vw, 3rem)`, 1,05): títulos de sección de la portada (Display L del sistema).
- **Title** (600, 24 px, tracking −0,012em): título de pantalla en la app (`PageHeader`); el acceso usa 30 px.
- **Title pequeño** (600, 18 px): títulos de diálogo, de estado vacío y del aviso de bienvenida.
- **Body** (400, 15 px, 1,5): texto base de la app; la portada sube a 17–18 px en entradillas, con medidas de 30–34 rem.
- **Body pequeño** (400–500, 13 px): metadatos, etiquetas de campo (500, `ink-2`), ayudas y errores, píldoras, subtítulos.
- **Label** (600, 11 px, tracking 0,09em, ancho 115 %, mayúsculas): encabezados de tabla, títulos de panel del dashboard, nombres de KPI, días de la semana del calendario, estado del cronómetro.
- **Numeral** (600, 28 px, 1, −0,02em, tabulares): KPI del dashboard y cronómetro de la barra lateral.
- **Numeral del cronómetro** (600, 56 px, tabulares): pantalla del cronómetro en móvil.

### Named Rules
**La Regla Tabular.** Toda cifra que se compara o cambia (horas, importes, fechas en columna, cronómetro, ejes) lleva cifras tabulares (`tnum`). Los campos de entrada también.

**La Regla del Ancho.** El eje de ancho se expande en los titulares display de la portada (112 %) y en las etiquetas en mayúsculas (115 %), el aire de encabezado de almanaque. El texto corrido queda en ancho normal.

## Layout

**Operate (app).** Barra lateral fija de 248 px desde `lg` (1024 px) con logotipo, bloque del cronómetro, navegación y cuenta al pie. Por debajo de `lg`: barra superior de 56 px y, fija abajo, la barra del cronómetro en marcha más cuatro pestañas de 64 px (Inicio, Cronómetro, Calendario, Más), con `safe-area-inset-bottom`. El contenido vive en un contenedor de 1280 px como máximo, con márgenes de 16 / 24 / 40 px (móvil / `sm` / `lg`) y 24–36 px de relleno vertical. Las pantallas apilan bloques con 32 px de separación; las rejillas de paneles usan 24 px de hueco y pasan a dos columnas en `xl`. Ritmo base de 4 px (4, 8, 12, 16, 20, 24, 32, 40). Las tablas de escritorio se convierten en listas por debajo de `md`.

**Persuade (portada).** Contenedor de 1200 px con márgenes de 20 / 32 px, cabecera fija de 64 px. Cada sección ocupa al menos una pantalla (`100svh`; el cierre 70 %), separadas por reglas `line` al 70 % y alternando fondo `ground` y `rail`. Composiciones asimétricas a dos columnas en `lg` (1,05 : 1, 0,8 : 1,2).

**Acceso.** Dos columnas desde `lg`: formulario de 384 px de ancho a la izquierda, panel de órbitas decorativo a la derecha sobre `rail`.

## Elevation & Depth

Sistema plano de capas tonales: la profundidad se lee por el paso `ground → rail → surface → raised`, y la separación por reglas de 1 px. Solo flota lo que tapa contenido.

### Shadow Vocabulary
- **Flotante** (`box-shadow: 0 12px 32px -8px rgb(2 5 15 / 0.55)`): diálogos, avisos y la etiqueta emergente de las barras diarias.
- **Fondo de diálogo** (`background: rgb(5 8 18 / 0.72)`): telón del `<dialog>` nativo.
- **Marco de producto** (`0 40px 80px -32px rgb(2 5 15 / 0.8)`): solo la maqueta de la app en la portada.
- **Canto de bloque** (`0 1px 0 rgb(0 0 0 / 0.25)`): bloques trabajados del calendario, para despegarlos de la rejilla.

### Named Rules
**La Regla de lo Plano.** Lo que está en la página no lleva sombra; se separa con una regla o un cambio de tono. La sombra se reserva para diálogos, avisos y etiquetas emergentes.

## Shapes

Esquinas suaves y pequeñas que crecen con el tamaño del contenedor: 3–5 px en pistas y bloques de datos (franja de efemérides, bloques del calendario), 6 px en botones de icono, opciones del segmentado y esqueletos, 8 px en botones, campos, avisos y mensajes, 12 px en paneles, diálogos, bloque del cronómetro y estados vacíos, 16 px solo en las tarjetas de pasos y el marco de producto de la portada, y círculo completo en píldoras, puntos de empresa, avatar y punto «en vivo». Los bordes son siempre de 1 px; el discontinuo está reservado a lo planificado y al contorno del estado vacío. El botón de la portada usa 10 px frente a los 8 px de la app (deriva, ver abajo).

## Components

### Buttons
Directos y compactos; la presión se siente con un leve hundimiento.
- **Shape:** esquinas de 8 px; alto 40 px (`md`) o 32 px (`sm`), relleno lateral 16 / 12 px, 600 de peso, icono a 8 px del texto.
- **Primary:** latón con texto `on-brass`; una sola acción principal por pantalla (iniciar o detener el cronómetro, crear, guardar).
- **Secondary:** `raised` con borde `line-strong`. **Ghost:** sin fondo, texto `ink-2`. **Danger:** sin fondo, borde `danger` al 60 %, texto `danger`; hover al 10 %.
- **Hover / Active:** cambio de fondo en 120 ms con la curva exponencial; `active` escala a 0,97.
- **Focus:** anillo de latón de 2 px con 2 px de separación (global).
- **Disabled / Loading:** 50 % de opacidad y sin puntero; en carga el botón se deshabilita, marca `aria-busy` y sustituye el icono por un spinner.
- **Botón de icono:** 32 px, esquinas de 6 px, `ink-2` que pasa a `ink` sobre `raised`; siempre con `aria-label` y `title`.
- **Portada:** botones de 48 px de alto y 24 px de relleno; en punteros finos, el hover sube 1 px.

### Chips (píldoras de estado)
- **Style:** píldora completa, 13 px, 500, con punto de 6 px; fondo al 15 % del color de estado y texto del color: Pendiente en tinta, En curso en latón, En aprobación en `info`, Entregada en `success`, Cancelada en `danger`.

### Cards / Containers
- **Corner Style:** 12 px.
- **Background:** transparente o `surface` al 40 %; el aviso de bienvenida usa `brass-deep` al 35 % con borde latón al 35 %.
- **Shadow Strategy:** ninguna (Regla de lo Plano).
- **Border:** 1 px `line`.
- **Internal Padding:** 20 px (paneles) o 16 px (bloque del cronómetro); los títulos de panel son `label` en `ink-2` con la acción secundaria a la derecha como enlace de 13 px.

### Inputs / Fields
- **Style:** fondo `surface`, borde 1 px `line-strong`, esquinas de 8 px, alto mínimo 40 px (44 px en el acceso), 15 px, tabulares en `Input`. Desplegables, fechas y horas usan los controles propios (`Select`, `DateField`, `TimeField`; ADR-020), no los nativos.
- **Label:** visible siempre, 13 px 500 `ink-2`, 6 px sobre el control; ayuda en `ink-3` enlazada con `aria-describedby`.
- **Hover / Focus:** el borde pasa a `#44527a`; en foco, borde y anillo de latón (2 px, 1 px de separación). Transición de 120 ms.
- **Error / Disabled:** `aria-invalid` pone el borde en `danger` y el mensaje (13 px, `danger`, `role="alert"`) sustituye a la ayuda; deshabilitado al 55 % y cursor prohibido. Los errores sin campo van en un bloque `danger` al 10 % con borde al 40 %.

### Navigation
- **Barra lateral:** elementos de 40 px, 15 px, icono de 18 px. Normal en `ink-2` con icono `ink-3`; hover sobre `surface`; activo en `raised`, 600 y texto `ink`; el icono activo hoy sale en latón, una excepción a la Regla del Latón que no debe extenderse.
- **Pestañas móviles:** cuatro celdas de 64 px, icono de 20 px sobre etiqueta de 12 px; activa en `brass-light`. «Más» abre un diálogo con el resto de secciones.
- **Portada:** enlaces de 15 px en `ink-2` con un subrayado que se dibuja desde la izquierda (180 ms, solo `transform`) en punteros finos; enlaces del pie con 44 px de alto.
- **Saltar al contenido:** enlace latón visible al recibir foco, en la app y en la portada. Al cambiar de sección, el foco pasa al `<main>`.

### Control segmentado
Grupo con borde `line` sobre `surface` y 3 px de relleno; cada opción (13 px, 500) es un botón con `aria-pressed`. La activa pasa a `raised`, 600 y `ink`.

### Diálogo y avisos
- **Diálogo:** `<dialog>` nativo, `raised`, borde `line-strong`, 12 px, sombra flotante; anchos de 448 / 576 / 768 px. Cabecera y pie separados por reglas, relleno de 24 px; el pie alinea acciones a la derecha (fantasma + principal o peligro). Atrapa el foco, cierra con Esc o clic en el telón, enfoca el primer campo y devuelve el foco al abrir. La confirmación destructiva puede exigir escribir un texto.
- **Aviso (toast):** `raised`, borde `line-strong`, 8 px, sombra flotante, icono de 16 px en `success` o `danger`; aparece en 180 ms. Máximo tres; 4 s (éxito, `role="status"`) o 7 s (error, `role="alert"`). Abajo a la derecha en escritorio, sobre las pestañas en móvil.

### Estados de datos
- **Carga:** esqueletos `surface` con `pulse`, del tamaño del contenido final.
- **Vacío:** contorno discontinuo `line-strong` de 12 px, glifo de órbita, título de 18 px, texto `ink-2` y una acción que invita a empezar.
- **Error:** bloque `danger` al 10 % con borde al 40 %, `role="alert"` y «Reintentar».

### Cronómetro (firma de Operate)
- **En reposo:** bloque `surface` con etiqueta «Cronómetro», `00:00:00` en `ink-3` y el botón primario «Iniciar cronómetro».
- **En marcha:** bloque `brass-deep` al 60 % con borde latón al 45 %, punto latón que pulsa cada 2 s, cifras en `brass-light` con `role="timer"`, actividad y empresa debajo, y «Detener y guardar» como primario. En móvil se convierte en una barra fija sobre las pestañas y en una pantalla con cifras de 56 px.

### Franja de efemérides y calendario (firma de datos)
- **Franja:** siete filas (hoy arriba, sobre `raised`) de 28 px con una rejilla de 24 horas en `line-strong` al 55 %. Lo trabajado es una pista sólida en el color de la empresa; lo planificado, un contorno discontinuo de la empresa; un registro en marcha lleva contorno latón y pulsa. Cada fila tiene su lista equivalente para lectores de pantalla y una leyenda.
- **Calendario semanal y diario:** lo planificado es un bloque con borde discontinuo del color de empresa y relleno al 12 % (5 % y 65 % de opacidad si ya se registró), texto `ink`. Lo trabajado es un bloque sólido del color de empresa con texto `ground`, ocupando el 68 % derecho de la columna para no tapar lo planificado. La línea «ahora» es latón de 2 px con punto. Hoy se marca en latón en la cabecera.
- **Mes:** misma lógica, planificado al 10 %.

### KPI y tablas
- **KPI:** lista de definición entre reglas superior e inferior, con separadores verticales; nombre en `label` `ink-3` y cifra en `numeral`. El KPI de ingresos lleva el nombre en latón y la cifra en `brass-light`, con las horas facturables debajo.
- **Tablas:** encabezado `label` `ink-3` sobre regla `line-strong`, filas separadas por `line`, hover de fila `surface` al 60 %, cifras alineadas a la derecha y tabulares; las canceladas pasan a `ink-3`.
- **Formato es-CO:** dinero `$ 1.234.567` (punto de miles, coma decimal, sin decimales en COP salvo centavos reales; `US$` y `€` siempre con dos); duraciones «2 h 30 min», relojes `2:30:05`, cronómetro `01:12:47`, fechas `26/11/2026` y «Jueves 26 de noviembre». La interfaz solo presenta importes calculados por el backend.

### Movimiento
- **Curva:** `cubic-bezier(0.22, 1, 0.36, 1)` (`ease-out-expo`), la misma que la `CustomEase` de GSAP en la portada.
- **Duraciones:** 120 ms en hover, presión y campos; 180 ms en avisos, subrayados y el «+» de las preguntas; 240 ms en la entrada del diálogo (sube 8 px y escala desde 0,98). Se anima `transform`, `opacity` y color; nada de layout.
- **Lo vivo:** el punto «en marcha» pulsa (2 s), solo con `motion-safe`.
- **Portada:** entrada del héroe una sola vez por CSS (600 ms, escalonada 70 ms); el dial dibuja sus arcos (900 ms), el satélite da una vuelta por minuto y el reloj central cuenta de verdad, con un botón «Pausar animación»; GSAP + ScrollTrigger trazan una vez las pistas de la franja del marco de producto (`scaleX`, 700 ms, escalonado 35 ms).
- **Reducción de movimiento:** `prefers-reduced-motion: reduce` lleva animaciones y transiciones a 0,01 ms en todo el sitio, anula la entrada del héroe y el dial, oculta el botón de pausa y no registra el momento GSAP; el estado final queda visible desde el principio.

### Accesibilidad
Foco visible global con anillo latón de 2 px; objetivos táctiles de 44 × 44 px en punteros gruesos (`touch-target` en botones, botones de icono, segmentado, enlaces de la barra lateral y el cierre del aviso; 44 px fijos en el acceso y el pie de la portada); botones de icono y gráficos con nombre accesible (`aria-label`, `figcaption`, listas `sr-only` con «Planificado:» y «Trabajado:» antes del texto visible); errores enlazados por `aria-describedby` y anunciados; `color-scheme: dark`, selección en latón al 35 %, barras de desplazamiento finas.

## Do's and Don'ts

### Do:
- **Do** reserva el latón para lo vivo, el dinero y la acción principal (La Regla del Latón).
- **Do** dibuja lo planificado con borde discontinuo y relleno tenue del color de empresa, y lo trabajado como bloque sólido, en cualquier vista nueva que muestre tiempo.
- **Do** usa cifras tabulares en toda cifra de horas, dinero o fechas en columna, y formatea con las funciones es-CO existentes.
- **Do** separa con reglas de 1 px (`line`) y escalones de tono; reserva la sombra flotante para diálogos, avisos y etiquetas emergentes.
- **Do** da a cada control los estados normal, hover, foco latón, activo, deshabilitado y carga, y a cada bloque de datos sus estados de carga, vacío y error.
- **Do** aplica `touch-target` a todo control interactivo nuevo y nombre accesible a todo botón de icono.
- **Do** anima solo `transform`, `opacity` y color con `ease-out-expo` en 120 / 180 / 240 ms, y comprueba la variante con movimiento reducido.

### Don't:
- **Don't** uses colores de empresa como acento de interfaz ni el latón como decoración.
- **Don't** añadas un tema claro ni fondos negros puros; el suelo es `ground`.
- **Don't** pongas sombras en paneles ni tarjetas que viven en la página.
- **Don't** introduzcas una segunda familia tipográfica; el contraste se hace con peso y ancho de Archivo.
- **Don't** muestres el PDF de cobro como factura electrónica, tampoco en maquetas.
- **Don't** inventes testimonios, logos de clientes, cifras de uso ni precios en la portada.
