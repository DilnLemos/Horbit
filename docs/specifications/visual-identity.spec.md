# Spec — Identidad visual

**Estado:** Implementada (F1-19) · **Requisitos:** F1-19 · **Dependencias:** companies (color guardado), calendar y dashboard (planificado y trabajado) · **Dueño:** Frontend

Reúne lo que comparten la app, la portada, el acceso y el 404 al dibujar la identidad de Horbit. Hoy cubre los planetas de empresa.

## Comportamiento

- **Planeta de empresa**: cada empresa se representa con un planeta en tono pastel, con textura y luz y sin órbita propia. Es el mismo dibujo en toda la app y en las páginas públicas.
  - El detalle depende del ancho del propio planeta: por debajo de 16 px, solo color, luz y contorno; desde 16, una franja; desde 32, dos y sombra; desde 56, tres y una tormenta.
  - Estados: «en marcha», halo Solar separado; color elegido en el selector, liso bajo una marca de tinta; archivada, casi gris, sin luz y con contorno gris, solo donde al lado se lee «archivada».
  - El dibujo no se sale del tamaño asignado al planeta. El halo de «en marcha» es un añadido aparte, en Solar.
  - Es decorativo: el nombre de la empresa, «(archivada)» y «en marcha» se dicen siempre con texto. El color nunca es la única señal.
- **Color guardado y color mostrado**: la persona elige entre 8 colores, y ese valor es el que se guarda y viaja por la API (`companies.spec.md`). El pastel solo es la forma de mostrarlo en los planetas, y cada uno conserva la familia de color de su valor guardado.
- **Barras, calendario y efemérides**: no usan el pastel de los planetas. Allí el tono claro significa planificado y el pleno, trabajado.
- **Órbita propia**: un planeta de empresa no lleva órbita alrededor. Puede recorrer la de un sistema, como «Tu órbita», la portada o el acceso.

## Diseño técnico

El dibujo es la clase `.planet` de `frontend/src/styles/global.css` (máscaras en `styles/planet/`), con los tonos de `planetStyle` (`app/lib/stickers.ts`). Decisión: ADR-022.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-VIS-01 | (E2E) Cuando se ve un planeta de empresa en la app, la portada y sus capturas de producto, el acceso o el 404, entonces usa el diseño aprobado, con su tono pastel, su textura y su luz, y el nivel de detalle que ese diseño fija para su tamaño; el dibujo, sin contar el halo de «en marcha», no se sale del tamaño asignado al planeta; y no queda ninguno con el dibujo anterior |
| AC-VIS-02 | Cuando se comparan los 8 colores del planeta a 12 px, entonces la diferencia de color entre dos cualesquiera es de 10 o más (CIEDE2000), y el contorno o el relleno de cada uno contrasta al menos 3:1 con los fondos donde aparece: papel, espacio y Solar |
| AC-VIS-03 | (E2E) Cuando se abre, o se edita sin tocar el color, una empresa que ya existía, entonces su color guardado es el mismo, para cada uno de los 8 valores, y la API recibe y devuelve los mismos valores de color que antes |
| AC-VIS-04 | Cuando se ven el calendario, las efemérides o las barras por empresa, entonces usan los mismos colores que antes del cambio, y lo planificado y lo trabajado se siguen distinguiendo |
| AC-VIS-05 | (E2E) Cuando se abre la ficha de una empresa, activa o archivada, entonces su planeta aparece sin órbita ni luna, a 375 y a 1280 px, y no tapa el nombre ni los botones |
| AC-VIS-06 | (E2E) Cuando se elige un color en el formulario de empresa, entonces la marca de elegido contrasta al menos 3:1 sobre los 8 planetas, los 8 se pueden recorrer y elegir solo con el teclado y con el foco visible, y un lector de pantalla recibe el nombre de cada color y cuál está elegido |
