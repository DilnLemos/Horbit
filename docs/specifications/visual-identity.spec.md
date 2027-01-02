# Spec — Identidad visual

**Estado:** Planetas de empresa, implementada (F1-19); logo y sol, implementados (F1-23) · **Requisitos:** F1-19, F1-23 · **Dependencias:** companies (color guardado), calendar y dashboard (planificado y trabajado), pdf-export (cabecera) · **Dueño:** Frontend; Backend para el logo del PDF

Reúne lo que comparten la app, las páginas públicas y el PDF al dibujar la identidad de Horbit: los planetas de empresa, el logo y el sol de los sistemas de órbitas.

## Comportamiento

- **Planeta de empresa**: cada empresa se representa con un planeta en tono pastel, con textura y luz y sin órbita propia. Es el mismo dibujo en toda la app y en las páginas públicas.
  - El detalle depende del ancho del propio planeta: por debajo de 16 px, solo color, luz y contorno; desde 16, una franja; desde 32, dos y sombra; desde 56, tres y una tormenta.
  - Estados: «en marcha», halo Solar separado; color elegido en el selector, liso bajo una marca de tinta; archivada, casi gris, sin luz y con contorno gris, solo donde al lado se lee «archivada».
  - El dibujo no se sale del tamaño asignado al planeta. El halo de «en marcha» es un añadido aparte, en Solar.
  - Es decorativo: el nombre de la empresa, «(archivada)» y «en marcha» se dicen siempre con texto. El color nunca es la única señal.
- **Color guardado y color mostrado**: la persona elige entre 8 colores, y ese valor es el que se guarda y viaja por la API (`companies.spec.md`). El pastel solo es la forma de mostrarlo en los planetas, y cada uno conserva la familia de color de su valor guardado.
- **Barras, calendario y efemérides**: no usan el pastel de los planetas. Allí el tono claro significa planificado y el pleno, trabajado.
- **Órbita propia**: un planeta de empresa no lleva órbita alrededor. Puede recorrer la de un sistema, como «Tu órbita», la portada o el acceso.
- **Logo**: un planeta naranja Solar con textura, luz y un anillo inclinado que pasa por detrás y por delante. Es el mismo en la app, las páginas públicas, el favicon, la imagen para redes y el PDF.
  - Tiene una versión para fondo oscuro y otra para fondo claro.
  - El detalle baja con el tamaño: a 20 px o menos, una sola banda de anillo y el planeta liso.
  - El favicon va sobre una ficha oscura, para que se lea en pestañas claras y oscuras.
  - El PDF lleva la versión simplificada, vectorial y legible en escala de grises.
  - El dibujo es decorativo: el nombre «Horbit» se dice con texto o con el nombre accesible del enlace.
- **Imagen para redes**: lleva el logo, el sol y los planetas vigentes. Cada vez que cambia, cambia también su dirección, porque las redes guardan la copia anterior.
- **Sol**: el centro de un sistema de órbitas es el planeta del logo, con su anillo.

## Diseño técnico

El dibujo es la clase `.planet` de `frontend/src/styles/global.css` (máscaras en `styles/planet/`), con los tonos de `planetStyle` (`app/lib/stickers.ts`). Decisión: ADR-022.

El logo y el sol son la clase `.brand-mark` de `global.css`, con un SVG de fondo por nivel de detalle en `frontend/src/styles/brand/`: una consulta de contenedor elige según el ancho (desde 24, 28 y 56 px) y `data-on="paper"` da la versión para fondo claro, que solo tiene el dibujo simple. La usan `OrbitGlyph` y `Logo` (`app/ui/misc.tsx`), `components/space/Logo.astro` y el sol de `OrbitSystem.astro` y `TuOrbita.tsx`.

Fuera de esa clase hay dos copias del dibujo: `frontend/public/favicon.svg` (niveles simple y detallado, sobre ficha oscura) y `draw_logo` en `backend/app/modules/reports/pdf.py` (ReportLab). La imagen para redes (`frontend/public/og.png`) se genera desde `scripts/og/og.html`, que usa `global.css`.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-VIS-01 | (E2E) Cuando se ve un planeta de empresa en la app, la portada y sus capturas de producto, el acceso o el 404, entonces usa el diseño aprobado, con su tono pastel, su textura y su luz, y el nivel de detalle que ese diseño fija para su tamaño; el dibujo, sin contar el halo de «en marcha», no se sale del tamaño asignado al planeta; y no queda ninguno con el dibujo anterior |
| AC-VIS-02 | Cuando se comparan los 8 colores del planeta a 12 px, entonces la diferencia de color entre dos cualesquiera es de 10 o más (CIEDE2000), y el contorno o el relleno de cada uno contrasta al menos 3:1 con los fondos donde aparece: papel, espacio y Solar |
| AC-VIS-03 | (E2E) Cuando se abre, o se edita sin tocar el color, una empresa que ya existía, entonces su color guardado es el mismo, para cada uno de los 8 valores, y la API recibe y devuelve los mismos valores de color que antes |
| AC-VIS-04 | Cuando se ven el calendario, las efemérides o las barras por empresa, entonces usan los mismos colores que antes del cambio, y lo planificado y lo trabajado se siguen distinguiendo |
| AC-VIS-05 | (E2E) Cuando se abre la ficha de una empresa, activa o archivada, entonces su planeta aparece sin órbita ni luna, a 375 y a 1280 px, y no tapa el nombre ni los botones |
| AC-VIS-06 | (E2E) Cuando se elige un color en el formulario de empresa, entonces la marca de elegido contrasta al menos 3:1 sobre los 8 planetas, los 8 se pueden recorrer y elegir solo con el teclado y con el foco visible, y un lector de pantalla recibe el nombre de cada color y cuál está elegido |
| AC-VIS-07 | (E2E) Cuando se ve la marca en la app, la portada y sus capturas de producto, el acceso, las páginas legales, el 404, el reporte compartido o la vista previa del PDF, entonces es el logo aprobado, en su versión para fondo oscuro o claro según donde esté y con el detalle que el diseño fija para su tamaño; los enlaces que lo contienen conservan su nombre accesible; y no queda ninguna copia del logo anterior |
| AC-VIS-08 | Cuando se mira el logo, entonces el planeta tapa la mitad trasera del anillo y la delantera pasa por encima del planeta; y las bandas principales del anillo y el contorno del planeta contrastan al menos 3:1 con el fondo, oscuro o claro |
| AC-VIS-09 | Cuando el logo mide 20 px o menos, o se ve el favicon a 16 y a 32 px en una pestaña clara y en una oscura, entonces se reconocen el planeta y el anillo a ambos lados; a 20 px o menos, el anillo es una sola banda y el planeta no lleva franjas ni tormenta |
| AC-VIS-10 | Cuando se comparte un enlace de Horbit, entonces la imagen, de 1200 × 630, lleva el logo, el sol y los planetas nuevos, sin que un planeta toque a otro ni tape el sol; y su dirección es distinta de la anterior en todas las páginas públicas |
| AC-VIS-11 | Cuando se descarga la cuenta de cobro o el reporte de horas, con o sin número de reporte, entonces la cabecera de cada página lleva la versión simplificada del logo, vectorial y con el anillo y el contorno del planeta a 3:1 o más sobre blanco también en escala de grises; y el texto, su posición y el número de páginas son los mismos que antes del cambio |
| AC-VIS-12 | (E2E) Cuando se ve un sistema de órbitas en la portada, sus capturas de producto, el acceso o «Tu órbita», a 375 y a 1280 px, entonces el sol es el planeta con anillo del logo y su anillo no cruza la línea de la primera órbita; y las líneas y el tamaño, el recorrido y la velocidad de los planetas son los mismos que antes del cambio |
