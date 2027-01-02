# F1-23 · Logo de Horbit rediseñado

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-23 — Rediseñar el logo de Horbit
- **Issue:** #29
- **Rama:** feat/logo-redesign
- **Depende de:** F1-19 (#28), ya en `dev` por el PR #31.
- **Spec viva:** docs/specifications/visual-identity.spec.md (AC-VIS-07…12)

## 1. Spec

### Contexto
El usuario ya eligió el logo nuevo: el planeta naranja con textura y un anillo inclinado (ronda 3 de F1-19, 2027-01-01). Hoy la marca está copiada en 5 sitios con el dibujo anterior. Esta unidad la cambia en todos, incluido el sol de los sistemas de órbitas, para que logo y planetas de empresa compartan estilo. Después, F1-15 corrige las órbitas.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| GATE 0 (2026-12-30), D3 = a | El logo llega a la app, las páginas públicas, el favicon, la imagen para redes y el PDF, este con una versión simplificada |
| GATE 0, D2 = a | Regla de profundidad de las órbitas; se construye en F1-15 |
| [F1-19](F1-19-company-planets.md) · Diseño visual | Logo aprobado: anillo a −36°, medidas, colores sobre oscuro y claro, y detalle por tamaño |
| ADR-022 | Identidad visual; «que el logo no lleve luna es una propuesta por confirmar en F1-23» |
| ADR-011 | El logo del PDF es vectorial y se dibuja en código |
| pdf-export.spec.md · Contenido 1 | Cabecera con logo vectorial y título |
| PRODUCT.md · Brand Commitments | Se permite un planeta ficticio con anillo o satélite |
| PRODUCT.md · Accessibility y principio 1 | WCAG 2.2 AA; precisión antes que adornos |
| 01-direccion-creativa.md · §4.1 | Degradados solo en objetos espaciales; Solar para la marca, lo vivo y el foco |
| 02-movimiento.md · §1 | Solo se anima `transform` y `opacity`; respeto del movimiento reducido |
| deployment.md · §0.5 | Frontend y backend se despliegan por separado |

**Choque entre fuentes:** el criterio preliminar 2 del issue #29 pide una luna sobre la línea; la ronda 3 eligió el logo sin luna. Es la decisión D1.

### Alcance
Se agregan AC-VIS-07…12 a la spec viva.

**1. Diseño por dibujar, antes del código.** El logo está aprobado; estas piezas no se dibujaron en F1-19 y el usuario las aprueba en la parada de diseño:
| Pieza | Contenido |
|---|---|
| Portada y sus capturas de producto | A 1280 y 375 px, con el sol nuevo en las órbitas de hoy |
| Acceso | A 1280 y 375 px, con el sol nuevo en las órbitas de hoy |
| PDF | Logo a 20 pt en la cabecera, en color y en escala de grises |
| Imagen para redes | 1200 × 630, con logo, sol y planetas pastel |

La escena aprobada de «Tu órbita» muestra también las líneas y distancias de F1-15: de ella solo se toma aquí el sol.

**2. Dónde cambia la marca** (comprobado en el código):
| Copia | Dónde se ve |
|---|---|
| App | Barra lateral ancha y estrecha, cabecera móvil, carga de la cuenta, vista previa del PDF (12 px) y reporte compartido |
| Páginas públicas | Portada (cabecera y pie), capturas de producto, acceso, páginas legales y 404 |
| Favicon | Pestaña del navegador |
| Imagen para redes | Enlace compartido |
| PDF (backend) | Cabecera de cada página, en los dos documentos |
| Sol | Portada, sus dos capturas, acceso y «Tu órbita» |

Requisitos del cambio:
- R1. La marca debe ser el logo aprobado en todos esos sitios, con la versión que corresponde a su fondo. (D3; F1-19 · Diseño visual)
- R2. El anillo debe pasar por detrás y por delante del planeta. (issue #29; F1-19 · Diseño visual)
- R3. El detalle debe bajar con el tamaño según el diseño. (F1-19 · Diseño visual; PRODUCT.md · principio 1)
- R4. El logo debe distinguirse del fondo, y los enlaces deben conservar su nombre accesible. (PRODUCT.md · Accessibility)
- R5. La imagen para redes debe llevar la identidad nueva y una dirección nueva. (issue #29; D3)
- R6. El PDF debe llevar el logo simplificado y vectorial sin cambiar nada más. (ADR-011; pdf-export.spec.md)
- R7. El sol debe ser el planeta con anillo del logo, sin tocar las órbitas. (issue #29; ADR-022; D1 del GATE 0)

### Escenarios
| # | Dado | Cuando | Entonces | Referencia |
|---|---|---|---|---|
| E1 | Sesión abierta | Se mira la barra lateral a 1280 px y la cabecera a 375 px | Logo nuevo, versión para fondo oscuro | D3 |
| E2 | Diálogo para exportar la cuenta de cobro | Se mira la vista previa, de fondo blanco | Logo de 12 px en su versión para fondo claro. Hoy usa la de fondo oscuro y el anillo casi no se ve | PRODUCT.md · Accessibility |
| E3 | Navegador con tema claro | Se abre la portada | El favicon se reconoce en la pestaña a 16 px | F1-19 · Diseño visual |
| E4 | Un enlace de Horbit ya compartido antes | Se comparte de nuevo | La página anuncia la imagen en una dirección nueva | issue #29 |
| E5 | Cuenta de cobro con número 4 y varias páginas | Se descarga y se imprime en gris | Logo legible en cada página; «N4°», textos y páginas, como antes | pdf-export.spec.md |
| E6 | «Tu órbita» con una empresa en marcha | Se abre el panel | Sol con anillo; planetas, líneas y giro, como hoy | ADR-022 |
| E7 | Movimiento reducido activado | Se carga la cuenta | El logo aparece quieto, como hoy | 02-movimiento.md · §1 |

No hay errores nuevos: la API y sus validaciones no cambian.

### Fuera de alcance
- **Líneas, distancias, choques, profundidad, máximo de 12 y etiquetas de las órbitas:** F1-15 (#30). Hasta entonces siguen los defectos conocidos: planetas fuera de su línea, encimados o delante del sol, y ahora también de su anillo.
- **Planetas de empresa:** hechos en F1-19. Aquí solo cambian los de la imagen para redes, que tenía un dibujo aparte.
- **Icono para instalar en el móvil y manifiesto:** F1-07.
- **Animaciones de la portada:** F1-20. El logo y el sol no traen movimiento nuevo; el pulso de la carga se conserva.
- **Ilustración de pantalla vacía, diales, indicadores de carga y el cero del 404:** no son el logo.
- **Correos:** son texto plano, sin logo.
- **Palabra «Horbit», su tipografía y los textos de la imagen para redes:** nadie pidió cambiarlos.

### Decisiones abiertas
- D1. ¿El logo lleva luna? El issue la pide; la ronda 3 eligió el logo sin ella y dejó la confirmación para esta unidad.
  - a) **Sin luna. Recomendada:** es lo dibujado en la ronda 3. El anillo ya da la idea de órbita; la luna se lee como un punto suelto y ensucia el dibujo a 16 px.
  - b) Con luna en todos los tamaños. Cumple el issue al pie de la letra, pero se pierde nitidez en la pestaña del navegador y en el PDF.
  - c) Con luna solo desde 24 px. Evita la mancha, pero deja dos logos distintos.
  - **Respuesta:** a (usuario, 2027-01-01) → ADR: ADR-022 deja de tenerlo como propuesta por confirmar.
- D2. ¿Cómo entra el sol con anillo en las órbitas de hoy? Con el planeta del tamaño actual, el anillo casi duplica el ancho del sol y **cruza la primera línea en la portada y en el acceso**. En las capturas de producto y en «Tu órbita» cabe.
  - a) **Achicar el sol solo donde no cabe. Recomendada:** el planeta queda cerca del 75 % en la portada y del 95 % en el acceso; con el anillo, el sol sigue siendo más ancho que hoy. Las órbitas no se tocan y F1-15 puede ajustarlo.
  - b) Conservar el tamaño y aceptar el cruce hasta F1-15.
  - c) Poner el sol sin anillo y agregarlo en F1-15. Nada se cruza, pero el sol y el logo no coinciden mientras tanto.
  - **Respuesta:** a (usuario, 2027-01-01): solo en la portada y el acceso.

En los tres casos de D2, los planetas pueden pasar un momento por delante del sol hasta F1-15, como hoy.

### Resuelto con la opción más simple
- **Imagen para redes:** es una imagen fija y F1-15 no la incluye. Se compone aquí con la regla de profundidad ya aprobada, para no generarla dos veces.
- **PDF:** una sola versión del logo, en color y legible en gris. Sin opción de impresión en blanco y negro.
- **Favicon:** conserva su dirección. Algunos navegadores pueden mostrar el anterior un tiempo.
- **Detalle a 16 px:** el issue habla de 16 px o menos; el diseño aprobado simplifica desde 20 px. Se usa 20, que lo incluye.
- **Vetas tenues del anillo:** son adorno y quedan fuera del mínimo de 3:1; en paneles de la app dan 2,99:1. Las bandas principales y el contorno sí lo cumplen.

### Restricciones técnicas
- Ningún código antes de que el usuario apruebe en Figma las piezas por dibujar (CLAUDE.md; perfil, fase de diseño). Archivo `LgsfKmELcmEVc6WxqhLR9D`.
- El logo del PDF se dibuja en código, en el backend, con ReportLab (ADR-011).
- Sin migración, variables ni cambios en la API (GATE 0; deployment.md §0.5).
- El frontend se publica en 1-2 minutos sin esperar al CI, y el backend después, solo si el CI pasa: durante unos minutos el PDF puede salir con el logo anterior (deployment.md §0.5).
- La imagen para redes se publica hoy con `?v=2`: la nueva necesita otra dirección (issue #29).
- No cambia el texto de las páginas legales, solo el logo de su cabecera (CLAUDE.md).

### Criterios del cambio (copia textual de la spec viva)
- AC-VIS-07. (E2E) Cuando se ve la marca en la app, la portada y sus capturas de producto, el acceso, las páginas legales, el 404, el reporte compartido o la vista previa del PDF, entonces es el logo aprobado, en su versión para fondo oscuro o claro según donde esté y con el detalle que el diseño fija para su tamaño; los enlaces que lo contienen conservan su nombre accesible; y no queda ninguna copia del logo anterior
- AC-VIS-08. Cuando se mira el logo, entonces el planeta tapa la mitad trasera del anillo y la delantera pasa por encima del planeta; y las bandas principales del anillo y el contorno del planeta contrastan al menos 3:1 con el fondo, oscuro o claro
- AC-VIS-09. Cuando el logo mide 20 px o menos, o se ve el favicon a 16 y a 32 px en una pestaña clara y en una oscura, entonces se reconocen el planeta y el anillo a ambos lados; a 20 px o menos, el anillo es una sola banda y el planeta no lleva franjas ni tormenta
- AC-VIS-10. Cuando se comparte un enlace de Horbit, entonces la imagen, de 1200 × 630, lleva el logo, el sol y los planetas nuevos, sin que un planeta toque a otro ni tape el sol; y su dirección es distinta de la anterior en todas las páginas públicas
- AC-VIS-11. Cuando se descarga la cuenta de cobro o el reporte de horas, con o sin número de reporte, entonces la cabecera de cada página lleva la versión simplificada del logo, vectorial y con el anillo y el contorno del planeta a 3:1 o más sobre blanco también en escala de grises; y el texto, su posición y el número de páginas son los mismos que antes del cambio
- AC-VIS-12. (E2E) Cuando se ve un sistema de órbitas en la portada, sus capturas de producto, el acceso o «Tu órbita», a 375 y a 1280 px, entonces el sol es el planeta con anillo del logo y su anillo no cruza la línea de la primera órbita; y las líneas y el tamaño, el recorrido y la velocidad de los planetas son los mismos que antes del cambio

## 2. Diseño

### Diseño visual
- **Aprobado:** 2027-01-01

Archivo `LgsfKmELcmEVc6WxqhLR9D`, página [19 · Logo y sol (F1-23)](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D?node-id=218-2629) (`218:2629`).

| Pieza | Nodo | Criterios |
|---|---|---|
| Portada con capturas de producto, 1280 / 375 | `228:2` / `227:2` | AC-VIS-07, 12 |
| Acceso, 1280 / 375 | `224:2` / `222:2` | AC-VIS-07, 12 |
| Cabecera del PDF: lámina, color, gris | `232:2629`, `232:2635`, `232:2647` | AC-VIS-11 |
| Imagen para redes, 1200 × 630 | `231:2629` | AC-VIS-10 |
| Logo de 12 px y favicon (copias sin cambios) | `232:2679` | AC-VIS-08, 09 |
| Logo aprobado en todos sus tamaños | página `190:2629` | AC-VIS-07…09 |

**Medidas.** El planeta mide 0,6 de la caja del logo: caja = radio del sol ÷ 0,3. Las líneas y los planetas no cambian. La holgura va del anillo al centro de la primera línea.

| Sistema | Radio en el lienzo | Planeta en pantalla, 1280 / 375 | Holgura, 1280 / 375 |
|---|---|---|---|
| Portada | 64 → **45** (70 %) | 80 / 59 px | 3,7 / 2,7 px |
| Acceso | 56 → **48** (86 %) | 78 / 41 px | 4,8 / 2,5 px |
| Captura de producto, escritorio / móvil | 22 / 14, sin cambio | 34 / 27 px | 12,9 / 7,2 (lienzo) |
| «Tu órbita» | 23,25, sin cambio | según el panel | 13 (lienzo) |

El resplandor sigue en 2 × radio. Detalle: cuatro vetas desde 56 px de caja; dos entre 24 y 48; un tamaño intermedio usa el nivel inferior. La captura móvil (caja de 44 px) usa dos.

**PDF.** Caja de 20 pt en la posición actual. Tres trazados lisos, en este orden: anillo de detrás `#7A2406`; círculo `#FF5A1F` de radio 6 pt con contorno de 0,9 pt `#8A2A06`; anillo de delante `#7A2406`. Sobre blanco, el anillo da 10,1:1 y el contorno 8,7:1; en gris, 11,4:1 y 9,9:1. Anillo sobre planeta: 3,2:1 en color y 3,1:1 en gris.

**Redes.** Sol de radio 64 en (910, 330), con órbitas de 200, 300 y 400. Centro y radio de los planetas: Menta 723,375 r 21; Voltio 1108,184 r 29; Sol 840,466 r 19; Chicle 550,391 r 15; Lavanda 1153,377 r 14. Todos sobre su línea; el más cercano queda a 41 px del anillo. La bajada pasa a 440 px de ancho para no tocar la línea discontinua.

**Decisiones**
- Sol al 70 % y al 86 %, no al 75 % y 95 % estimados en D2: con esos valores la holgura real no llega a 1 px y el anillo parece tocar la línea.
- PDF sin degradados ni filo de luz, no la copia exacta del logo de 16 px: a 20 pt no se aprecian y el anillo ya se separa del planeta.
- Favicon sin redibujar: se reconoce a 16 y 32 px. Al ser un solo SVG, el arquitecto decide cómo servir los dos niveles de detalle.

**Accesibilidad.** El sol y las órbitas son decorativos y siguen ocultos al lector de pantalla; los enlaces del logo conservan su nombre. Foco y orden de tabulación no cambian.

**Movimiento.** Ninguno nuevo: el sol queda fijo y los planetas conservan recorrido y velocidad. Con movimiento reducido se ve la pose dibujada.

**Componentes.** Reutilizados: logo y planetas de F1-19, variables de color, tipografías y pantallas actuales. Nuevo: logo simplificado del PDF.

**Queda para F1-15.** En la portada a 1280, la etiqueta «Café Lumbre» tapa la parte baja del sol, como hoy; y en la pose inicial varios planetas no están centrados en su línea.

### Decisiones
| Decisión | Elegida | Alternativa descartada | Por qué |
|---|---|---|---|
| Fuente del dibujo | Clase CSS `.brand-mark` con SVG de fondo | SVG en línea desde un componente React que Astro también pinte | Patrón de `.planet`; cada archivo aísla sus identificadores |
| Detalle | Consulta de contenedor: 24, 28 y 56 px | Propiedad `size` | El ancho del sol (`cqw`) solo lo conoce el navegador |
| Fondo claro | `data-on="paper"`, solo dibujo simple | Cuatro niveles en claro | El único uso sobre blanco mide 12 px |
| Capas del sol | Orden del HTML: líneas, sol, planetas | `z-index` | Es el de hoy; el sol no interviene en las órbitas |
| Favicon | `@media (min-width: 24px)` dentro del SVG; sin ella, el simple | Dos archivos con `sizes` | Una dirección; probado como imagen en los tres motores |
| PDF | Anillo **completo**, planeta y mitad delantera | Dos mitades que se tocan | Mismo aspecto, sin costura |
| Imagen para redes | `og.html` enlaza `global.css` | Pegar los SVG de Figma | Evita otra copia; probado: exige `--allow-file-access-from-files` |
| Dirección de redes | `/og.png?v=3` | `og-3.png` | Mecanismo actual |
| Polvo del anillo | No se construye | Añadirlo desde 200 px | La imagen de redes aprobada no lo muestra; la web no llega a ese tamaño |
| Sol y luna | Radios 45 y 48; sin luna | 75 % y 95 %; con luna | Restricción de la spec |

### Archivos por área
Rutas desde `frontend/`, salvo el backend; líneas actuales; «07» es AC-VIS-07.

| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| Estilos | `src/styles/brand/mark-{0,1,2,3}.svg`, `mark-0-paper.svg` | Crear | 07–09 |
| Estilos | `src/styles/global.css` | Crear `.brand-mark`; borrar `.sun` y `.sun-glow` (578-591, sin uso) | 07, 12 |
| UI | `src/app/ui/misc.tsx:351-374` | `OrbitGlyph` y `Logo` (sin `onSpace`, que nadie usa) | 07 |
| App | `src/app/features/reports/ExportDialog.tsx:142` | `onSpace={false}` | 07 |
| App | `src/app/features/shell/AppShell.tsx:255` | `[&_svg]` → `[&_.brand-mark]` | 07 |
| App | `src/app/features/dashboard/TuOrbita.tsx:108` | Círculo → `.brand-mark` | 12 |
| Público | `src/components/space/Logo.astro` | Usar la clase | 07 |
| Público | `src/components/landing/ProductShot.astro:45,104` | `[&_svg]` → `[&_.brand-mark]` | 07 |
| Público | `src/components/space/OrbitSystem.astro:76` | Círculo → `.brand-mark` | 12 |
| Público | `src/pages/index.astro:184`, `src/layouts/AuthLayout.astro:27` | `sun` 45 y 48 | 12 |
| Público | `public/favicon.svg` | Reemplazar | 07, 09 |
| Redes | `scripts/og/og.html:17,25-42`, `scripts/og/render.mjs:7`, `public/og.png` | Redibujar y regenerar | 10 |
| Público | `src/layouts/Base.astro:27` | `?v=3` | 10 |
| PDF | `backend/app/modules/reports/pdf.py:129-147` | `draw_logo`; sobra `import math` | 11 |
| Pruebas | `src/styles/brand/mark.test.ts`, `e2e/brand.spec.ts` | Crear | 07–10, 12 |
| Pruebas | `backend/tests/integration/test_reports_pdf.py` | Ampliar | 11 |

**Cambian sin tocarlos:** `AppShell.tsx:145,181`; `session.tsx:47`; `SharedReportPage.tsx:93`; `index.astro:117,495`; `AuthLayout.astro:50`; `LegalLayout.astro:30`; `404.astro:36`; `ProductShot.astro:84,165`; `Base.astro:44`; `pdf.py:199`. Ninguna prueba actual fija el logo anterior.

### Interfaces
```tsx
OrbitGlyph({ className = 'size-8', onSpace = true })  // <span class="brand-mark …" data-on={onSpace ? undefined : 'paper'} aria-hidden="true">
Logo({ className })                                    // React; en Astro, { class }
```
**`.brand-mark`** (`@layer components`): `container: brand-mark / inline-size`, `display: block`, `aspect-ratio: 1`, `flex-shrink: 0`, `position: relative`. Todo uso fija su ancho. `::before` ocupa la caja con el SVG de fondo y `print-color-adjust: exact`.

| Archivo | Desde | Anillo | Planeta |
|---|---|---|---|
| `mark-0`, `mark-0-paper` | 0 px | Una banda | Liso |
| `mark-1` | 24 px | Dos vetas | 1 franja |
| `mark-2` | 28 px | Dos vetas | 2 franjas |
| `mark-3` | 56 px | Cuatro vetas | 3 franjas y tormenta |

**Cada SVG:** `viewBox` igual a la caja S completa; raíz con `id="mark-N"`; grupos, en este orden, con clase `ring-back`, `planet` (dentro, `bands`, `storm` y `outline`) y `ring-front`. Las vetas tenues llevan `faint`. El favicon repite los trazados de `mark-0` y `mark-2` en grupos `small` y `large`, cada uno en un `<svg>` anidado sobre la ficha oscura, con identificadores distintos.

**Sol:** `absolute`, centrado con `-translate-1/2` en los porcentajes `cx` y `cy` que ya usan los planetas; ancho `cq(sun / 0.3)`. En «Tu órbita», `cq(23.25 / 0.3)` y `top` con `(CY - 30) / (H - 60)`. Los resplandores no cambian de fórmula.

**`draw_logo(c, x, y, size)`**, misma firma. Centrado, con `rotate(36)`:
- Anillo `#7A2406`: elipse de semiejes 0,585 y 0,158 × `size`; hueco al 68 %, subido 0,32 × 0,0474 × `size`. Relleno par-impar (`FILL_EVEN_ODD`).
- Planeta: radio 0,3 × `size`, `SOLAR`, contorno `#8A2A06` de 0,045 × `size`.
- Mitad delantera: `arc` exterior (180°, +180°), `arcTo` del hueco (360°, −180°) y `close`.

El texto «HORBIT» queda igual.

**Exportar de Figma** (orquestador, antes de T2) a `.sdd/trabajo/F1-23/figma/`, en SVG: logo a 64 o más, 32, 24 y 16 px sobre oscuro (`213:3510`, niveles en `213:3454`, `213:3477`, `213:3494`), 12 px sobre claro (`213:3740`) y favicon a 16 y 32 px (`213:3972`). En PNG a 4×, `213:3507` y `231:2629`.

### Migración
No.

### Dependencias nuevas
Ninguna.

### Estrategia de pruebas
| Criterio | Prueba | Qué afirma | Tipo |
|---|---|---|---|
| 07 | `brand.spec.ts` | En cada superficie, a 375 y 1280 px: archivo según el ancho, `paper` solo en la vista previa y nombre de enlaces | E2E |
| 07 | `mark.test.ts` | El trazo anterior (`M28.79 10.306`) no está en `src`, `public` ni `scripts` | Unitaria |
| 08 | `mark.test.ts` | Orden de grupos; bandas no `faint` y contorno, 3:1 o más con `#07070B`, `#15151D` y `#1D1D27`, o con blanco | Unitaria |
| 09 | `mark.test.ts` | `mark-0` y `mark-0-paper`: una banda, sin `bands` ni `storm`. El favicon usa los mismos trazados | Unitaria |
| 09 | `brand.spec.ts` | Favicon en un marco de 16 y de 32 px: solo se ve `small` o `large` | E2E |
| 10 | `brand.spec.ts` | Páginas públicas con `?v=3` en `og:image` y `twitter:image`; PNG de 1200 × 630. En `og.html`, ningún planeta toca a otro ni al sol | E2E |
| 11 | `test_reports_pdf.py` | Ambos documentos, varias páginas, con y sin número: en cada una, rellenos anillo, planeta, anillo; sin imágenes; 3:1 en color y gris | Integración |
| 11 | `test_reports_pdf.py` | A mano: «HORBIT» en (77,02; 743,34), 14,4 pt; «N4°» en (535,30; 743,81); número de páginas | Integración |
| 12 | `brand.spec.ts` | Los sistemas a 375 y 1280 px: el anillo queda dentro de la primera línea; líneas, tamaños, ángulos y duraciones de hoy | E2E |

Las posiciones del PDF y los valores de las órbitas **pasan desde el principio**. Mutación: solo el PDF. Parecido con Figma y favicon en una pestaña real: fase visual.

### ADR candidatos
Ninguno nuevo; ADR-022 se actualiza (sin luna). También `pdf-export.spec.md`, Contenido 1, y el diseño técnico de la spec viva.

### Conceptos que se aprenden
- Un SVG usado como imagen es un documento aislado.
- Orden de pintado: lo último queda encima.

## 3. Tareas
Antes de T2, el orquestador exporta de Figma lo indicado en «Interfaces».

- [x] T1. [tester] Pruebas en rojo de AC-VIS-07 a 12, y las de protección → `frontend/src/styles/brand/mark.test.ts`, `frontend/e2e/brand.spec.ts`, `backend/tests/integration/test_reports_pdf.py`
- [x] T2. [desarrollador] Los cinco SVG y `.brand-mark`; borrar `.sun` y `.sun-glow` (estilos) → AC-VIS-08, 09
- [x] T3. [desarrollador] `OrbitGlyph`, `Logo`, `ExportDialog` y `AppShell` (UI y app) → AC-VIS-07
- [x] T4. [desarrollador] `Logo.astro` y `ProductShot.astro` (público) → AC-VIS-07
- [x] T5. [desarrollador] Sol en `OrbitSystem.astro` y `TuOrbita.tsx`; radios en `index.astro` y `AuthLayout.astro` → AC-VIS-12
- [x] T6. [desarrollador] `public/favicon.svg` → AC-VIS-07, 09
- [x] T7. [desarrollador] `og.html` y `render.mjs`; generar `og.png` con `node scripts/og/render.mjs` y subir a `?v=3` en `Base.astro` → AC-VIS-10
- [x] T8. [desarrollador] `draw_logo` en `pdf.py` (backend) → AC-VIS-11
- [x] T9. [desarrollador] Comparar con Figma el logo a 12, 24, 32 y 48 px, el sol, la imagen para redes y el PDF en color y en gris → AC-VIS-07 a 12

## 4. Cierre

**Verificación:** 2027-01-01, aprobada con advertencias. AC-VIS-07 a 12 cumplidos (6 de 6). Pasan 466 pruebas del backend, 374 del frontend y 179 E2E con axe, sin fallas; ruff, formato, mypy, `astro check`, prettier y la compilación, sin errores. Fase visual a 375, 768, 1280 y 1920 px, y PDF iguales a los de `dev` en texto, posiciones y páginas. Queda por comprobar tras publicar que la vista previa del enlace cargue `og.png` (387 kB). axe marca en «Efemérides» (375 y 768 px) y en el enlace al perfil (768 px) dos avisos en código que esta unidad no toca.

**ADR:** ninguno nuevo. ADR-022 actualizado: el logo va sin luna (usuario, 2027-01-01).

**Diferencias con el plan y el diseño:**
- El sol quedó al 70 % en la portada y al 86 % en el acceso, no al 75 % y 95 % estimados en D2: con esos valores el anillo parecía tocar la primera línea.
- `og.png` ya no se reduce a 256 colores: el degradado salía a manchas y los planetas pastel perdían color y franjas. Pasa de 103 a 387 kB.

**Pendiente para otras unidades (F1-15):**
- En la portada a 1280, la etiqueta «Café Lumbre» tapa parte del sol y de su anillo.
- Hay planetas fuera de su línea.
- El resplandor de «Tu órbita» es un disco liso y el anillo asoma por fuera.

**Sin publicar en producción.** No hay migración ni variables nuevas.
