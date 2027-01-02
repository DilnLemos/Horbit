# Sistema de diseño — Horbit

Fuente visual: Figma «Horbit — Wireframes alta fidelidad» (`https://www.figma.com/design/4W5aGOZD31VzC9GcG2zSXP`). Páginas: **Sistema** (tokens, tipografía, componentes), **App** (dashboard, calendario semanal y cronómetro móvil) y **Portada**.
Implementación: `frontend/src/styles/global.css`, con los tokens en `@theme` de Tailwind v4.

## Idea

**Efemérides nocturna.** Horbit se lee como una tabla astronómica de tu trabajo: cada hora de cada día tiene un valor que se puede consultar. Lo que rechazamos es el tablero gris de tarjetas con un acento neón.

- **Escena de uso.** Un profesional independiente trabaja todo el día frente a herramientas oscuras (editores de video, IDE, Figma). Horbit queda abierto a su lado durante horas. Por eso el tema es oscuro, con tinta azul en vez de negro puro, y no hay tema claro. Es decisión del equipo, documentada en el ADR-014.
- **Tres reglas que no se rompen:**
  1. **Latón solo para lo vivo o lo que vale dinero:** cronómetro en curso, acción principal de cada pantalla, ingresos y la línea «ahora».
  2. **Planificado = trayectoria discontinua; trabajado = pista sólida.** En el calendario, el dashboard y la leyenda. Lo planificado nunca se cobra (principio de producto 2).
  3. **Los colores de empresa son las series de datos.** No decoran nada más.
- **Movimiento característico:** la **franja de efemérides**, una semana de 7 filas por horas en la que el trabajo real aparece como pistas de color de empresa sobre la rejilla. La geometría de órbita aparece en el logotipo (planeta Solar con anillo inclinado, sin luna; ADR-022), el anillo del cronómetro móvil y el héroe animado de la portada.

## Color

| Token | Hex | Uso |
|---|---|---|
| `bg-ground` | `#0B1020` | Fondo de página |
| `bg-rail` | `#10182F` | Barra lateral, pestañas móviles, banda de la portada |
| `bg-surface` | `#131B31` | Paneles, controles segmentados, fila de hoy |
| `bg-raised` | `#1A2440` | Popovers, diálogos, elemento activo, botón secundario |
| `bg-hover` | `#202B4A` | Hover de filas y botones |
| `line-subtle` | `#222B45` | Reglas, divisores, rejilla |
| `line-strong` | `#334063` | Bordes de controles y popovers |
| `ink-primary` | `#E9ECF5` | Texto principal (16:1 sobre el fondo) |
| `ink-secondary` | `#AEB6CC` | Texto secundario (9,3:1) |
| `ink-muted` | `#8C95B0` | Etiquetas y metadatos (6,4:1; ≥ 5,1:1 en todas las superficies) |
| `brass-500` | `#D9A441` | Vivo y primario (fondo de botón con texto `#1A1306`, 8,2:1) |
| `brass-300` | `#F0C878` | Cifras de dinero y cronómetro sobre fondo oscuro |
| `brass-900` | `#3A2C12` | Fondo del bloque del cronómetro en curso |
| `danger` / `success` / `info` | `#F2726F` / `#5FCB8F` / `#7C9CFF` | Estados (error, entregada, en aprobación) |
| `company-1…8` | `#7C9CFF #4FD1C5 #F6AD55 #F687B3 #9AE66E #B794F4 #FC8181 #63B3ED` | Paleta automática de empresas (backend `COMPANY_COLORS`) |

Bloques del calendario: relleno del color de empresa al 22 % sobre el fondo; el texto principal queda por encima de 9,5:1. Lo planificado usa relleno al 8 % y borde discontinuo al 90 %. Las píldoras de estado usan fondo al 14 % y texto del color (≥ 4,98:1). Todas las combinaciones se verificaron con la fórmula WCAG 2.x.

## Tipografía

**Archivo** variable (pesos 100–900 y eje de ancho `wdth` 62–125), autoalojada con `@fontsource-variable/archivo`. Es una sola familia de grotesca técnica: las cifras tabulares (`font-variant-numeric: tabular-nums`) alinean horas y dinero en columna, y el ancho expandido da a las etiquetas el aire de encabezado de almanaque.

| Estilo | Tamaño / interlineado | Peso | Notas |
|---|---|---|---|
| Display XL (portada) | 96 / 0,94 | 800, `wdth` 112 | tracking -0,036em |
| Display L | 48 / 1,05 | 800 | |
| Heading L | 24 / 1,25 | 600 | títulos de pantalla |
| Heading M | 18 / 1,3 | 600 | títulos de panel |
| Body M | 15 / 1,5 | 400 | texto base de la app |
| Body S | 13 / 1,45 | 400 | metadatos y tablas |
| Label caps | 11 / 1,2 | 600, `wdth` 115 | mayúsculas, tracking 0,09em |
| Numeral XL | 40 / 1 | 600 | KPI y cronómetro, tabulares |
| Numeral M | 20 / 1,1 | 500 | |

## Espacio, radios, profundidad

- Espaciado base de 4 px: 4, 8, 12, 16, 24, 32, 48. Contenido con margen de 40 px en escritorio y 20 px en móvil.
- Radios: 6 (controles pequeños), 8 (botones y entradas), 12 (popovers y diálogos), 999 (píldoras).
- Profundidad: solo los popovers y diálogos flotan, con sombra `0 12px 32px -8px rgb(2 5 15 / .55)`. Todo lo demás se separa con reglas de 1 px, como en una tabla. No usamos tarjetas como andamio de página.

## Movimiento

- Duraciones: 120 ms (hover y press), 180 ms (popover y menú), 240 ms (diálogo y panel). Salida un 20 % más rápida que la entrada.
- Curva: `cubic-bezier(0.22, 1, 0.36, 1)`, una ease-out exponencial. Se anima `transform` y `opacity` (y `clip-path` en el héroe).
- Momento de autor, uno por superficie: en la portada, las órbitas que se trazan y el satélite de latón que recorre su anillo (GSAP + ScrollTrigger); en la app, el segundero del cronómetro, que no lleva animación decorativa.
- `prefers-reduced-motion: reduce` desactiva todas las animaciones no esenciales y deja el estado final visible desde el inicio.

## Componentes

Botón (primario de latón, secundario, fantasma, peligro), elemento de navegación (normal o activo), píldora de estado de actividad, control segmentado, campo de texto con etiqueta y error, selector, diálogo de confirmación, popover, tabla con reglas, franja de efemérides, rejilla semanal, cronómetro (bloque lateral y pantalla móvil), estado vacío con acción, aviso (toast), logotipo.

Estados obligatorios en cada control: normal, hover, foco visible (anillo de latón de 2 px con separación de 2 px), activo, deshabilitado y cargando. Los datos tienen además estado vacío y de error.

## Superficies del navegador

Selección de texto en latón al 35 %, `caret-color` latón, barras de desplazamiento finas en `line-strong`, `color-scheme: dark`, subrayado de enlaces con `text-underline-offset: 3px`, cifras tabulares en tablas y KPI.
