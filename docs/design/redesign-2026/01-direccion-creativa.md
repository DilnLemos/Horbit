# Horbit · Rediseño 2026 — Dirección creativa

> Fase 1 (diseño). Este documento acompaña al archivo de Figma
> «HORBIT — Rediseño 2026 · Spatial Brutalism». Ningún cambio de código hasta que el usuario apruebe la
> propuesta. Sustituye al mundo descrito en `DESIGN.md` («Efemérides nocturna») cuando se implemente.

## 1. Lo que hay hoy (inventario)

| Pieza | Hoy | Qué se conserva | Qué cambia |
|---|---|---|---|
| Stack | Astro 7 estático + React 19 + Tailwind 4 + TanStack Query + React Router 8 + RHF/Zod + GSAP (solo landing) | Todo. Sin cambios de arquitectura | GSAP + ScrollTrigger también en la app, cargado solo donde se usa |
| Rutas | `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/404`, `/app/{dashboard,activities,calendar,companies,reports,settings}` | Todas, con sus URL | Solo la piel |
| Shell | Barra lateral 248 px (logo, bloque cronómetro, 6 enlaces, cuenta); móvil: barra superior + 4 pestañas (Inicio, Cronómetro, Calendario, Más) | Modelo de navegación y accesos | Marco «espacio» + hoja «papel»; dock móvil en píldora |
| Dashboard | KPI (hoy, semana, mes, ingresos), franja de efemérides 7×24 h, horas por día, por empresa, próximos bloques, actividades por estado | Todos los datos y su origen (`GET /dashboard`) | Firma: «Tu órbita» (empresas como planetas) |
| Empresas | Tarjetas con tarifa, horas del mes, importe; diálogo de detalle (editar, archivar, eliminar) | Funciones y diálogo | Tarjeta-planeta con color de empresa |
| Actividades | Tabla con estado editable en línea, horas, importe, límite, play; filtros por estado/empresa, búsqueda; detalle en diálogo (`?id=`) | Todo | Filas «billete», fases lunares, panel lateral de detalle |
| Calendario | Mes/semana/día; planificado discontinuo, trabajado sólido, línea «ahora» | Regla planificado vs trabajado | Bloques-pegatina con contorno de tinta; «ahora» en Solar |
| Reportes | Filtros empresa+período, resumen por actividad, detalle de registros, exportar PDF | Todo; el PDF lo genera el backend | Vista previa como «cuenta de cobro» con borde troquelado |
| Configuración | Perfil, Cobro, Tiempo y calendario, Contraseña, Sesión | Campos y reglas | Secciones en tarjetas con índice lateral |
| Estados | Esqueletos `pulse`, vacío con glifo de órbita, error con «Reintentar», toasts | Semántica y ARIA | Nuevo vocabulario visual |
| Tokens | Tema oscuro tinta azul + latón; Archivo Variable | — | Se reemplazan (ver §4) |

Componentes conectados a datos reales (no se tocan por dentro): `TimerProvider`, `api/hooks.ts`,
`session.tsx`, formularios (RHF + Zod), `lib/*` (formato es-CO, zonas, períodos). El rediseño vive en
`ui/*`, en las vistas de `features/*` y en `styles/global.css`.

Restricción de datos: los ocho colores de empresa los valida el backend (`COMPANY_COLORS`). El rediseño
**no cambia el contrato**: el frontend traduce cada valor guardado a su color de pegatina (tabla en §4.2).

## 2. Investigación

### SLUSH (Refero Styles, ficha en `frontend/web-references/SLUSH-REFERO.md` + web real)
- Display enorme y aplastado (Lateral 800, interlineado 0,75–0,80): las palabras se vuelven objetos.
- Paleta de pegatinas: seis colores saturados que se usan como relleno, nunca como acento tímido.
- Contorno negro de 1 px en todo lo interactivo: sensación de recorte a mano. Píldoras en nav y botones.
- Hojas redondeadas (≈40 px) que se apilan sobre un marco negro y se deslizan una sobre otra al hacer scroll.
- Cintas de marquesina; pegatinas giradas que flotan alrededor del titular; CTA en negro o contorno negro.
- Sin sombras ni degradados en superficies.

### DIAGRAM (One Page Love, captura completa en la investigación)
- Universo oscuro casi negro con polvo de estrellas; anillos de órbita concéntricos.
- Cada producto es un planeta: el sistema solar **es** el mapa de producto.
- Tarjetas bento de 24 px de radio, tono sobre tono, con luz cenital (borde superior más claro) y viñeta
  ilustrada en cada una. Profundidad por capas, no por bordes.
- Cada sección abre con su planeta-icono, un titular, una línea y una píldora.

### Qué se adapta y qué no
| Tomamos | De | Para |
|---|---|---|
| Display aplastado, tracking 0, interlineado 0,90 | SLUSH | Títulos de pantalla, cifras grandes, cronómetro |
| Paleta de pegatinas como relleno | SLUSH | Empresas (serie de datos) y pegatinas de estado vacío |
| Contorno de tinta 1,5 px en lo interactivo | SLUSH | Botones secundarios, campos, tarjetas de empresa, bloques del calendario |
| Hoja redondeada sobre marco negro | SLUSH | Estructura de la app: marco «espacio» + hoja «papel» |
| Marquesina | SLUSH | Solo en landing y acceso |
| Sistema solar como mapa | DIAGRAM | Firma del dashboard: «Tu órbita» |
| Tarjetas espaciales con luz cenital | DIAGRAM | Cronómetro, órbita, panel de acceso, momentos de identidad |
| Polvo de estrellas, anillos | DIAGRAM | Solo en el marco y en tarjetas espaciales, nunca detrás de datos |
| **No** tomamos | | Sombras duras desplazadas, degradados en superficies, texto en degradado, pegatinas giradas dentro de zonas de datos, glow de neón |

## 3. Tesis

**«Cada empresa es un planeta; cada hora, una vuelta.»** El trabajo del mes se lee como un sistema solar
que el usuario construye hora a hora. El espacio (DIAGRAM) es el marco donde vive la identidad; el papel
(SLUSH) es la hoja donde se trabaja y se cobra. Lo que está vivo arde en Solar.

- **Marco espacio**: navegación, cronómetro, órbita, acceso. Oscuro, profundo, con estrellas.
- **Hoja papel**: datos, formularios, tablas, calendario, reportes. Clara, nítida, impresa, con contornos
  de tinta. Lo que se cobra se lee como un documento.
- **Movimiento orbital** con propósito: el cronómetro en marcha gira; los planetas solo se mueven cuando
  cambian los datos (y orbitan sin parar únicamente en acceso y landing); los estados cambian de fase como la luna.

Escena de uso (decide claro/oscuro): independientes en Colombia, en escritorio durante el día, con luz natural
y jornadas que se alargan de noche. La hoja clara rinde con luz de día y en tablas densas; el marco oscuro
mantiene la identidad y descansa la vista alrededor del contenido.

## 4. Sistema

### 4.1 Color
| Rol | Token | Valor | Uso |
|---|---|---|---|
| Marco | `space/950` | `#07070B` | Fondo del marco y de la landing |
| Tarjeta espacial | `space/850` | `#15151D` | Cronómetro, órbita, panel de acceso |
| Tarjeta espacial elevada | `space/800` | `#1D1D27` | Hover y capas internas |
| Línea espacial | `space/700` | `#2A2A36` | Anillos y divisores sobre oscuro |
| Texto sobre espacio | `star/100` · `star/300` · `star/500` | `#F5F5F7` · `#B4B5C2` · `#80818F` | 18:1 · 8,8:1 · 4,6:1 |
| Hoja | `paper/50` «Luna» | `#F1F2F6` | Fondo de la hoja de trabajo |
| Superficie | `paper/0` | `#FFFFFF` | Tarjetas, campos, filas |
| Superficie hundida | `paper/100` | `#E5E7ED` | Cabecera de tabla, hover, pistas |
| Regla | `paper/200` | `#D0D3DC` | Divisores y rejilla |
| Tinta | `ink/900` · `ink/700` · `ink/500` | `#0D0D12` · `#3F4150` · `#636574` | 19:1 · 10:1 · 6:1 sobre blanco |
| **Solar** | `solar/500` | `#FF5A1F` | Lo vivo: cronómetro en marcha, «ahora», hoy, anillo de foco. Marca |
| Solar texto | `solar/700` | `#C23E0D` | Texto Solar sobre papel (5,7:1) |
| Peligro | `danger/600` · `danger/100` | `#C81E2A` · `#FFE2E0` | Errores y acciones destructivas |
| Éxito | `success/700` · `success/100` | `#0B7A55` · `#D6F5E7` | Entregada, guardado |
| Aviso | `warning/700` · `warning/100` | `#A84F00` · `#FFF0CC` | Límite cercano, avisos |

**Regla del Sol.** Solar solo marca lo que está vivo ahora (cronómetro en marcha, línea «ahora», día de hoy)
y el foco del teclado. No es un color de botón ni de decoración.

**Regla de la acción.** La acción principal es tinta (sobre papel) o blanca (sobre espacio). Ningún color
de marca hace de botón.

**Regla de las series.** Los ocho colores de pegatina son solo de empresas. Los estados usan fases lunares
y, por decisión del usuario del 2026-12-26 (F1-14), llevan color propio, siempre con texto e icono; las
prioridades, igual. Solar y los colores de empresa siguen reservados: ni estados ni prioridades los usan.
Tokens `--color-status-*` y `--color-priority-*` en `global.css`.

**Degradados.** Solo en objetos espaciales (sombreado de planetas, halo bajo la órbita). Nunca en texto,
botones ni superficies de trabajo.

### 4.2 Pegatinas de empresa (traducción del valor guardado)
Esta tabla rige en barras, calendario y tintes. Los planetas usan su propio pastel y tono profundo, con
textura y luz y sin órbita (ADR-022); los valores están en `frontend/src/app/lib/stickers.ts`.

| Guardado (backend) | Nombre | Pegatina | Tinte (planificado) |
|---|---|---|---|
| `#7C9CFF` | Voltio | `#6F7CFF` | `#E3E6FF` |
| `#4FD1C5` | Menta | `#2FD9B9` | `#D5F7F0` |
| `#F6AD55` | Sol | `#FFC633` | `#FFF2CC` |
| `#F687B3` | Chicle | `#FF8AD0` | `#FFE3F3` |
| `#9AE66E` | Lima | `#B4EF3E` | `#EDFBD1` |
| `#B794F4` | Lavanda | `#C5A6FF` | `#F0E8FF` |
| `#FC8181` | Rubí | `#FF5C7A` | `#FFE0E6` |
| `#63B3ED` | Cielo | `#4FC3FF` | `#DDF3FF` |

Texto sobre pegatina: siempre `ink/900` (≥5,6:1 en las ocho).

### 4.3 Tipografía
- **Display y cifras:** Big Shoulders Display (OFL, autoalojada). Black 900 / ExtraBold 800, interlineado
  0,90–0,96 (más apretado monta tildes, Ñ y ¿ sobre la línea anterior), tracking 0, mayúsculas en títulos de pantalla. Cifras altas y estrechas: horas, importes,
  cronómetro.
- **Interfaz:** Geist (OFL, autoalojada). 400/500/600, cifras tabulares en toda cifra comparable.
- Escala: Display XL 160/0,90 (landing) · Display L 96/0,92 · Display M 64/0,94 (título de pantalla) ·
  Display S 40/0,96 · Numeral XL 120 · Numeral L 56 · Numeral M 36 · Título 22/28 · Subtítulo 17/24 ·
  Cuerpo 15/22 · Cuerpo S 13/18 · Etiqueta 12/16 (600, +0,04em, mayúsculas) · Micro 11/14.

### 4.4 Forma, espacio, profundidad
- Radios: 8 (bloques pequeños) · 12 (campos, bloques del calendario) · 20 (tarjetas) · 28 (tarjetas espaciales)
  · 36 (hoja) · píldora (botones, chips, nav, búsqueda).
- Contornos: 1,5 px tinta en lo interactivo y en pegatinas; 1 px `paper/200` en reglas de tabla.
- Espaciado base 4: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 · 80.
- Rejilla escritorio 1440: marco con 12 px de margen, raíl 248, hoja de 1156 con 40 de relleno, 12 columnas
  de 69 con 20 de canal. Tableta 834: raíl de iconos 76, hoja con 24. Móvil 390: hoja a sangre con 16 de
  relleno y dock flotante.
- Sombras: ninguna en la hoja (contorno o cambio de tono). Flotante (diálogos, menús, avisos):
  `0 24px 48px -16px rgb(13 13 18/.28), 0 2px 6px rgb(13 13 18/.08)`. Espacio: luz cenital interior
  `inset 0 1px 0 rgb(255 255 255/.08)` + caída `0 30px 60px -30px rgb(0 0 0/.8)`.

### 4.5 Iconos y fases
Lucide (ya instalado) a 1,75 px de trazo, 20 px. Estados de actividad como fases lunares:
Pendiente ○ · En curso ◐ · En aprobación ● · Entregada ● con visto · Cancelada ⊘.

## 5. Movimiento (resumen; detalle en `02-movimiento.md`)
Curvas: se extiende el token existente `--ease-out-expo cubic-bezier(0.22, 1, 0.36, 1)` para entradas y
salidas; `--ease-in-out cubic-bezier(0.77, 0, 0.175, 1)` para movimiento en pantalla; `--ease-drawer
cubic-bezier(0.32, 0.72, 0, 1)` para hojas móviles; `linear` solo para movimiento constante. Sin ease-in
ni rebotes en UI. Duraciones 120 / 160 / 200 / 250 ms (diálogos), 400 ms (avisos), 500 ms (hojas).
En el app no hay conteos animados: solo se mueven por su cuenta «Tu órbita», que gira despacio, y el
cronómetro en marcha. Movimiento reducido: sin desplazamientos, escalas ni bucles; fundidos cortos.

## 6. Decisiones (libro de decisiones)
| Decisión | Fuente | Por qué |
|---|---|---|
| Marco espacio + hoja papel | SLUSH (hoja sobre marco negro) + DIAGRAM (universo) + escena de uso | Une ambos mundos con funciones separadas: identidad fuera, trabajo dentro |
| Big Shoulders Display | SLUSH (Lateral 800) | Display aplastado libre y autoalojable; cifras altas muy legibles |
| Geist para la interfaz | Craft (Operate) | Tabulares sólidas, neutra, alta legibilidad en tablas |
| Solar `#FF5A1F` como marca y «vivo» | Concepto (el sol marca el día y las horas) | Evita el azul/violeta por defecto; se distingue de las ocho pegatinas |
| Empresas = planetas pastel, sin órbita propia (ADR-022) | DIAGRAM (productos-planeta) + pedido del usuario (F1-19) | La identidad nace de un dato real |
| Fases lunares para estados | Concepto orbital + accesibilidad | No compite con los colores de empresa y no depende del color |
| Sin sombras duras ni degradados en superficies | SLUSH + craft floor | Profundidad por contorno y tono; evita el neobrutalismo de plantilla |
| Marquesina solo en landing y acceso | SLUSH | El movimiento continuo no cabe en pantallas de trabajo |
