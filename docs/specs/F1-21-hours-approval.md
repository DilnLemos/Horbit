# F1-21 · Enviar las horas a la empresa para que las apruebe

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-21 — Exportar las actividades realizadas para una empresa, para que apruebe las horas antes de la cuenta de cobro
- **Issue:** #13
- **Rama:** feat/orbit-empty-states, con un solo PR a `dev` (#12) para las dos entregas, por decisión del usuario
- **Spec viva:** docs/specifications/pdf-export.spec.md (AC-PDF-02, 04 y 07 modificados; AC-PDF-08…10), docs/specifications/reports.spec.md (AC-REP-08…13)

## 1. Spec

### Contexto
Antes de pasar la cuenta de cobro al contador, la empresa debe aprobar las horas. Hoy Horbit solo
exporta la cuenta de cobro, que pide número de reporte y se presenta como un cobro. Esta unidad
agrega el paso previo: desde Reportes se envían las horas de un período como **PDF de horas** o como
**enlace temporal de solo lectura**. La aprobación llega por fuera de Horbit, con un mensaje o una firma.

### Entregas
| | Entrega 1 | Entrega 2 |
|---|---|---|
| Qué | PDF de horas, cuenta de cobro resumida y firmas opcionales en ambos | Enlace temporal |
| Criterios | AC-PDF-02, 04, 07, 08, 09 y 10 | AC-REP-08 a 13 |
| Migración | No | Sí, solo aditiva |

La entrega 1 se puede usar sin la 2. Nada va a `main` en esta unidad.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| Plan aprobado (usuario) | Alcance, reglas, vencimientos, firmas y orden de trabajo de F1-21 |
| roadmap F1-21 | Exportar las actividades realizadas para que la empresa apruebe las horas antes de la cuenta de cobro |
| roadmap 4.2, P-01, P-09 | El enlace público figura como función Pro; el usuario lo deja gratis en la beta y se reevalúa con los planes |
| reports.spec.md · Comportamiento, AC-REP-02, 03 y 06 | Qué registros entran, totales exactos, empresa ajena 404, período inválido 422 |
| pdf-export.spec.md · Contenido, AC-PDF-01…07 | Contenido y formato del PDF actual, número de reporte y aviso legal |
| ADR-004; security-architecture.md | Sesión por cookie, verificación de `Origin`, consultas filtradas por cuenta |
| ADR-006 | Importes redondeados por registro; el total es su suma |
| ADR-007 | Fechas y horas en la zona de la persona usuaria |
| ADR-010, ADR-016 | Token de 256 bits, en la base solo su hash; un token así no necesita límite de intentos |
| ADR-011 | El PDF sale de los mismos datos que el reporte JSON |
| api-contracts.md · Errores | 401 `not_authenticated`, 404 `not_found`, 422 `validation_error`, 429 `rate_limited`; `share_unavailable` es nuevo |
| admin.spec.md · suspensión | Una cuenta suspendida no puede usar la app |
| CLAUDE.md · Producción; deployment.md §0.5 | Migración aditiva, API compatible, textos legales solo con aprobación del usuario |
| PRODUCT.md · Principios 1 y 2; Accessibility | Precisión; lo planificado nunca se cobra; WCAG 2.2 AA |

No hay contradicciones entre fuentes que decidir: donde el roadmap 4.2 marca el enlace como Pro, manda
la decisión del usuario.

### Alcance
Cambios en las specs vivas:
- `pdf-export.spec.md`: **agregados** «Dos documentos» y AC-PDF-08, 09 y 10. **Modificados** porque la
  cuenta de cobro ya no lleva detalle:
  - AC-PDF-02: exige el resumen y prohíbe los datos de cada registro.
  - AC-PDF-04: los 300 registros se prueban en el PDF de horas; la cuenta de cobro pagina por su resumen.
  - AC-PDF-07: el número es solo de la cuenta de cobro.
  - AC-PDF-01, 03, 05 y 06 no cambian; 03 y 05 valen para los dos documentos.
- `reports.spec.md`: **agregados** «Enlace temporal de solo lectura» y AC-REP-08 a 13, señalados como
  pendientes de la entrega 2. Al terminarla se quita ese aviso, sin tocar los criterios.

Requisitos de la entrega 1:
- R1. El PDF de horas y el enlace deben usar las mismas horas que la cuenta de cobro: registros terminados y facturables de actividades no canceladas, estén o no completadas o entregadas. (plan, regla 1; AC-REP-02; ADR-011)
- R2. Cuando se pide el PDF de horas, el sistema debe entregar detalle, resumen y «Valor de las horas», sin número de reporte ni notas. (plan, regla 5; ADR-006)
- R3. Cuando se pide la cuenta de cobro, el sistema debe entregar solo resumen por actividad y totales, más las partes, el número y el aviso legal. (plan, regla 5)
- R4. Cuando se marca la casilla de firmas, cualquiera de los dos PDF debe terminar con el espacio para firmar; por defecto no lo lleva. (plan)
- R5. Una petición sin los parámetros nuevos debe seguir funcionando y dar la cuenta de cobro resumida. (deployment.md §0.5.2)
- R6. La vista previa del diálogo, el `README.md` y las dos frases de la landing que prometen el detalle en la cuenta de cobro deben decir lo que el documento contiene ahora. La pantalla de Reportes conserva su detalle. (plan; PRODUCT.md, principio 5)

Requisitos de la entrega 2:
- R7. Cuando se crea un enlace, el sistema debe guardar una copia fija del reporte y entregar el enlace una sola vez. (plan, regla 2; ADR-016)
- R8. El enlace debe vencer en 30 minutos, 1 hora, 12 horas o 24 horas, sin otras opciones, y poder revocarse antes. (plan, regla 3)
- R9. Quien tenga el enlace debe ver solo la lista cerrada de «Contenido visible» de la spec viva. (plan, regla 4)
- R10. Un enlace que no se puede abrir debe responder siempre igual, sin revelar el motivo. (plan; security-architecture.md)
- R11. Cada cuenta debe ver y revocar solo sus enlaces. (ADR-004; security-architecture.md)
- R12. Antes de crear el enlace, el diálogo debe avisar que cualquiera que lo tenga verá horas, tarifas e importes. (plan)
- R13. La página pública debe quedar fuera de buscadores y del sitemap, con un título genérico, y mostrar los estados cargando, disponible, no disponible y error de red con reintento. (plan; deployment.md §0.5.3)
- R14. Los diálogos y la página pública deben cumplir WCAG 2.2 AA: teclado, foco visible, estados anunciados y `prefers-reduced-motion`. (PRODUCT.md · Accessibility)
- R15. La política de privacidad debe explicar el enlace, con el texto que apruebe el usuario. (plan; CLAUDE.md · Producción)

### Escenarios
| # | Entrega | Dado | Cuando | Entonces |
|---|---|---|---|---|
| E1 | 1 | Marzo con 3 h 30 min a $ 85.000 el 5 de marzo, de 22:00 a 01:30 | Se descarga el PDF de horas | Fila del 05/03/2026, 22:00 y 01:30 (+1 d); «Valor de las horas» $ 297.500 (R2) |
| E2 | 1 | E1 | Se descarga la cuenta de cobro con número 4 | Resumen con 3:30:00 y $ 297.500, `N4°`; sin 05/03/2026, 22:00 ni 01:30 (R3) |
| E3 | 1 | Una actividad pendiente con horas facturables y otra con horas no facturables | Se descarga el PDF de horas | Aparece solo la primera (R1) |
| E4 | 1 | El contenido termina casi al final de la página | Se pide con firmas | El bloque de firmas pasa entero a la página siguiente (R4) |
| E5 | 1 | `kind=otro` o `signatures=quizas` | Se pide el PDF | 422 `validation_error` (R5) |
| E6 | 1 | Período sin registros | Se pide cualquiera de los dos PDF | PDF válido con total $ 0 y «Sin actividades en el período» (AC-PDF-05) |
| E7 | 2 | Enlace de 30 minutos creado a las 10:00:00 | Se abre a las 10:29:59 y a las 10:30:00 | Abre la primera vez; 404 `share_unavailable` la segunda (R8, R10) |
| E8 | 2 | Enlace vigente con un registro de 2 h | El registro se corrige a 1 h | El enlace sigue mostrando 2 h y su importe; uno nuevo muestra 1 h (R7) |
| E9 | 2 | Vencimiento de 2 horas o de 7 días | Se intenta crear | 422 `validation_error`; no se crea nada (R8) |
| E10 | 2 | Token inventado, vencido, revocado o de cuenta suspendida | Se abre | El mismo 404 `share_unavailable` (R10) |
| E11 | 2 | Enlace de la cuenta A | La cuenta B intenta revocarlo | 404 `not_found`; sigue abriendo (R11) |
| E12 | 2 | Sin sesión | Se intenta crear, listar o revocar | 401 `not_authenticated` (R11) |
| E13 | 2 | 10 enlaces creados en las últimas 24 horas | Se crea otro | 429 `rate_limited` (usuario, H7) |
| E14 | 2 | Página pública abierta y servidor dormido | Tarda cerca de un minuto | Se ve el estado de carga, no un error (R13) |
| E15 | 2 | Sin conexión al abrir | Falla la petición | Error de red con «Reintentar», distinto de «no disponible» (R13) |

### Fuera de alcance
- **Aprobar o comentar desde el enlace, y registrar la aprobación:** llega por fuera de Horbit. Sin unidad.
- **Bloquear las horas aprobadas:** si se editan después, la cuenta de cobro puede diferir. Sin unidad.
- **Enviar por correo desde Horbit, y límites por plan:** Fase 2 (P-09 y P-04, tras P-01).
- **Contraseña del enlace, contador de visitas y descarga del PDF desde la página pública:** sin unidad.
- **Volver a copiar un enlace ya creado:** solo se guarda su hash; se crea otro.
- **Cambios en `terminos.astro` y en `docs/product/guion-demo-beta.md`:** no se tocan.

### Decidido por el usuario
- Entran las dos formas, PDF y enlace, con tarifa e importes siempre visibles.
- Cada registro lleva título y descripción de la actividad, sin notas.
- Vencimientos: 30 min, 1 h, 12 h y 24 h, nada más.
- La cuenta de cobro queda solo con el resumen por actividad y los totales.
- Casilla para incluir o no las firmas en los dos PDF.
- El enlace es gratis en la beta.

### Supuestos
Lo menor que el plan no detalla. **Aún no vistos por el usuario:**
- S1. El PDF de horas lleva los mismos datos de las partes que la cuenta de cobro, incluidos documento, NIT y correos: se envía a la propia empresa. El enlace no los lleva.
- S2. En los PDF la descripción se recorta a 160 caracteres, como hoy; en el enlace sale completa.
- S3. El enlace no muestra el estado de las actividades (pendiente, completada…), igual que los PDF. La pantalla de Reportes sí lo conserva.
- S4. Sin horas en el período, «Enviar a aprobación» está deshabilitado, igual que el botón de la cuenta de cobro.
- S5. Se pueden crear enlaces de una empresa archivada, porque sus reportes también se pueden consultar.
- S6. Si una cuenta suspendida se reactiva antes del vencimiento, su enlace vuelve a abrir.
- S7. Revocar no pide confirmación adicional: basta con crear otro enlace. Lo que ya está en pantalla de quien lo abrió no se borra.
- S8. Los enlaces no se incluyen en la descarga de datos (son copias de datos que ya van en ella) ni aparecen en el panel de administración (ADR-015).

### Texto propuesto para `privacidad.astro` (entrega 2)
> **Aprobado con el plan en el GATE 1 (2026-12-23).** Es una redacción, no una opinión legal.

1. **Sección 3, Finalidades.** En el segundo punto, cambiar «generar la cuenta de cobro en PDF» por:
   > Guardar tus empresas, actividades, registros de tiempo y tarifas para calcular importes y generar la cuenta de cobro y el reporte de horas en PDF.
2. **Sección 3, Finalidades.** Agregar después un punto nuevo:
   > Mostrar una copia de tu reporte a quien tú decidas, solo si creas un enlace temporal. Cualquier persona que tenga el enlace verá, sin iniciar sesión, tu nombre, el nombre de la empresa, el período, y las actividades con sus descripciones, fechas, horas, tarifas e importes. No verá tu documento, tu correo ni tus notas. El enlace vence en el plazo que elijas, de máximo 24 horas, y puedes revocarlo antes.
3. **Sección 9, Conservación y supresión.** Agregar un párrafo al final:
   > Un enlace temporal deja de abrirse cuando vence o cuando lo revocas. Si lo revocas, borramos su copia de nuestra base de datos en ese momento. Si vence, la borramos automáticamente en ese momento o, si el servicio está detenido, cuando vuelva a funcionar. No podemos recuperar lo que otra persona ya haya visto, guardado o reenviado.

   (La frase del vencimiento la cambió el usuario tras el GATE 2, con el borrado automático.)

**Fecha:** si la entrega 2 se publica el 28 de diciembre de 2026, comparte la fecha ya fijada en la
política y en `TERMS_VERSION`. Si se publica después, hacen falta fecha y versión nuevas.

### Decisiones abiertas
Ninguna.

### Restricciones técnicas
- Un solo cálculo para pantalla, PDF y copia del enlace; el frontend no calcula dinero. (ADR-006, ADR-011)
- API compatible hacia atrás: los parámetros nuevos son opcionales. (deployment.md §0.5.2)
- El backend anterior ignora los parámetros que no conoce: mientras se despliega, pedir el PDF de horas devolvería la cuenta de cobro. El diseño técnico debe evitar que se presente como reporte de horas. (deployment.md §0.5.2)
- Migración solo aditiva y en un paso. (CLAUDE.md · Producción)
- El token tiene 256 bits, en la base solo queda su hash y no viaja en la ruta ni en la consulta de ninguna petición, para que no quede en registros ni en Sentry. (plan; ADR-016)
- La respuesta pública declara cada campo; nunca reutiliza el reporte completo, que incluye correos y documento. (plan; ADR-015 como precedente)
- Límite de 10 enlaces creados por cuenta cada 24 horas; antes eran 20 por hora. Abrir no lleva límite. (usuario, H7; ADR-016)
- Los vencidos se borran solos, con el hilo que ya usan los recordatorios. (usuario, tras el GATE 2; ADR-017)
- Hora actual con `clock.now()`; fechas y horas en la zona de la persona usuaria, también para quien abre el enlace. (ADR-007)
- Sin dependencias, servicios de pago ni variables de entorno nuevas. (plan; perfil · Producción 8)

### Criterios del cambio (copia textual de las specs vivas)
**Entrega 1 — PDF de horas y cuenta de cobro resumida**
- AC-PDF-02 (modificado). Cuando se genera la cuenta de cobro, entonces su texto contiene nombre del profesional, empresa, período, resumen por actividad (registros, duración, tarifas e importe), total y aviso legal, y no contiene la fecha, la hora de inicio, la hora de fin ni la descripción de ningún registro
- AC-PDF-04 (modificado). Cuando el reporte de horas tiene 300 registros, o la cuenta de cobro tiene tantas actividades que no caben en una página, entonces se generan varias páginas, todas con "Página X de Y" correcto y sin perder ninguna fila
- AC-PDF-07 (modificado). Con `number` la cuenta de cobro muestra `N{number}°` en la esquina superior derecha de cada página; sin él no aparece, y en el reporte de horas no aparece nunca; fuera de 1–9999 → 422; el diálogo de la cuenta de cobro lo pide («Número de reporte») y no descarga sin él
- AC-PDF-08. Cuando se pide `GET /reports/pdf` con `kind=hours`, entonces el PDF se titula «Reporte de horas — Para aprobación», lista cada registro con fecha, título y descripción breve de la actividad, inicio, fin, duración, tarifa e importe, incluye el resumen por actividad y muestra «Valor de las horas» igual a `totals.amount` del reporte JSON; no contiene «Cuenta de cobro», «Total a cobrar» ni las notas de los registros, y el archivo se llama `horbit-reporte-de-horas-<empresa>-<desde>_<hasta>.pdf`. Sin `kind` sale la cuenta de cobro; otro valor → 422 `validation_error`
- AC-PDF-09. Cuando se pide cualquiera de los dos PDF con `signatures=true`, entonces termina con el espacio de nombre, firma y fecha para «Prestador» y «Aprobado por», completo en una sola página; sin el parámetro o con `false`, ese espacio no aparece
- AC-PDF-10. (E2E) Cuando en Reportes se pulsa «Enviar a aprobación», entonces un diálogo que no pide número de reporte descarga el PDF de horas; en ese diálogo y en el de la cuenta de cobro, la casilla «Incluir espacio para firmas» empieza desmarcada y el PDF descargado trae las firmas solo si se marca

**Entrega 2 — Enlace temporal**
- AC-REP-08. Cuando se crea un enlace con un vencimiento de 30 minutos, 1 hora, 12 horas o 24 horas, entonces la respuesta lo trae una sola vez y el enlace abre hasta un segundo antes de cumplirse ese tiempo y deja de abrir justo al cumplirse; cualquier otro vencimiento o un período inválido → 422 `validation_error`; el enlace 21 de la misma cuenta en una hora → 429 `rate_limited`
- AC-REP-09. Cuando, después de crear el enlace, se edita o borra un registro, o cambian la actividad, la empresa o el nombre del profesional, entonces el enlace sigue mostrando los mismos registros, importes, totales y fecha de la copia que al crearlo, y sus totales son los que tenía el reporte JSON en ese momento
- AC-REP-10. Cuando se abre un enlace inventado, vencido, revocado, de una cuenta suspendida, o de una empresa o cuenta eliminada, entonces la respuesta es la misma en todos los casos: 404 `share_unavailable`, con idéntico cuerpo; un enlace vigente abre sin sesión y también con la sesión de otra cuenta
- AC-REP-11. Cuando se abre un enlace vigente, entonces la respuesta contiene solo los campos de «Contenido visible»: ni documento de identidad, ni correos, ni NIT, ni descripción de la empresa, ni notas, ni identificadores internos; y ninguna columna de la base de datos ni la lista de enlaces vigentes contiene el token del enlace
- AC-REP-12. Cuando una cuenta lista o revoca enlaces, entonces solo alcanza los suyos: la lista trae los vigentes de la empresa pedida; crear o listar con una empresa ajena, o revocar un enlace ajeno o inexistente → 404 `not_found` sin cambiar nada; sin sesión → 401 `not_authenticated`; eliminar la empresa o la cuenta borra sus enlaces
- AC-REP-13. (E2E) Cuando en «Enviar a aprobación» se crea un enlace (24 horas preseleccionadas, sin más opciones que las cuatro) y se abre en un navegador sin sesión, entonces se ven el detalle con títulos y descripciones, el resumen, los totales y la fecha de la copia, en una página marcada `noindex`; tras pulsar «Revocar», al recargar esa página se ve que el enlace no está disponible

## 2. Diseño

### Diseño visual
- **Aprobado:** 2026-12-23, con los cambios que pidió el usuario en «no disponible», «error de red» y la órbita, ya aplicados.
- **Figma:** [13 · Enviar a aprobación](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D/?node-id=119-2629), `fileKey` `LgsfKmELcmEVc6WxqhLR9D`, página `119:2629`.
- **Tamaños:** 1440 y 390; PDF en Carta. En `/reporte`, tabla desde 640 px y lista por debajo.

| Pantalla (criterio) | Estado | Escritorio | Móvil |
|---|---|---|---|
| Reportes (AC-PDF-10) | activo | `121:3957` | `121:4690` |
| | sin horas, deshabilitado | `121:4327` | `122:4277` |
| Aprobación, entrega 1 (AC-PDF-10) | PDF | `120:2700`; en contexto `123:4415` | `120:2754` |
| | generando | `120:2807` | `120:2860` |
| | error | `120:2923` | `120:2986` |
| Aprobación, entrega 2 (AC-REP-08, 12, 13) | PDF | `120:3047` | `120:3108` |
| | enlace, sin vigentes | `120:3182` | `120:3256` |
| | enlace, con vigentes | `120:3347`; en contexto `123:4759` | `120:3438` |
| | creando | `120:3527` | `120:3616` |
| | creado | `120:3710` | `120:3804` |
| | copiado | `120:3897` | `120:3990` |
| | error al copiar | `120:4088` | `120:4186` |
| | error al crear | `120:4285` | `120:4384` |
| | límite de 10 por día | `120:4483` | `120:4582` |
| | lista cargando | `120:4661` | `120:4740` |
| | error de la lista | `121:3775` | `121:3866` |
| | revocando y error al revocar | `120:4839` | `120:4938` |
| Cuenta de cobro (AC-PDF-07, 10) | sin firmas | `122:4640` | `123:4323` |
| | con firmas | `122:4919` | `123:4368` |
| `/reporte` (AC-REP-10, 11, 13) | disponible | `124:4922` | `124:5192` |
| | cargando | `124:4954` | `124:5223` |
| | no disponible | `124:4980` | `124:5249` |
| | error de red | `124:5013` | `124:5282` |

**PDF:** cuenta de cobro `127:4961` y con firmas `127:5096` (AC-PDF-02, 09); reporte de horas, página 1 `127:5369` y página 2 con firmas `127:5484` (AC-PDF-08, 09).

- **Reutilizado:** `Dialog`, `Button`, `Field`, `Segmented`, `Planet`, `Figure`, `EmptyState`, `Spinner`, `Logo`, toasts y tokens.
- **Nuevo** (`119:2834`): casilla con ayuda (amplía `Checkbox`), mensaje, fila de enlace vigente, registro móvil e iconos Lucide `Send`, `Link` y `Copy`.

| Decisión | Descartado | Por qué |
|---|---|---|
| «Enviar a aprobación» secundario, antes de exportar | Dos botones principales; menú | Sigue el orden real y deja una sola acción principal |
| Entrega 1 sin selector de forma | Pestaña «Próximamente» | No promete lo que no existe |
| Diálogo de una columna, sin vista previa | Vista previa como en la cuenta de cobro | El enlace no tiene documento que previsualizar; el ancho no cambia entre formas |
| Tras crear, el enlace reemplaza al formulario | Enlace debajo del formulario | Solo se ve una vez: copiar es la única acción principal |
| «Revocar» en la fila, sin confirmar | Segundo diálogo | S7 |
| Registros en lista en móvil | Tabla con desplazamiento lateral | El importe quedaría oculto |
| `/reporte` dice cómo responder | Botón «Aprobar» | La aprobación llega por fuera |
| Empresa sin planeta en `/reporte` | Planeta de color | El color no está en «Contenido visible» |
| Líneas de firma en blanco | Nombre ya escrito | Quien firma puede ser otra persona |

**Corrección pedida: «no disponible» y «error de red»**

| | Escritorio | Móvil |
|---|---|---|
| Ilustración | 520 × 300 | 358 × 208 |
| Título (`display`, `line-height` 1,1 / 1,02) | 80 px, una línea | 56 px |
| Texto, equilibrado (`text-wrap: balance`) | 20 px | 17 px |
| «Reintentar» (tamaño `lg` nuevo en `Button`) | 52 px, texto 16 | igual |

- Mensaje centrado en el alto libre de la hoja. Pie al fondo con línea superior: en fila en escritorio, centrado en móvil. Con poco alto, encoge la ilustración antes que el texto; nunca se recorta.
- **Órbita en dos arcos,** `viewBox="0 0 520 300"`, pintada en este orden:
  1. Arco de atrás: `M19.4 210A248 72 -14 0 1 500.6 90`; `ink-3`, 2,5 px, guiones 9/9.
  2. Planeta: `cx=260 cy=150 r=130`; `sunken`, borde `ink` 3 px; encima, sombra (`ink` al 12 %) y brillo.
  3. Arco de delante: `M500.6 90A248 72 -14 0 1 19.4 210`; `ink`, 3,5 px, continuo.
  4. Satélite sobre el arco de delante: `cx=388.3 cy=183.5 r=17`; `surface`, borde `ink`.
- En móvil, la misma figura con trazos de 2, 2,5 y 3 px. Descartado: una sola elipse, que no puede pasar por detrás y por delante a la vez.
- Reportes sin horas (`121:4327`, `122:4277`): misma órbita, a 260 × 150.
- **En todo Horbit** (pedido por el usuario el 2026-12-23): la misma figura en Actividades, Empresas, Reportes y Administración, a 260 × 150 con `EmptyState`; «Sin acceso», a 520 × 300 y 358 × 208. En la app los trazos escalan con la figura. El detalle de empresa conserva su planeta de color y gana el arco de delante. Va en un PR propio a `dev`, antes de la entrega 1.

**Comportamiento**
- El cuerpo del diálogo se desplaza; el pie queda fijo. Al generar o crear, no se cierra.
- «Creado» se conserva al cambiar a PDF y volver; se pierde al cerrar. «Copiado» vuelve a «Copiar enlace» a los 2 s.
- Al revocar, la fila desaparece, sale el aviso «Enlace revocado. Ya no abre.» y el foco pasa al título de la lista.
- La zona horaria se escribe con su nombre («hora estándar de Colombia»).

**Movimiento**
- Diálogos y avisos, con sus animaciones actuales. Cambiar de forma: fundido de 120 ms, sin animar el alto. Icono de copiar a visto: fundido y `scale(.9→1)`, 160 ms.
- `/reporte`: esqueleto tras 300 ms; el contenido entra con fundido de 120 ms. Datos sin animación.
- Ilustración: quieta, también con movimiento reducido.
- Movimiento reducido: solo opacidad; spinner y esqueleto quietos.

**Accesibilidad**
- Texto medido: mínimo 4,6:1. Controles de 44 px. Casilla: toda la fila pulsa.
- Foco Solar: 3,1:1 sobre blanco, pero 2,8:1 sobre la hoja. En `/reporte`, fuera de la tarjeta, usar `solar-text`.
- Tabulación en orden visual. Al crear, foco en «Copiar enlace».
- «Vence en» y «Cómo lo envías»: grupos con nombre; opciones leídas completas («30 minutos»). «Revocar» incluye período y vencimiento en su nombre.
- `role="status"` al cargar, crear y copiar; `role="alert"` en errores. Ilustraciones decorativas ocultas.

### Decisiones
| # | Elegida | Descartada | Por qué |
|---|---|---|---|
| 1 | Un solo `render_report_pdf` con `kind`: cambian los textos y si va el detalle | Dos funciones o módulos | Comparten partes, resumen, totales y pie |
| 2 | Descargar el PDF de horas solo si el archivo servido empieza por `horbit-reporte-de-horas-` | Endpoint nuevo; cabecera extra | El backend anterior ignora `kind`; el nombre ya lo delata |
| 3 | Copia en JSONB con esquema propio, `model_dump(mode="json")` | Guardar ids y recalcular; `ReportOut` | Restricción de la spec: copia fija y campos cerrados |
| 4 | Una consulta: hash, sin vencer y cuenta no suspendida | Comprobar caso por caso | Un único 404, sin pistas |
| 5 | Orden: validar → propiedad y período → contar → guardar | Contar primero | Un 422 o 404 no gasta cupo |
| 6 | La API devuelve `url` con `FRONTEND_URL` | Armarla en el navegador | Igual que los enlaces de correo |
| 7 | Página pública propia; `ReportView` no se toca | Compartirlo (sugerido en el plan) | Difieren en estado, tarifa, «+1 d», móvil y paginado: serían más condiciones que código común |
| 8 | `useEffect` con `AbortController`, sin TanStack Query | Proveedor de consultas | Una petición; abrir no cambia nada, repetirla es inocuo |
| 9 | «Reintentar» con `.btn .btn-primary h-13` | Talla `lg` en `Button` | Un solo uso; esas clases ya sirven a páginas estáticas |
| 10 | Zona con `Intl`, `longGeneric` | `long`; tabla propia | `long` diría «estándar» u «horario de verano» según la fecha |
| 11 | Sin índice en `company_id` | Indexarlo | Tabla diminuta; hay índice por `user_id` |
| 12 | Excluir los datos de `report_shares` de la copia de seguridad — aprobado | Dejarlos | Los respaldos duran 30 días: una copia revocada seguiría ahí |

### Archivos por área
| Entrega · área | Archivo | Acción | Criterio |
|---|---|---|---|
| 1 · backend `modules/reports/` | `router.py`, `schemas.py`, `service.py`, `pdf.py` | modificar | PDF-02, 04, 07, 08, 09 |
| 1 · frontend `features/reports/` | `reportPdf.ts`, `parts.tsx`, `ApprovalDialog.tsx` | crear | PDF-08, 10 |
| | `ExportDialog.tsx`, `ReportsPage.tsx` | modificar | PDF-07, 10 |
| 1 · `app/ui/` | `Field.tsx`: `Checkbox` con `hint` | modificar | PDF-10 |
| 1 · textos | `README.md`, `pages/index.astro` (2 frases) | modificar | R6 |
| 2 · backend | `reports/models.py`, `reports/shares.py`, `versions/0007_report_shares.py` | crear | REP-08 a 12 |
| | `reports/{router,schemas}.py`, `app/models.py`, `main.py`, `core/rate_limit.py` | modificar | REP-08 a 12 |
| 2 · frontend app | `features/reports/ShareLink.tsx` | crear | REP-08, 12, 13 |
| | `ApprovalDialog.tsx`, `api/{hooks,types}.ts`, `ui/misc.tsx` (`Segmented`: `ariaLabel` por opción) | modificar | REP-13 |
| 2 · página pública | `pages/reporte.astro`, `components/report/SharedReportPage.tsx` | crear | REP-10, 11, 13 |
| | `lib/format.ts` (zona), `astro.config.mjs` (sitemap) | modificar | REP-13 |
| 2 · con permiso | `privacidad.astro`, `.github/workflows/backup.yml` | modificar | R15 |

### Interfaces
**Entrega 1**
```python
ReportKind = Literal["billing", "hours"]                      # schemas.py
report_pdf(..., kind: ReportKind = "billing", signatures: bool = False)
render_report_pdf(report, number=None, *, kind="billing", signatures=False) -> bytes
pdf_filename(report, kind="billing") -> str
```
- `pdf.py`: un diccionario por `kind` (título, nombre, rótulo del total); `_detail(report, zone)` recibe el código actual sin cambios; `_signatures()` es un `KeepTogether`. Con `hours`, `number` se ignora. Vacío: el mensaje sale en ambos.
- `reportPdf.ts`: `expectedFilename(report, kind)` y `fetchReportPdf(report, { kind, signatures, number? })`. Si llega otro documento, lanza `ApiError(0, 'stale_server', 'Horbit se está actualizando. Inténtalo de nuevo en unos minutos.')` y no guarda nada.
- `parts.tsx`: `Row`, casilla de firmas y mensaje de error, usados por ambos diálogos.

**Entrega 2**

| Endpoint | Entrada | Salida |
|---|---|---|
| `POST /reports/shares` | `{company_id, from, to, expires_in_minutes: 30\|60\|720\|1440}` | 201 `{id, period, created_at, expires_at, url}` |
| `GET /reports/shares?company_id=` | — | `{items: [{id, period, created_at, expires_at}]}` |
| `DELETE /reports/shares/{id}` | — | 204 |
| `POST /shared-reports/open` (`public_router`) | `{token}`, máx. 200 | `SharedReportOut` |

- `SharedSnapshot`: `professional_name`, `company_name`, `period`, `currency`, `timezone`, `time_format`, `generated_at`, `entries[]` (`date`, `task_title`, `task_description`, `started_at`, `ended_at`, `duration_seconds`, `hourly_rate`, `amount`), `tasks[]` (`title`, `entries_count`, `duration_seconds`, `rates`, `amount`), `totals`. `SharedReportOut` añade `expires_at`, que sale de la columna.
- Dinero como texto y fechas ISO; ida y vuelta comprobada sin pérdida. Al leer se valida y se ignora lo sobrante. **Regla:** un campo nuevo lleva valor por defecto, porque puede haber copias de hasta 24 h.
- `expires_at = generated_at + plazo`; abre si `expires_at > clock.now()`.
- `report_shares = RateLimiter("report_shares", max_hits=10, window_seconds=86400)`, en `ALL_LIMITERS`, clave `user:<id>`.
- Si la empresa se borra mientras se crea, `IntegrityError` → 404 `not_found`.
- **Token:** solo en `url` y en el cuerpo de `open`. No se registra; Sentry ya descarta cuerpos y variables.
- **`/reporte`:** `client:only`, con `fallback` de carga. Token de `location.hash`; sin él, «no disponible» sin petición. `hashchange` recarga, por si se pega otro enlace en la misma pestaña. `share_unavailable` o 422 → «no disponible»; cualquier otro error → reintento.
- **«+1 d»:** `daysBetween(date, localDate(ended_at, timezone)).length - 1`.
- **Zona:** Node 24, Chromium 159 y WebKit 27 dan «hora estándar de Colombia». Firefox no se probó. Con datos de idioma antiguos puede salir «GMT-5»: correcto, menos legible.
- **Ilustración:** `ui/planet-undiscovered.svg`, ya compartida por `EmptyState` y «Sin acceso»; `/reporte` la usa como `<img alt="">`, sin componente nuevo.
- **Movimiento:** CSS con `fade-in` existente; copiar a visto, transición de `opacity` y `scale`.

### Migración
Entrega 1: **No**. Entrega 2: `0007`, aditiva, en un paso, sin tocar datos. Tabla `report_shares`:

| Columna | Tipo |
|---|---|
| `id` | uuid, PK |
| `user_id` | uuid, FK `users` `ON DELETE CASCADE`, índice |
| `company_id` | uuid, FK `companies` `ON DELETE CASCADE` |
| `token_hash` | `CHAR(64)`, único |
| `period_from`, `period_to` | date |
| `snapshot` | jsonb |
| `expires_at` | timestamptz |
| `created_at` | timestamptz, `now()` |

Todas `NOT NULL`. Borrar empresa o cuenta borra sus enlaces en la base. `downgrade` elimina la tabla.

### Dependencias nuevas
Ninguna. Tampoco variables de entorno.

### Estrategia de pruebas
| Criterio | Prueba | Qué afirma | Tipo |
|---|---|---|---|
| PDF-02 | `test_reports_pdf.py` | Resumen y total; sin fecha, horas ni descripción del registro | integración |
| PDF-04 | ídem | 300 filas en horas; muchas actividades en la cuenta, ninguna perdida | integración |
| PDF-07 | ídem | `N4°` en cada página de la cuenta; nunca en horas | integración |
| PDF-08 | ídem | Contenido, exclusiones, total = JSON, nombre; `kind=otro` → 422 | integración |
| PDF-09 | ídem | Firmas en ambos, en una sola página aun al borde; ausentes por defecto | integración |
| PDF-08 | `reportPdf.test.ts` | Si sirven una cuenta de cobro, error y nada guardado | Vitest |
| PDF-10 | `e2e/reports.spec.ts` | Texto del PDF con y sin casilla (`pdfText` en `support.ts`, con `pypdf`) | E2E |
| REP-08, 09 | `test_report_shares.py` | Cuatro plazos, un segundo antes y justo al cumplirse; 429 en el 21; copia intacta | integración |
| REP-10 | ídem | Cuerpos idénticos en los seis casos; abre sin sesión y con otra | integración |
| REP-11 | ídem | Conjunto exacto de claves, recursivo; el token no está en la base ni en la lista | integración |
| REP-12 | ídem, `test_security.py`, `test_account.py` | Aislamiento, 401 y cascadas | integración |
| REP-10, 13 | `SharedReportPage.test.tsx`, `format.test.ts` | Sin token no hay petición; red → reintento; «+1 d»; zona | Vitest |
| REP-13 | `e2e/reports.spec.ts`, `a11y.spec.ts` | Crear, abrir sin sesión, `noindex`, revocar; axe en diálogos y página | E2E |

**La entrega 1 rompe,** en `test_reports_pdf.py`: `test_pdf_download_and_content`, `test_pdf_with_many_entries_paginates`, `test_pdf_escapes_markup_in_user_text` y `test_pdf_report_number_on_every_page` (con una sola actividad ya cabe en una página). Se reparten entre los dos documentos. Ninguna otra prueba lee el detalle.

**La entrega 2 amplía:** `PROTECTED` y accesos cruzados en `test_security.py`; `USER_TABLES` y `seed` en `test_account.py`. Exportación y administración no recorren tablas: no cambian (S8).

### ADR candidatos
**ADR-018 — Enlace temporal: copia fija y token en el fragmento.** Se guarda una copia con esquema público propio, solo el hash del token, 404 único y borrado automático de los vencidos en el hilo de ADR-017. Consecuencias: no se puede volver a copiar un enlace, y los campos nuevos de la copia llevan valor por defecto.

### Conceptos que se aprenden
- **Fragmento de una URL:** lo que va tras `#` no llega al servidor, así que no queda en sus registros.
- **Guardar el hash:** quien lea la base no puede reconstruir el enlace.
- **Copia fija o referencia:** la copia no cambia cuando cambian los datos.
- **Desfase de despliegue:** web y API se publican por separado; el cliente comprueba qué recibió.
- **404 único:** decir «vencido» confirmaría que el enlace existió.

## 3. Tareas
**Entrega 1**
- [x] T1. [tester] Rojo de AC-PDF-02, 04, 07, 08, 09 y 10, repartiendo las cuatro pruebas afectadas → `backend/tests/integration/test_reports_pdf.py`, `frontend/src/app/features/reports/reportPdf.test.ts`, `frontend/e2e/{reports.spec,a11y.spec,support}.ts`
- [x] T2. [desarrollador] `kind`, `signatures` y nombre de archivo (backend: `router.py`, `schemas.py`, `service.py`) → AC-PDF-07, 08, 09
- [x] T3. [desarrollador] Los dos documentos y las firmas (backend: `pdf.py`) → AC-PDF-02, 04, 08, 09
- [x] T4. [desarrollador] `reportPdf.ts`, `parts.tsx` y `Checkbox` con ayuda (frontend) → AC-PDF-08, 10
- [x] T5. [desarrollador] `ApprovalDialog.tsx`, botón en `ReportsPage.tsx`, casilla y vista previa resumida en `ExportDialog.tsx` → AC-PDF-07, 10
- [x] T6. [desarrollador] `README.md` y dos frases de `index.astro` → R6 (AC-PDF-02)

**Entrega 2**, al terminar la entrega 1
- [x] T7. [tester] Rojo de AC-REP-08 a 13 → `backend/tests/integration/{test_report_shares,test_security,test_account}.py`, `frontend/src/components/report/SharedReportPage.test.tsx`, `frontend/src/app/lib/format.test.ts`, `frontend/e2e/{reports,a11y}.spec.ts`
- [x] T8. [desarrollador] Modelo, registro en `app/models.py` y migración `0007` → AC-REP-09, 11, 12
- [x] T9. [desarrollador] Esquemas, `shares.py`, rutas, `main.py` y límite → AC-REP-08 a 12
- [x] T10. [desarrollador] `ShareLink.tsx`, selector de forma, hooks, tipos y `Segmented` → AC-REP-08, 12, 13
- [x] T11. [desarrollador] `reporte.astro`, `SharedReportPage.tsx`, zona y sitemap → AC-REP-10, 11, 13
- [x] T12. [desarrollador] `privacidad.astro`, con el texto aprobado en el GATE 1 → R15 (AC-REP-11)
- [x] T13. [desarrollador] `--exclude-table-data=report_shares` en `backup.yml` → R15 (AC-REP-10)

## 4. Cierre
**Entrega 1** (2026-12-23; la unidad sigue abierta):
- Hecho: reporte de horas en PDF («Enviar a aprobación»), cuenta de cobro solo con resumen y totales, firmas opcionales en ambos, `README.md` y las dos frases de la landing (T1 a T6). Contrato en `api-contracts.md`.
- Comprobado tras la revisión: 20 pruebas de reportes en pytest, 13 en Vitest, `ruff`, `mypy`, `astro check` y `prettier` limpios; capturas a 360, 390 y 1280 px frente a Figma.
- Verificación independiente: pytest 354, Vitest 160 y E2E con axe 30, sin fallas; 21 de 21 mutaciones detectadas; revisión visual a 375, 768, 1280 y 1920 px. Después solo cambió la ayuda de «Descripción» en `TaskDialog.tsx`, que decía que salía en la cuenta de cobro.
- Riesgo aceptado: mientras Render despliega, el backend anterior puede dar la cuenta de cobro sin las firmas pedidas.

**Entrega 2** (2026-12-23):
- Hecho: enlace temporal de solo lectura desde «Enviar a aprobación», página `/reporte`, migración `0007`, texto de privacidad aprobado y copia de seguridad sin los datos de `report_shares` (T7 a T13).
- Documentado: ADR-018, `reports.spec.md` (AC-REP-08 a 13), `api-contracts.md`, `database-design.md`, `security-architecture.md`, `deployment.md`, hoja de ruta, matriz de criterios y `README.md`.
- Revisión: sin críticos; H1 a H6, H8 y V6 a V8, corregidos.
- Mutación: 32 en el servidor y 6 en la interfaz, todas detectadas; dos pruebas del servidor se reforzaron para lograrlo.
- Verificación independiente: pytest 385, Vitest 171 y E2E con axe 31, sin fallas; ida y vuelta de la migración `0007`; revisión visual a 375, 768, 1280 y 1920 px con el backend real.
- Desvíos aceptados: el nombre completo de cada plazo va como texto oculto y no con `ariaLabel` (WCAG 2.5.3); el aviso «Enlace revocado» se pinta dentro del diálogo, porque detrás no se vería ni se anunciaría.
- H7, decidido por el usuario: 10 enlaces creados por cuenta cada 24 horas. Como ninguno dura más de 24 horas, tampoco puede haber más de 10 vigentes. Medido en PostgreSQL: unos 3 KB por enlace en un mes normal (40 registros) y unos 80 KB en uno muy cargado (150 registros con descripciones largas).
- Borrado automático de los vencidos (usuario, tras el GATE 2): el hilo de los recordatorios despierta al vencer cada enlace y borra su copia; antes se borraban al crear otro. Con el servicio detenido, se borran al arrancar. La frase de privacidad cambió con su aprobación.
- Si se publica después del 28 de diciembre de 2026, la política de privacidad necesita fecha y `TERMS_VERSION` nuevas.

**Pendiente para otra unidad:** nada nuevo; lo excluido está en «Fuera de alcance».
