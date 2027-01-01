# F1-19 · Planetas de empresa rediseñados

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-19 — Rediseñar los planetas de empresa
- **Issue:** #28
- **Rama:** feat/company-planets
- **Spec viva:** docs/specifications/visual-identity.spec.md (AC-VIS-01…06; área nueva)

## 1. Spec

### Contexto
Los planetas que representan a cada empresa son hoy un círculo de color saturado con un brillo. Se quieren
en tonos pastel, con textura y luz y sin órbita, en la línea de la ilustración de las pantallas vacías. Esta
unidad presenta además 3 propuestas del conjunto (logo, planetas y escenas) para elegir una sola vez: con
la elegida se hacen después el logo (F1-23) y las órbitas (F1-15).

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| Pedido del usuario y GATE 0 (2026-12-30) | Planetas pastel, con textura, luz y sin órbita; 3 propuestas en Figma; opción a) en D1 a D8 |
| roadmap F1-19 | Identidad visual más propia en la pieza central de la app |
| `frontend/src/app/ui/planet-undiscovered.svg` | Referencia de estilo: contorno de tinta, sombra curva y brillo inclinado |
| 01-direccion-creativa.md · §1 | Los 8 colores los valida el backend: la interfaz los traduce sin cambiar el contrato |
| 01-direccion-creativa.md · §4.1 | Degradados solo en objetos espaciales; Solar solo para lo vivo, el foco y la marca; los 8 colores, solo para empresas |
| 01-direccion-creativa.md · §4.2 | Tabla de colores guardados, pegatinas y tintes |
| 02-movimiento.md · §1 y §3 | Solo se anima `transform` y `opacity`; halo de «en marcha» |
| companies.spec.md | Color automático y editable; empresa archivada |
| PRODUCT.md · Accessibility y principios 1 y 2 | WCAG 2.2 AA; precisión antes que adornos; lo planificado nunca se cobra |
| CLAUDE.md; perfil · Fases | Figma aprobado antes del código; sin migraciones innecesarias |

**Precisiones sobre las fuentes:**
- `01-direccion-creativa.md` §4.2 y §6 definen los planetas como pegatinas saturadas. El pedido lo reemplaza **solo en los planetas**; barras, calendario y tintes siguen con esa tabla.
- ADR-014 describe la identidad anterior y no está marcado como reemplazado. Lo corrige el ADR nuevo (ver Decisiones).
- `02-movimiento.md` §1 dice que en la app no hay órbitas continuas, pero «Tu órbita» gira. Se conserva el giro y se corrige el documento.

### Alcance
Se crea `visual-identity.spec.md` con AC-VIS-01…06. Los criterios de F1-23 y F1-15 se numeran en sus unidades.

**1. Parada de diseño, antes de escribir código.** Ocurre una sola vez y vale para F1-19 y F1-23. Son 3 propuestas que difieren en textura, luz y tipo de órbita, no solo en color. Cada una incluye:
| Pieza | Contenido |
|---|---|
| Logo | Planeta naranja con textura y luz, órbita punteada o de línea que pasa por detrás y por delante, y luna. Sobre oscuro y sobre claro, con y sin la palabra «Horbit». A 12, 16, 24, 28, 32, 36 y 48 px; favicon a 16 y 32 px; imagen para redes; PDF a 20 pt, en color y en gris |
| Planetas | Los 8 colores en pastel, con textura y luz, sin órbita. A 12, 14, 16, 18, 20, 32, 48, 56 y 64 px, sobre papel, espacio y Solar (la tarjeta del cronómetro en marcha). Dice qué detalle se quita en cada tamaño |
| Estados | En marcha (halo), elegido en el selector de color y empresa archivada |
| Escenas | Portada, acceso y «Tu órbita» a 1280 y 375 px, con el sol nuevo, la regla de profundidad (D2) y las etiquetas de D7. En «Tu órbita», tamaño = horas y cercanía al sol = actividad reciente, como hoy |

El usuario elige una. Si pide mezclar piezas, se le muestra el conjunto resultante antes de empezar el código.

**2. Código de esta unidad: solo los planetas de empresa.** Entran la app, la portada y sus capturas de producto, el acceso y el 404. El inventario comprobado está en el módulo aprobado; el arquitecto lo pasa a la sección 2.

**3. Qué se ve entre F1-19, F1-23 y F1-15.** Las escenas de Figma muestran el resultado final de las tres unidades, no el de esta.
| Pieza en los sistemas de órbitas | Con F1-19 | Llega en |
|---|---|---|
| Planetas | Dibujo nuevo, con el mismo tamaño, recorrido, velocidad y punto central que hoy | F1-19 |
| Sol | El de hoy | F1-23 |
| Líneas, orden de capas, distancias, máximo de 12 y etiquetas | Como hoy. **Siguen los defectos conocidos:** planetas fuera de su línea, delante del sol o encimados | F1-15 |

Mezclar en `dev` no publica nada. Si se publica antes de terminar las tres, se verán juntos los planetas nuevos con el logo, el sol y las órbitas actuales; cuándo publicar lo decide el usuario.

Requisitos del cambio:
- R1. Todo planeta de empresa debe usar el diseño elegido, en pastel, con textura y luz. (usuario; roadmap F1-19)
- R2. El detalle debe reducirse con el tamaño según el diseño. Por debajo de 12 px (sistemas de órbitas en móvil) se usa el nivel más simple; por encima de 64 px (404 y cierre de la portada), el más completo. (usuario; PRODUCT.md · principio 1)
- R3. Los 8 colores deben distinguirse entre sí y del fondo. (PRODUCT.md · Accessibility; 01-direccion-creativa.md §4.1)
- R4. El color guardado y la API no deben cambiar. (D4; 01-direccion-creativa.md §1)
- R5. Las barras, el calendario y las efemérides deben conservar sus colores. (D4; PRODUCT.md · principio 2)
- R6. El planeta de la ficha de empresa no debe llevar órbita ni luna. (D5)
- R7. El selector de color debe mostrar los planetas nuevos y seguir siendo accesible. (PRODUCT.md · Accessibility; companies.spec.md)
- R8. En los sistemas de órbitas solo debe cambiar el dibujo del planeta. (D1)

### Escenarios
| # | Dado | Cuando | Entonces | Referencia |
|---|---|---|---|---|
| E1 | Empresa guardada con `#7C9CFF` | Se abre después del cambio | Planeta en azul pastel; la API sigue devolviendo `#7C9CFF` | D4; 01 §4.2 |
| E2 | La misma empresa | Se cambia solo el nombre y se guarda | El color guardado no cambia | D4; companies.spec.md |
| E3 | Empresa con un bloque planificado y horas trabajadas | Se abre el calendario | Bloque planificado claro y trabajado pleno, con los colores de hoy | D4 |
| E4 | Cronómetro en marcha | Se mira la tarjeta Solar del cronómetro | El planeta de 12 px se distingue del naranja | PRODUCT.md · Accessibility |
| E5 | Empresa en marcha | Se abre «Tu órbita» | Planeta nuevo con su halo Solar, en el mismo recorrido que hoy | 02 §3; D1 |
| E6 | Empresa archivada | Se ven su tarjeta y su ficha | Planeta con el estado del diseño y el texto «Archivada» | companies.spec.md |
| E7 | Formulario de empresa, con el foco en los colores | Se recorren con las flechas | Cambia la marca, se ve el foco y se anuncia el nombre del color | PRODUCT.md · Accessibility |

No hay errores nuevos: la API y sus validaciones no cambian.

### Fuera de alcance
- **Logo, favicon, PDF, imagen para redes (también sus planetas) y sol de los sistemas:** F1-23. Aquí solo se diseñan.
- **Líneas, profundidad, choques, máximo de 12 y etiquetas de las órbitas:** F1-15. Aquí solo se diseñan.
- **Animaciones de la portada:** F1-20. **Icono para instalar en el móvil:** F1-07.
- **Ilustración de pantalla vacía:** es la referencia y no cambia; conserva su órbita.
- **Diales del cronómetro, indicador de carga y ficha de hora:** no son planetas.
- **Los 8 valores guardados, la API y el backend:** no cambian (D4).
- **Movimiento nuevo:** nadie lo pidió; la textura y la luz son fijas.

### Decisiones abiertas
Ninguna pendiente. Respondidas por el usuario en el GATE 0; el detalle de las opciones está en el módulo aprobado.

- D1. ¿Cómo se reparte el trabajo? — opciones: a) F1-19 planetas y propuestas, F1-23 logo, F1-15 órbitas; b) logo y planetas juntos, y F1-15. — **Respuesta:** a (usuario, 2026-12-30).
- D2. ¿Qué regla de profundidad siguen las órbitas? — opciones: a) vista desde un poco arriba; b) órbitas más abiertas, nada toca al sol; c) física literal. — **Respuesta:** a (usuario, 2026-12-30) → ADR. Se construye en F1-15; aquí guía las escenas:
  1. El centro de cada planeta va siempre sobre su línea.
  2. En la mitad trasera, el planeta y su línea pasan por detrás del sol, que los tapa.
  3. En la mitad delantera pasan por debajo del sol sin tocarlo.
  4. Dos planetas nunca se tocan, tampoco en órbitas distintas.
  5. En la mitad delantera va encima el más lejano del sol; en la trasera, el más cercano.
- D3. ¿Hasta dónde llega el logo nuevo? — opciones: a) app, páginas públicas, favicon, imagen para redes y PDF, este con una versión simplificada; b) todo menos el PDF. — **Respuesta:** a (usuario, 2026-12-30) → ADR. Se construye en F1-23.
- D4. ¿Dónde se aplica el pastel? — opciones: a) solo en los planetas, como presentación; b) en todo; c) cambiando los valores guardados. — **Respuesta:** a (usuario, 2026-12-30) → ADR.
- D5. ¿Se quita la órbita de la ficha de empresa? — opciones: a) sí; b) se conserva solo ahí. — **Respuesta:** a (usuario, 2026-12-30) → ADR: un planeta de empresa no lleva órbita propia.
- D6. ¿Qué pasa en «Tu órbita» con muchas empresas? — opciones: a) achicar en proporción, máximo las 12 más recientes y un texto con el resto; b) mostrarlas todas. — **Respuesta:** a (usuario, 2026-12-30). Se construye en F1-15.
- D7. ¿Qué etiquetas lleva la portada? — opciones: a) solo la de la empresa en marcha; b) todas; c) ninguna. — **Respuesta:** a (usuario, 2026-12-30). Se construye en F1-15.
- D8. ¿Dónde viven los criterios? — opciones: a) área nueva `visual-identity.spec.md`, `AC-VIS`; b) repartidos entre las áreas que existen. — **Respuesta:** a (usuario, 2026-12-30).

Todo lo marcado «→ ADR» cabe en un solo ADR de identidad visual, que reemplaza a ADR-014. Siguiente número libre comprobado: **ADR-022**.

### Resuelto con la opción más simple
- **Diferencia mínima entre colores (AC-VIS-02):** ninguna fuente fija un número. Se propone 10 en CIEDE2000, una medida de cuánto se distinguen dos colores a la vista. Los colores de hoy tienen un mínimo de 17,6; los tintes casi blancos del calendario, 3,9. Un pastel intermedio de prueba dio 11: es alcanzable y descarta los tonos que se confunden.
- **Estética** (textura, luz, tonos exactos, contorno y aspecto de archivada): se decide al elegir la propuesta.

### Restricciones técnicas
- Ningún código antes de que el usuario elija la propuesta en Figma (CLAUDE.md; perfil, fase de diseño).
- Archivo de Figma del proyecto, `LgsfKmELcmEVc6WxqhLR9D`, en una página nueva (perfil).
- Sin migración ni cambios en la API o en los datos (D4; deployment.md §0.5).
- Solar sigue reservado a la marca, a lo vivo y al foco: ningún planeta de empresa lo usa (01-direccion-creativa.md §4.1).
- Textura y degradados solo en los planetas, nunca en superficies de trabajo (01-direccion-creativa.md §4.1).
- El movimiento actual y el respeto de `prefers-reduced-motion` se conservan (02-movimiento.md; PRODUCT.md).
- El frontend se publica al mezclar en `main`, sin esperar al CI: se prueba en local antes (deployment.md §0.5).

### Criterios del cambio (copia textual de la spec viva)
- AC-VIS-01. (E2E) Cuando se ve un planeta de empresa en la app, la portada y sus capturas de producto, el acceso o el 404, entonces usa el diseño aprobado, con su tono pastel, su textura y su luz, y el nivel de detalle que ese diseño fija para su tamaño; el dibujo, sin contar el halo de «en marcha», no se sale del tamaño asignado al planeta; y no queda ninguno con el dibujo anterior
- AC-VIS-02. Cuando se comparan los 8 colores del planeta a 12 px, entonces la diferencia de color entre dos cualesquiera es de 10 o más (CIEDE2000), y el contorno o el relleno de cada uno contrasta al menos 3:1 con los fondos donde aparece: papel, espacio y Solar
- AC-VIS-03. (E2E) Cuando se abre, o se edita sin tocar el color, una empresa que ya existía, entonces su color guardado es el mismo, para cada uno de los 8 valores, y la API recibe y devuelve los mismos valores de color que antes
- AC-VIS-04. Cuando se ven el calendario, las efemérides o las barras por empresa, entonces usan los mismos colores que antes del cambio, y lo planificado y lo trabajado se siguen distinguiendo
- AC-VIS-05. (E2E) Cuando se abre la ficha de una empresa, activa o archivada, entonces su planeta aparece sin órbita ni luna, a 375 y a 1280 px, y no tapa el nombre ni los botones
- AC-VIS-06. (E2E) Cuando se elige un color en el formulario de empresa, entonces la marca de elegido contrasta al menos 3:1 sobre los 8 planetas, los 8 se pueden recorrer y elegir solo con el teclado y con el foco visible, y un lector de pantalla recibe el nombre de cada color y cuál está elegido

## 2. Diseño

### Diseño visual
- **Aprobado:** 2027-01-01

Ronda 3: planeta E con anillo para el logo y el sol (F1-23), el mismo planeta sin anillo para las empresas (F1-19) y «Tu órbita» (F1-15). Figma `LgsfKmELcmEVc6WxqhLR9D`, página `190:2629`. [Lámina de la ronda 3](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D?node-id=213-2629).

**Ronda 3**

| Pieza | Nodos |
|---|---|
| Lámina 1: logo con anillo | `213:2629`; oscuro `213:2632`, claro `213:2773` |
| Sin luna, oscuro / claro; con luna, oscuro / claro | `213:2916` / `213:3047`; `213:3178` / `213:3315` |
| Niveles: ≥56, 24–48, ≤20 px | `213:3454`, `213:3477`, `213:3494` |
| Lámina 2: de 48 a 12 px, oscuro / claro | `213:3507`; `213:3510` / `213:3740` |
| Favicon en pestaña clara / oscura | `213:3972` / `213:4030` |
| Lámina 3: «Tu órbita» 1280 / 375 / detalle ×1,5 | `214:2629`; `214:2632` / `214:2810` / `214:2964` |

**Anillo** (medidas sobre la caja S del logo):
- Elipse de 0,585 × 0,158 S, girada −36°. Planeta de radio 0,30 S, con las franjas giradas al plano del anillo.
- Vetas, en fracción del semieje mayor. ≥56 px: 0,66–0,705 (tenue), 0,725–0,845, 0,875–0,945 y 0,965–1 (tenue). De 24 a 48 px: 0,66–0,83 y 0,89–1. ≤20 px: 0,68–1.
- Perspectiva: la elipse de fracción k sube (1 − k) × 0,0474 S; el frente queda más ancho que el fondo.
- Capas: mitad trasera, planeta, sombra, mitad delantera. Colores opacos: la unión no se nota y no hace falta recorte.
- Sobre oscuro, de izquierda a derecha: `#FF8A4C` → `#FFC9A3` (42 %) → `#FFF4EA`; tenue `#9E4A25` → `#C48A6A` → `#D9BBA6`. Sombra sobre el planeta `#5E1B04` al 50 %. Contorno `#FFB38A`. Contraste con el fondo: 8,6:1 o más; tenue, 3,3:1 o más.
- Sobre claro: `#4A1503` → `#7A2406` (45 %) → `#C23E0D`; tenue `#9A5E49` → `#B9684A` → `#C9693F`. Filo de luz `#FFC9A3` al 85 % en lugar de sombra, bajo el contorno `#8A2A06`. Contraste con blanco: 5,3:1 o más; tenue, 3,8:1 o más.
- Polvo: unos 40 puntos diminutos, solo desde 200 px.
- Planeta del logo: ≥56 px, 3 franjas y tormenta; 28–48, 2; 24, 1; ≤20, liso.

**«Tu órbita»** (1280 px):
- Sol: caja de 84 px. Caminos: semiejes 124, 184 y 244, proporción 0,38, giro −26°; el sol, 26 px por detrás del centro.
- Línea continua de 1,5 a 3 px, opacidad de 42 % a 88 %. El primer camino pasa por detrás del planeta y queda a 4 px del anillo.
- 375 px: sol de 54 px y 2 vetas, escala 0,66 y línea de 1,4 a 2,4 px.
- **Para F1-15:** la pose dibujada cumple D2, pero entre caminos vecinos hay 22,8 px en la parte estrecha y dos planetas grandes suman hasta 30. Al girar, F1-15 debe evitar que coincidan ahí.

**Sin dibujar en Figma, aceptado por el usuario (2027-01-01):** los estados (en marcha, elegido, archivada) se construyen en F1-19 con las reglas de «Decisiones» y se comprueban en el navegador; si alguno no convence, se corrige sobre el código. Portada, acceso, PDF (20 pt, color y gris) y redes se diseñan al empezar F1-23 y F1-15.

**Ronda 2** (nodos `201:`): comparación 801. De aquí sale E; D, las cuentas y el trazo quedan descartados.

| | D · Banda única | E · Gas suave |
|---|---|---|
| Logo con cuentas, oscuro / claro | 1628 / 1843 | 2518 / 2721 |
| Logo con trazo, oscuro / claro | 2048 / 2281 | 2924 / 3155 |
| Planetas papel / espacio / Solar | 3396 / 3843 / 4288 | 4780 / 5241 / 5702 |
| Tu órbita 1280, cuentas / trazo | 6215 / 6414 | 6600 / 6786 |

**Ronda 1** (nodos `191:`, descartada): comparación 16860.

| | A · Cráteres de tinta | B · Bandas de gas | C · Grano de grabado |
|---|---|---|---|
| Lámina | 19450 | 23529 | 26801 |
| Logo oscuro / claro | 19477 / 19690 | 23556 / 23745 | 26828 / 26994 |
| Favicon; PDF color / gris | 19896; 19944 / 19975 | 23927; 23973 / 24004 | 27153; 27193 / 27224 |
| Planetas papel / espacio / Solar | 20168 / 20845 / 21522 | 24125 / 24618 / 25111 | 27321 / 27734 / 28147 |
| En marcha; elegido y foco | 22249; 22302 | 25654; 25696 | 28610; 28647 |
| Activa / archivada | 22538 / 22581 | 25908 / 25948 | 28831 / 28867 |
| Portada 1280 / 375 | 22622 / 22775 | 25987 / 26125 | 28902 / 29026 |
| Acceso 1280 / 375 | 22871 / 22998 | 26209 / 26322 | 29102 / 29203 |
| Tu órbita 1280 / 375 | 23085 / 23300 | 26405 / 26599 | 29279 / 29457 |
| Redes 1200 × 630 | 23428 | 26716 | 29570 |

**Planeta E de empresa** (orden: Voltio, Menta, Sol, Chicle, Lima, Lavanda, Rubí, Cielo; la geometría exacta está en los vectores)
- Pastel: `#B6C9FF #95EEDC #F3D595 #FAB2D5 #D0EDAA #E8D1FF #FEB7B2 #8ADCFA`
- Tono profundo, también contorno: `#2B3585 #0B4A40 #6B3500 #7A1650 #2F4A0C #4B2A86 #7C1A24 #0B4560`
- Sombra: degradado radial, pastel con 25 % de profundo. Franjas a −18°.
- Detalle: ≥56 px, 3 franjas onduladas y tormenta; 32–48, 2 franjas; 16–20, 1 franja; ≤14, color y luz.
- Diferencia: relleno 13,1; a 12 px, peor fondo, 10,4. Contorno: 9,8:1 en papel y 3,2:1 en Solar. Relleno: 10,7:1 en la tarjeta espacio y 9,9:1 en la elevada.
- Peso SVG a 64 / 12 px: 3,7 / 0,4 kB. Sin filtros; los degradados exigen identificador único.

**Logo y sol:** cuerpo `#FF5A1F`, sombra `#D63F0B`, profundo `#8A2A06`, luz `#FF8B52`.

**Tamaños:** ronda 3, logo de 464 a 12 px y «Tu órbita» a 1280 y 375 px.
**Reutilizado:** variables de color, Big Shoulders y Geist, planeta E y la composición de las pantallas. **Nuevo:** anillo y caminos; serán componentes tras la aprobación.

**Decisiones**
- Anillo de naranja cálido a claro; descartados el rosa y el azul de la foto: se confunden con los colores de empresa.
- Anillo a −36°; descartados los −22° anteriores: se leía como un trazo.
- Logo sin luna (propuesto al usuario el 2027-01-01, sin objeción; se confirma en F1-23); alternativa con luna: se lee como un punto suelto y ensucia a 16 px.
- Una banda sólida a 20 px o menos; descartadas dos vetas: el hueco se emborrona.
- Franjas del logo en el plano del anillo; descartados los −18°: el anillo parecía pegado encima.
- Favicon con ficha oscura, como hoy; descartado el fondo transparente: el anillo claro se pierde en pestañas claras.
- Caminos a −26° y sol adelantado hacia atrás; descartada la inclinación anterior: el anillo cortaba el primer camino.
- Tormenta de E lisa; descartado el núcleo oscuro: parecía un ojo.
- Contorno siempre visible; descartado solo relleno: sobre Solar da 2,0:1 o menos.
- Elegido: aro y marca de tinta, sin textura debajo; descartada la marca blanca: no contrasta con el pastel.
- Archivada: 72 % hacia gris, sin luz, contorno `#636574` (5,9:1) y texto; descartada la transparencia: borra el contorno.
- En marcha: aro Solar de 2 px separado; descartado el resplandor: se confunde con el sol.
- Móvil con geometría propia; descartado escalar: los planetas se tocan.

**Movimiento:** nada nuevo. Textura y luz fijas respecto a la pantalla; siguen el giro actual y `prefers-reduced-motion`.
**Accesibilidad:** foco Solar de 2 px por fuera del aro; una parada de tabulación y flechas entre colores; cada color con su nombre; planeta decorativo (`aria-hidden`) si el nombre de la empresa está al lado.

### Decisiones
| Decisión | Elegida | Alternativa descartada | Por qué |
|---|---|---|---|
| Fuente del dibujo | La clase CSS `.planet`, que ya usan React y Astro | Un componente por framework | Dos copias se separan con el tiempo |
| Degradados | Luz y sombra en CSS; franjas como máscara SVG teñida con dos variables | SVG con `<defs>` | Sin identificadores; 3 archivos para los 8 colores |
| Nivel de detalle | Consulta de contenedor: el planeta mide su ancho | Propiedad `size` | `cqw` y `clamp()` solo los conoce el navegador. Probado en los tres motores |
| Tamaños sin fijar en Figma | El nivel inferior hasta el corte: 16, 32 y 56 px | El nivel más cercano | Menos detalle no ensucia |
| Contorno | En `::after`, hacia dentro | `border` en `.planet` | Restaría ancho a la medición |
| Colores en Astro | Valor guardado y `stickers.ts` | Tonos a mano | Una sola tabla; corrige `#5BC8F5` |
| Archivada | Gris solo donde se lee «archivada»; sin `opacity-75` en la tarjeta | Gris en todos los usos | El color no es la única señal; la transparencia aclara el contorno |
| En marcha | Sin cambios | Rehacer el aro | Ya es Solar, de 2 px y separado |
| API y datos | No cambian | Migrar los 8 valores | Restricción de la spec (D4) |

### Archivos por área
Rutas desde `frontend/`; «01» es AC-VIS-01.

| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| Estilos | `src/styles/global.css` (`.planet`) | Reemplazar | 01, 02, 06 |
| Estilos | `src/styles/planet/bands-{1,2,3}.svg` | Crear | 01 |
| Lógica | `src/app/lib/stickers.ts` | Modificar | 01, 02, 04 |
| UI | `src/app/ui/misc.tsx` | Modificar | 01 |
| App | `src/app/features/companies/{CompaniesPage,CompanySelect,CompanyDialog}.tsx` | Modificar | 01, 05, 06 |
| App | `src/app/features/dashboard/TuOrbita.tsx` | Usar `Planet` | 01 |
| Público | `src/components/space/OrbitSystem.astro`, `src/components/landing/ProductShot.astro`, `src/layouts/AuthLayout.astro`, `src/pages/{index,404}.astro` | Color guardado | 01, 04 |
| Pruebas | `src/app/lib/stickers.test.ts`, `e2e/company-planets.spec.ts` | Crear | 01–06 |
| Pruebas | `e2e/support.ts` (`createCompany` acepta `color`) | Modificar | 01, 03 |

Cambian sin tocarlos: Dashboard, Reportes y sus diálogos, `ActivityPicker`, Actividades, `TaskDetail`, `PlannedDetail`, `TimerReminder` y `TimerViews`.

### Interfaces
```ts
// stickers.ts: cada fila de STICKERS suma `planet` (pastel) y `deep` (profundo), de ### Diseño visual.
// Un valor desconocido usa el propio valor y tinta (#0D0D12).
export function planetStyle(stored: string): { '--planet-c': string; '--planet-d': string };

// misc.tsx: desaparece `edge`.
Planet({ color, className?, style?, archived?, flat? })   // → data-archived, data-flat
CompanyDot({ color, className?, archived? })
```
En Astro: `style={{ width: cq(22), ...planetStyle('#9AE66E') }}`. `Body.color` pasa a ser el color guardado. En `ProductShot`, la barra usa `stickerFill(c.color)` y conserva su tono.

**`.planet`** (en `@layer components`):
- `container: planet / inline-size`, sin `border`. Todo uso fija su ancho.
- Fondo: luz sobre un degradado radial de `--planet-c` a su mezcla con 25 % de `--planet-d`.
- `::before`: `--planet-d` con máscara `bands-N.svg`, 1 desde 16 px, 2 desde 32 y 3 (con tormenta) desde 56. Por debajo de 16, nada.
- `::after`: contorno `--planet-d`, con el grosor de los vectores; a 12 px, 1,5 px como máximo.
- `[data-archived]`: pastel con 72 % de `#D0D3DC`, profundo `#636574`, sin luz. `[data-flat]` (color elegido): sin `::before`.
- Se eliminan `--c`, `--planet-edge` y `data-size='dot'`.

**Ficha:** se quitan los dos SVG y su caja. Planeta de 64 px en `absolute top-[68px] right-6`: bajo los botones y fuera del 70 % del nombre a 375 px.

**Selector:** `Planet` y la marca comparten celda. Radios, nombres, foco y aro ya cumplen.

**Exportar de Figma** a `.sdd/trabajo/F1-19/figma/`, cada planeta en su SVG:
- `201:4780` (papel): Voltio a 64, 48, 32, 20, 16 y 12 px, y Sol a 64. Las máscaras salen de 64, 48 y 20.
- `201:5241` (espacio) y `201:5702` (Solar): Voltio a 64 y 12 px.
- Los tres marcos, en PNG a 4×.

Si el detalle trae un segundo tono claro, va como fondo SVG blanco translúcido en `::after`.

### Migración
No.

### Dependencias nuevas
Ninguna.

### Estrategia de pruebas
CIEDE2000 y contraste se escriben dentro de la prueba unitaria. La fórmula se valida con un par publicado: Lab (50; 2,6772; −79,7751) y (50; 0; −82,7485) → 2,0425.

| Criterio | Prueba (archivo) | Qué afirma | Tipo |
|---|---|---|---|
| 01 | `company-planets.spec.ts` | En `/`, `/login`, `/404` y la app: hay planetas, con colores de la tabla, la máscara de su ancho y dibujo del tamaño de su caja. Archivada: gris y texto | E2E |
| 01 | `stickers.test.ts` | Nada en `src` contiene `--planet-edge` ni `--c:` | Unitaria |
| 02 | `stickers.test.ts` | Los 28 pares dan 10 o más en relleno, sombra y mezcla con el contorno real de 1,25 px a 12 px (calculado en el diseño: 13,1, 12,2 y, con 1,5 px, 11,3). Contorno o relleno, 3:1 o más en papel, espacio y Solar (mínimo: 3,16) | Unitaria |
| 03 | `company-planets.spec.ts` | Con los 8 valores, al cambiar el nombre, petición y respuesta conservan el color | E2E |
| 04 | `stickers.test.ts` | Los 16 tonos actuales, escritos a mano | Unitaria |
| 04 | `company-planets.spec.ts` | Calendario, efemérides y barras pintan esos tonos; planificado y trabajado difieren | E2E |
| 05 | `company-planets.spec.ts` | Activa y archivada, a 375 y 1280 px, con nombre largo: un planeta, ninguna elipse, sin cruce con nombre ni botones | E2E |
| 06 | `company-planets.spec.ts` | Flechas por los 8 radios, con nombre, `checked` y foco visible; axe | E2E |
| 06 | `stickers.test.ts` | Tinta contra pastel y sombra: 3:1 o más (calculado: 7,7) | Unitaria |

AC-VIS-03, AC-VIS-04 y el teclado de AC-VIS-06 **pasan desde el principio**: protegen lo que no debe cambiar. Mutación: solo `stickers.test.ts`.

### ADR candidatos
**ADR-022 · Identidad visual** (reemplaza a ADR-014): D2 a D5 y la construcción del planeta. El documentador corrige además `01-direccion-creativa.md` §4.2 y §6 y `02-movimiento.md` §1.

### Conceptos que se aprenden
- Separar el dato guardado de cómo se muestra evita migrar.
- Consulta de contenedor: una pieza se adapta a su propio ancho, no al de la pantalla.
- Máscara: el SVG da la forma y el CSS, el color.

## 3. Tareas
Antes de T3, el orquestador exporta de Figma lo indicado en «Interfaces».

- [x] T1. [tester] Pruebas en rojo de AC-VIS-01 a 06, y las de protección → `frontend/src/app/lib/stickers.test.ts`, `frontend/e2e/company-planets.spec.ts`, `frontend/e2e/support.ts`
- [x] T2. [desarrollador] Tabla y `planetStyle` (lógica: `stickers.ts`) → AC-VIS-02, 04
- [x] T3. [desarrollador] `.planet`, niveles y estados (estilos: `global.css`, `planet/bands-1.svg` a `bands-3.svg`) → AC-VIS-01, 02
- [x] T4. [desarrollador] `Planet`, `CompanyDot` y `CompanyName`, y su uso en `TuOrbita` y `CompanySelect` (UI y app) → AC-VIS-01
- [x] T5. [desarrollador] Tarjeta archivada y ficha sin órbita (`CompaniesPage.tsx`) → AC-VIS-01, 05
- [x] T6. [desarrollador] Selector de color (`CompanyDialog.tsx`) → AC-VIS-03, 06
- [x] T7. [desarrollador] Páginas públicas: `OrbitSystem`, `ProductShot`, `AuthLayout`, `index` y `404` → AC-VIS-01, 04
- [x] T8. [desarrollador] Comparar con los PNG de Figma a 12, 20, 48 y 64 px sobre los tres fondos, revisar los tres estados y comprobar que las órbitas siguen fluidas → AC-VIS-01, 06

## 4. Cierre

**Verificación (2027-01-01):** criterios cumplidos 6 de 6 (AC-VIS-01 a 06). Backend 464 pruebas, frontend 355 y E2E con axe 169, sin fallas; ruff, mypy, `astro check`, Prettier y compilación en verde. Sin migración. La revisión de animaciones (`review-animations`) no se corrió: el cambio no agrega movimiento y la skill solo la puede lanzar el usuario.

**ADR:** ADR-022 · Identidad visual (reemplaza a ADR-014).

**Diferencias con el diseño:**
- Las franjas se ven algo más grisáceas que en Figma en la zona de luz.
- A densidad 1x el navegador redondea el contorno a píxeles enteros.

**Añadido a pedido del usuario (2027-01-01), ajeno a los planetas:** el pie de la portada y de las páginas legales muestra el año actual (`CurrentYear.astro`), en lugar de «2026» fijo. Sin cambios en los textos legales.

**Pendiente para otras unidades:**
- F1-23: logo con anillo, sol, favicon, PDF e imagen para redes; confirmar que el logo va sin luna.
- F1-15: líneas, profundidad (D2), choques, máximo de 12 y etiquetas de las órbitas.

**Hallazgos ajenos, sin arreglar:**
- A 375 px, el «/ h» de la tarifa se sale de su tarjeta en la ficha de empresa.
- En «Tu órbita», un planeta puede tapar la etiqueta «en marcha» (F1-15).
