# F1-10 · Reportar errores y enviar sugerencias desde la app

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-10 — Canal de feedback dentro de la app (sin la página de estado)
- **Issue:** #25
- **Rama:** `feat/user-feedback`
- **Spec viva:** docs/specifications/feedback.spec.md (AC-FEED-01…06; área nueva)

## 1. Spec

### Contexto
Quien usa Horbit y encuentra un error, o tiene una idea, hoy debe buscar el correo de contacto en los
textos legales. Esta unidad agrega al menú de la app un formulario corto que le llega al responsable del
producto. El usuario la quiere terminada antes de publicar, después de F1-22.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| Pedido del usuario (2026-12-28) | Un menú para que los usuarios envíen errores o ideas desde Horbit, antes de publicar |
| roadmap F1-10 | Página de estado y canal de feedback dentro de la app, para aprender de los primeros usuarios |
| ADR-015 · admin.spec.md | El panel de administración muestra solo metadatos, nunca contenido de una cuenta |
| ADR-010, ADR-017 | Correo por SMTP ya configurado; un fallo de envío hoy solo se anota en el registro del servidor |
| security-architecture.md | Límites de intentos en PostgreSQL, longitudes máximas, cuerpos solo JSON, errores sin datos sensibles |
| api-contracts.md · Errores | Formato único; `validation_error`, `not_authenticated`, `rate_limited` |
| privacidad.astro · 2, 3, 4, 9 y 10 | Datos y finalidades enumerados («solo para»), no escribir datos sensibles, supresión al borrar la cuenta, proveedores |
| settings.spec.md (AC-SET-06, 09 y 10) | Borrar la cuenta elimina sus datos; la exportación contiene los datos del usuario |
| deployment.md §0.5 · CLAUDE.md | Despliegues separados, textos legales solo a pedido, repositorio público |
| notifications.spec.md · ux-flows.md | Error general en el panel del formulario y, en móvil, como notificación; error de campo junto al campo |
| PRODUCT.md · Accessibility | WCAG 2.2 AA y uso completo por teclado |

**Precisiones sobre las fuentes:**
- La hoja de ruta une la página de estado y el canal. El usuario pidió solo el canal. Al cerrar, la fila debe reflejar que la página de estado sigue pendiente.
- El mensaje de cuenta suspendida usa `info@horbit.digital` y los textos legales usan `horbit.info@horbit.digital`. El usuario decidió (2026-12-28) que todo apunte a `horbitdigital.info@gmail.com`; las dos direcciones anteriores se reemplazan.

### Alcance
Se crea la spec viva `feedback.spec.md` con AC-FEED-01…06. Está escrita con las opciones recomendadas en
D1 y D2.

Requisitos del cambio:
- R1. Cuando una persona con sesión quiere reportar algo, el sistema debe ofrecerlo en el menú de la app, en cualquier sección y tamaño. (usuario; roadmap F1-10)
- R2. Cuando envía un error o una sugerencia, el sistema debe hacerlo llegar al responsable con lo necesario para entenderlo y responder. (usuario; ADR-010)
- R3. Antes de enviar, el sistema debe decir qué datos agrega solo, y no debe agregar otros. (privacidad.astro · 2 y 4; ADR-015)
- R4. El sistema debe validar el mensaje y limitar los envíos por cuenta. (security-architecture.md)
- R5. Cuando el correo no sale, el sistema debe decirlo y conservar lo escrito. (pedido de la unidad; notifications.spec.md)
- R6. Ningún reporte debe quedar en un lugar público, ni en issues ni en los registros del servidor. (CLAUDE.md; security-architecture.md)
- R8. Toda dirección de contacto de Horbit debe ser `horbitdigital.info@gmail.com`: `terminos.astro`, `privacidad.astro` (tres lugares: secciones 1, 6 y 10) y el mensaje de cuenta suspendida. (usuario)
- R9. La política debe nombrar los reportes: finalidad, datos, Brevo, el buzón de Gmail (Google) y el plazo de conservación, con fecha y `TERMS_VERSION` nuevas. El texto lo aprueba el usuario antes de aplicarlo. (usuario, D3)
- R7. El formulario debe funcionar con teclado, lector de pantalla y a 375 px. (PRODUCT.md)

### Escenarios
| # | Dado | Cuando | Entonces | Referencia |
|---|---|---|---|---|
| E1 | Sesión abierta en Calendario | Envía «Error: el bloque no se mueve» | Confirmación; llega un correo con el mensaje y la sección Calendario; sigue en Calendario | Usuario |
| E2 | Está en Reportes, con el identificador de una empresa en la dirección | Envía una sugerencia | El correo dice la sección Reportes, sin el identificador ni el nombre de la empresa | ADR-015 |
| E3 | Le llegó el correo de E1 | El responsable pulsa «Responder» | La respuesta va al correo de la cuenta | roadmap F1-10 |
| E4 | Mensaje vacío o con solo espacios | Pulsa enviar | 422 `validation_error` en el mensaje; no sale correo | api-contracts.md |
| E5 | Ya hizo 10 envíos en 24 horas | Envía otro | 429 `rate_limited`; conserva lo escrito | security-architecture.md |
| E10 | Entre todas las cuentas ya se hicieron 50 envíos en 24 horas | Envía otro | 429 `rate_limited`, con la dirección de contacto; conserva lo escrito | security-architecture.md |
| E6 | El servidor de correo no responde | Envía un reporte | 503 `feedback_not_sent`; el formulario sigue abierto con lo escrito y puede reintentar | ADR-010 |
| E7 | Sin conexión, a 390 px | Envía un reporte | «No pudimos conectar con el servidor. Revisa tu conexión.» en notificación y panel (sin respuesta HTTP); conserva lo escrito | notifications.spec.md |
| E8 | La sesión venció | Se envía un reporte | 401 `not_authenticated`; no sale correo | api-contracts.md |
| E9 | El frontend nuevo ya se publicó y el backend aún no | Envía un reporte | 404 `not_found`: error visible y texto conservado; el resto de la app funciona | deployment.md §0.5.2 |

`feedback_not_sent` (503) es un código nuevo: `api-contracts.md` no tiene ninguno para un correo que no
sale. Se agrega allí al documentar.

### Privacidad e impacto en producción
Con las opciones recomendadas:
- **ADR-015:** no hay choque. El panel de administración no cambia, y lo que llega es lo que la persona decidió escribirle al responsable.
- **Exportación y borrado de cuenta:** sin cambios, porque la base no guarda reportes. Queda una copia en el buzón del responsable, y también pasa por Brevo y Google (Gmail). **Borrar la cuenta no borra esos correos**: hay que hacerlo a mano (D3).
- **Migración:** ninguna. **Variables nuevas:** ninguna. **Servicios nuevos:** ninguno. **Cuota:** cada reporte gasta un correo del plan gratuito de Brevo, el mismo que usan la recuperación de contraseña y los recordatorios.
- **Despliegue:** la API solo suma un endpoint, compatible con el frontend publicado.
- **Política de privacidad:** su lista de finalidades es cerrada y no menciona los reportes (D3).

### Fuera de alcance
- **Página de estado:** es la otra mitad de la fila F1-10; queda pendiente, sin unidad propia.
- **Responder o seguir el estado del reporte en la app:** se responde por correo. Sin unidad asignada.
- **Issues automáticos en GitHub:** descartado, el repositorio es público.
- **Reportar sin sesión** (portada, acceso, reporte compartido, cuenta suspendida): sigue el correo publicado. Sin unidad asignada.
- **Capturas y otros adjuntos:** descartados por el usuario (D2).
- **Otros cambios en los textos legales:** solo se tocan la dirección de contacto y lo que pide D3.

### Decisiones abiertas
- D1. ¿A dónde llegan los reportes? — opciones:
  - a) **Solo a tu correo** (`horbit.info@horbit.digital`). Respondes desde tu correo. Sin migración ni pantallas de administración. Costo: el historial es tu buzón, y borrar una cuenta no borra sus correos. Si el envío falla, la persona ve el error y conserva el texto.
  - b) **Solo al panel de administración.** Queda todo en Horbit y se borra con la cuenta. Costo: migración aditiva `0009`, pantalla nueva con su diseño, incluir los reportes en «Descargar mis datos» y ampliar ADR-015, porque el panel mostraría por primera vez texto escrito por usuarios. Además, tienes que entrar a mirar.
  - c) **A los dos.** Te avisa por correo y no se pierde nada si el correo falla. Costo: todo lo de b, más el correo; el buzón también guarda copias.
  - **Recomendación:** a. Con los primeros usuarios, leer y responder desde el correo basta, y es lo que menos retrasa la publicación. Si llegan tantos que el buzón no alcanza, se agrega el panel después.
  - **Respuesta:** a, con otra dirección (usuario, 2026-12-28): solo correo, a `horbitdigital.info@gmail.com`.
- D2. ¿Se pueden adjuntar capturas de pantalla? — opciones:
  - a) **No, solo texto.** Si hace falta una captura, la pides al responder el correo.
  - b) **Una imagen opcional.** Ayuda a entender errores visuales. Costo: validar tipo y peso, adjuntarla al correo, y una excepción a la regla de que la API solo recibe JSON, o enviar la imagen codificada dentro del JSON. Además, una captura de Horbit suele mostrar clientes e importes.
  - **Recomendación:** a. Evita recibir datos de clientes sin querer y mantiene la unidad pequeña.
  - **Respuesta:** a (usuario, 2026-12-28): solo texto.
- D3. ¿Actualizamos la política de privacidad para nombrar los reportes? Hoy dice que los datos se usan «solo para» una lista que no los incluye, y que al eliminar la cuenta se suprimen los datos. — opciones:
  - a) **Sí, antes de publicar.** Se agregan la finalidad, los datos que se envían, el paso por Brevo y cuánto tiempo guardas los correos. Costo: fecha nueva en la política, versión nueva de los términos (`TERMS_VERSION`) y, si el cambio es sustancial, avisar antes a los usuarios (sección 11). Debes fijar el plazo; propuesta: borrar cada correo al resolverlo y, como máximo, a los 12 meses.
  - b) **No por ahora.** El aviso queda solo en el formulario. No retrasa la publicación, pero la app haría algo que la política no menciona.
  - c) **Publicar sin F1-10** y sacarla después, junto con la política nueva.
  - **Recomendación:** a. La política ya necesita fecha nueva si se publica después del 28 de diciembre de 2026 (deployment.md §0.5.6): conviene un solo cambio y un solo aviso. No es una opinión legal; la revisión por abogado sigue pendiente en la hoja de ruta.
  - **Respuesta:** a (usuario, 2026-12-28): actualizar la política antes de publicar. Texto aprobado (`.sdd/trabajo/F1-10/textos-legales.md`): 12 meses como máximo; la sección 1 también cambia `diln.lemos@gmail.com` por la dirección única; se mantiene el reenvío de las direcciones anteriores; aviso por correo a los usuarios, que envía el usuario, antes de publicar.
- D4. ¿Dónde quedan escritas estas reglas en las especificaciones? No cambia nada de lo que ves en la app. — opciones:
  - a) **Área nueva** «Reportes de errores y sugerencias»: `feedback.spec.md`, criterios `AC-FEED`.
  - b) **Dentro de Configuración:** `settings.spec.md`, desde AC-SET-15.
  - **Recomendación:** a. Se usa desde toda la app, no solo desde Configuración, y es lo que se hizo en F1-16 y F1-22.
  - **Respuesta:** a (usuario, 2026-12-28).

### Resuelto con la opción más simple
- **Dónde está:** una entrada «Reportar o sugerir» en el menú lateral (escritorio y tableta) y en «Más» (móvil), separada de las secciones. Sin botón flotante, que en móvil competiría con la barra inferior. El lugar exacto, el icono y el nombre se aprueban en Figma.
- **Datos técnicos:** sección y navegador. Sin versión: Horbit no tiene un número de versión visible, y la fecha y hora bastan para saber qué estaba publicado.
- **Tipos:** solo error y sugerencia. Un único campo de texto, sin título ni gravedad.
- **Largo del mensaje:** 2000 caracteres, un límite que la API ya usa para textos.
- **Con una ficha o un diálogo abierto** (por ejemplo, el detalle de una empresa) el menú queda detrás: hay que cerrarlo para reportar.
- **Límite de envíos:** 10 por cuenta cada 24 horas, igual que los enlaces temporales, y 50 entre todas las cuentas (usuario, 2026-12-28, tras la revisión: con cuentas nuevas se podía agotar la cuota de correo de toda la app).
- **Correo sin verificar:** también puede reportar (ADR-016: no bloquea funciones).
- **Dirección de destino:** la ya publicada, sin variable de entorno nueva.
- **Sin copia para quien envía:** ve la confirmación en la app.

### Restricciones técnicas
- Usa el correo ya configurado: sin servicios ni dependencias nuevas (deployment.md; presupuesto 0).
- El resultado del envío debe conocerse antes de responder a la persona. Los demás correos de la app conservan su comportamiento ante fallos (ADR-010, ADR-017).
- El navegador nunca indica el destinatario ni la identidad de quien envía: salen del servidor y de la sesión (security-architecture.md · Autorización).
- El repositorio es público: ningún reporte real en pruebas, documentos ni issues (CLAUDE.md).

### Criterios del cambio (copia textual de la spec viva)
- AC-FEED-01. (E2E) Cuando una persona con sesión abre «Reportar o sugerir» desde el menú, a 375, 768 o 1280 px, elige error o sugerencia, escribe un mensaje y lo envía, entonces ve la confirmación y sigue en la misma pantalla, con los mismos filtros
- AC-FEED-02. Cuando se envía un reporte válido, entonces la API responde 204 y sale un solo correo a `horbitdigital.info@gmail.com`, con respuesta dirigida al correo de la cuenta, que contiene el tipo, el mensaje, el nombre, el correo, la sección, el navegador y la fecha y hora, y ningún otro dato de la cuenta ni de sus registros; el asunto no incluye texto escrito por la persona; y los términos, la política de privacidad y el aviso de cuenta suspendida publican esa misma dirección de contacto
- AC-FEED-03. (E2E) Cuando se abre el formulario, entonces, antes de enviar, enumera los datos que se agregan solos (nombre, correo, sección, navegador, y fecha y hora) y pide no escribir datos de clientes, importes ni contraseñas; la sección enviada no lleva los filtros ni los identificadores de la dirección
- AC-FEED-04. Cuando no hay sesión, entonces 401 `not_authenticated`; cuando el mensaje está vacío, solo tiene espacios o pasa de 2000 caracteres, el tipo no existe o la sección no es de la app, entonces 422 `validation_error` en ese campo; cuando la cuenta ya hizo 10 envíos en 24 horas, o entre todas las cuentas ya se hicieron 50, entonces 429 `rate_limited`; en ningún caso sale un correo, y el límite de una cuenta no afecta a otra
- AC-FEED-05. Cuando el servidor de correo falla o no está configurado en producción, entonces la API responde 503 `feedback_not_sent`, el formulario sigue abierto con el tipo y el mensaje intactos y permite reintentar; lo mismo ocurre sin conexión; el registro del servidor no contiene el mensaje ni el correo de la persona
- AC-FEED-06. (E2E) Cuando se usa solo el teclado, entonces se puede abrir, completar, enviar y cerrar el formulario, y al cerrarlo el foco vuelve a la app; a 375 px no hay desplazamiento horizontal y axe no encuentra fallos WCAG 2.2 AA

## 2. Diseño

### Diseño visual
- **Aprobado:** 2026-12-28
Figma `LgsfKmELcmEVc6WxqhLR9D`, [página 17](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D?node-id=180-2629) (`180:2629`). Tamaños: 1440, 1024 y 375; diálogo a 600 px (`size="sm"`).

| Pantalla | Nodos |
|---|---|
| Entrada en el menú | raíl `180:2808`, raíl compacto `180:2957`, «Más» `182:3121` |
| Diálogo, escritorio | inicial `181:2929`, escrito `181:2973`, vacío al enviar `181:3015`, muy largo `181:3063`, enviando `181:3113`, no se pudo enviar (503) `181:3160`, límite (429) `181:3208` |
| Diálogo, 375 | inicial `182:3308`, sugerencia escrita `182:3494`, sin conexión `182:3680` |
| Confirmación | 1440 `182:4136`, 375 `182:3888` |

**Componentes nuevos:** Entrada `180:2657`, Mensaje con contador `180:2730`, Segmentado · tipo `180:2658`, iconos `message-square-plus` y `circle-check` (Lucide). Aviso `180:2731` dibuja el `Toast` actual con su segunda línea. **Reutilizados:** cabecera y pie de F1-22, Botón, raíles, notificación de F1-16, tokens y estilos. En código bastan `Dialog` (con `fitTitle`), `Segmented`, `Textarea`, `FormError` y `Toast`.

**Fondo:** los degradados, colores y posiciones de `.universe` con intensidad suave, como en la app. No se cambia. Los diálogos de escritorio se dibujan sin el velo para ver los tonos.

**Decisiones**
| Elegido | Descartado y por qué |
|---|---|
| Entrada entre el cronómetro y la cuenta, a 13 px y en gris; nunca queda activa | Junto a las secciones: parece una pantalla más. Botón flotante: tapa contenido |
| En «Más», tras una línea y antes de «Cerrar sesión»; cierra «Más» y abre el diálogo | Diálogo sobre diálogo: dos capas |
| «Un error» ya elegido y foco en el mensaje | Sin elección previa: un paso más para quien trae un problema |
| Segmentado de la casa | Dos tarjetas con icono: ocupan más y dicen lo mismo |
| La etiqueta y el ejemplo cambian con el tipo; el texto escrito no | Etiqueta fija «Mensaje»: no guía |
| Aviso de no escribir datos bajo el campo, siempre visible, también con error | Al final: se lee después de escribir |
| Datos agregados en una frase con sus nombres en negrita | Tabla con valores: más larga que el formulario y obliga a interpretar el navegador |
| Se puede pasar de 2.000 y el error dice por cuánto | Cortar al pegar: se pierde texto sin avisar |
| Confirmación en aviso; la pantalla no cambia | Pantalla de gracias: otro clic |

**Textos**
- Sugerencia: «Cuéntanos tu idea»; ejemplo «Qué mejorarías y para qué te serviría.»; vacío «Escribe tu idea.»; aviso «Sugerencia enviada. Gracias.»
- Error: vacío «Escribe qué pasó.»; aviso «Reporte enviado. Gracias.»
- El límite ofrece `horbitdigital.info@gmail.com`: el texto no se puede enviar ese día.

**Enviando:** controles bloqueados y el mensaje en solo lectura; no se puede cerrar, como en «Enviar a aprobación».

**Movimiento** (los tokens actuales)
- Diálogo: `opacity` y `scale(.96→1)`, 250 ms `--ease-out-expo`; sale en 160. En 375, hoja con `translateY`, 500 ms `--ease-drawer`; sale en 220.
- Error de campo: 160 ms. Spinner tras 400 ms. Aviso: entra en 400 ms.
- Cambiar el tipo solo cambia el color, 150 ms; el contador no se anima.
- Movimiento reducido: solo fundidos y «Enviando…» sin giro.

**Accesibilidad**
- Objetivos de 44 px; campo a 16 px en táctil. Textos ≥ 4,5:1 (mínimo 4,7:1, error sobre su fondo).
- La entrada es un `button`. En el raíl compacto lleva `aria-label` y `title`, como sus vecinos.
- Foco inicial en el mensaje. Tab: Cerrar, tipo, mensaje, Cancelar, Enviar.
- El campo se describe con error, aviso y contador. El contador no se lee en cada tecla: se anuncia al llegar a 1.800 y al pasar de 2.000.
- Con error de campo, el foco vuelve al mensaje; con error general, no se mueve.
- Al cerrar, el foco vuelve a la entrada; en móvil, al botón «Más», porque la entrada ya no existe.
- En móvil el error general sale también como notificación (F1-16).

### Decisiones
| Decisión | Elegida | Descartada | Por qué |
|---|---|---|---|
| Resultado del envío | `send_email` devuelve `True` si el servidor aceptó el mensaje, aunque falle el `QUIT` | Otra función que lance errores | Los demás correos ignoran el retorno: nada cambia |
| Cuándo se envía | Antes de responder, en un endpoint `def`, que FastAPI ejecuta en otro hilo | `BackgroundTasks` | Daría 204 sin saber si salió |
| Espera | Los 10 s actuales por paso de red, sin tope total | Cortar antes | El correo podría salir tras el 503 y repetirse |
| Conexión a la BD | `db.commit()` antes de enviar | Retenerla | Un SMTP lento agotaría el pool |
| Cabeceras | `Reply-To` solo con el correo de la sesión; asunto con tipo y sección | Nombre en `Reply-To` | `EmailMessage` rechaza saltos de línea (comprobado) |
| Cuerpo | Texto plano: datos primero, mensaje al final; nombre y navegador en una línea | HTML | Nada que escapar; nadie finge otro remitente |
| Fecha | Hora de Colombia | Zona de la cuenta | Sería otro dato de la cuenta (AC-FEED-02) |
| Límite | `RateLimiter` nuevo, clave `user:<id>`; el envío fallido gasta cuota, el 422 no | Contar solo los enviados | Contar antes es atómico y frena insistir contra un SMTP caído |
| Sección | El navegador envía el segundo tramo de la ruta; la API valida una lista cerrada | Enviar la URL | Sin filtros ni identificadores |
| Dirección | Constante `CONTACT_EMAIL` en `mailer.py`; en los textos legales, escrita | Variable de entorno | Ya es pública, y cambiarla exige cambiar la política |
| Textos 429 y 503 | Los da la API | En React | Una sola dirección |
| Formulario | React Hook Form + Zod, sin `maxLength`; cuenta `[...texto.trim()]`, como Python | `.length` | Un emoji contaría 2 |
| Foco al cerrar | `returnFocus` en `Dialog`, si quien abrió ya no existe | Esperar a que cierre «Más» | Retrasa la apertura |
| E2E | Backend de Playwright con `SMTP_HOST` vacío | Mailpit | Nunca escribe al buzón real |

### Archivos por área
| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| core | `mailer.py` | `CONTACT_EMAIL`, `reply_to`, retorno | 02, 05 |
| core | `rate_limit.py`, `errors.py` | `feedback_reports` (y en `ALL_LIMITERS`); `ServiceUnavailable` | 04, 05 |
| feedback | `modules/feedback/{__init__,router,schemas,service}.py`; `main.py` | crear; registrar | 02, 04, 05 |
| auth | `service.py`, `legal.py` | `SUSPENDED_MESSAGE`; `TERMS_VERSION` | 02 |
| shell | `FeedbackDialog.tsx`; `AppShell.tsx` | crear; tres entradas | 01, 03, 05, 06 |
| ui, api | `ui/Dialog.tsx`; `api/hooks.ts` | `returnFocus`; `useSendFeedback` | 06; 01 |
| legales | `pages/terminos.astro`, `pages/privacidad.astro` | texto aprobado | 02 |
| pruebas | ver estrategia; `playwright.config.ts` | — | todos |
| docs | `api-contracts.md`, `security-architecture.md`, `system-architecture.md`, `deployment.md` §0.5.6, `roadmap.md` | documentador | — |

Direcciones viejas en `dev`: `auth/service.py:32`, `privacidad.astro:87` y `:132`, `terminos.astro:82`; ninguna prueba. El remitente `noreply@horbit.digital` no cambia.

### Interfaces
```python
def send_email(to, subject, text, *, reply_to: str | None = None) -> bool
# False: SMTP falló o falta en producción. En desarrollo sin SMTP escribe en el log y da True.
class ServiceUnavailable(DomainError)            # 503; se lanza con code="feedback_not_sent"
feedback_reports = RateLimiter("feedback_reports", max_hits=10, window_seconds=24 * 60 * 60)
feedback_total = RateLimiter("feedback_total", max_hits=50, window_seconds=24 * 60 * 60)  # clave única «all»

class FeedbackIn(RequestModel):
    kind: Literal["bug", "suggestion"]
    message: Annotated[str, Field(min_length=1, max_length=2000)]
    section: Literal["dashboard", "activities", "calendar", "companies", "reports", "settings", "admin"]

# POST /api/v1/feedback → 204 · 401 · 422 · 429 · 503
def send(db: Session, user: User, data: FeedbackIn, user_agent: str | None) -> None
```
- `send`: commit, límite, envío. Relanza `RateLimited` con el texto del diseño («espera unos minutos» no vale para 24 horas). `User-Agent` recortado a 255.
- Asunto: «Horbit · Error · Calendario».
- El log solo lleva asunto y tipo de fallo; Sentry ya excluye cuerpos y variables.

```ts
FeedbackDialog({ open, onClose, returnFocus })   // siempre montado, para animar la salida
Dialog: returnFocus?: RefObject<HTMLElement | null>
useSendFeedback(): mutación { kind, message, section } → void
```
- Al abrir, `reset()` con `kind: 'bug'` y la sección de ese momento. Al cambiar el tipo tras un intento, `trigger('message')`.
- Un error de la API en `message` va al campo; los demás, a `FormError`. Sin `applyApiErrors`: ocultaría un 422 en `section`.
- `Field` oculta `hint` con error: aviso y contador van aparte, en `aria-describedby`.
- Región `status` que solo cambia al cruzar 1.800 y 2.000.
- Enviando: `<fieldset disabled>` para el tipo, `readOnly` en el mensaje. Si falla, se devuelve el foco al botón, que lo pierde al deshabilitarse.
- `returnFocus`: si tras intentarlo con quien abrió el foco sigue en `body`, va a «Más» del dock.

**Desplegar por separado:** frontend primero, 404 con el texto conservado; backend primero, nada cambia. La política puede verse minutos antes que su `TERMS_VERSION`.

**`TERMS_VERSION`:** solo se guarda al registrarse. Las cuentas existentes conservan la suya, sin bloqueo ni aviso; avisarles (política, sección 11) lo hace el usuario aparte.

### Migración
No: `rate_limit_hits` sirve para cualquier limitador.

### Dependencias nuevas
Ninguna. Tampoco variables de entorno.

### Estrategia de pruebas
| Criterio | Prueba | Qué afirma | Tipo |
|---|---|---|---|
| 01, 03 | `e2e/feedback.spec.ts` | 375, 768 y 1280: envía, confirma y conserva la URL con filtros; datos enumerados; cuerpo sin `id` | E2E |
| 02 | `tests/integration/test_feedback.py` | 204, un correo, destino, `reply_to`, contenido exacto, asunto sin texto; nombre con salto de línea | integración |
| 02, 05 | `tests/unit/test_mail_config.py` | `Reply-To` real y ausente por defecto; `True`, `False` y `QUIT` fallido | unitaria |
| 02 | `test_admin.py`, `test_auth.py`; `frontend/tests/legal.test.ts` | Dirección nueva en los tres lugares y ninguna vieja; `TERMS_VERSION` igual a la fecha de la política | integración, Vitest |
| 04 | `test_feedback.py`; `test_security.py` (`PROTECTED`) | 401; 422 por campo, 2000 y 2001; el décimo pasa y el 11.º da 429; el 50.º de toda la app pasa y el 51.º da 429; otra cuenta sí puede; sin correo | integración |
| 05 | `test_feedback.py` | SMTP caído y ausente en producción: 503; gasta cuota; log sin mensaje ni correo | integración |
| 05 | `FeedbackDialog.test.tsx`; `feedback.spec.ts` | 503, 429, 404 y 422 en `section` visibles, texto intacto y reintento; sin conexión a 390 px | ambas |
| 06 | `Dialog.test.tsx`; `FeedbackDialog.test.tsx` | `returnFocus`; emojis, pegar 2001, textos por tipo | Vitest |
| 06 | `feedback.spec.ts`, `iphone.spec.ts`, `a11y.spec.ts` | Teclado; foco en la entrada y en «Más»; 375 px; axe inicial y con error | E2E |

`outbox` (`conftest.py`) acepta `reply_to` y devuelve `True`; sin eso, todo envío daría 503.

### ADR candidatos
ADR-021 (aprobado por el usuario, 2026-12-28): los reportes van solo por correo, sin guardarse, y la respuesta espera al SMTP.

### Conceptos que se aprenden
- **Inyección de cabeceras:** un salto de línea podría añadir destinatarios.
- **Síncrono o en segundo plano:** solo se confirma lo que se esperó.

## 3. Tareas
**A · API**
- [x] T1. [tester] Rojo: `test_feedback.py`, `test_mail_config.py`, `PROTECTED` en `test_security.py`, dirección en `test_admin.py`; `outbox` en `conftest.py` → AC-FEED-02, 04, 05
- [x] T2. [desarrollador] `CONTACT_EMAIL`, `reply_to` y retorno en `mailer.py`; `SUSPENDED_MESSAGE` (core, auth) → AC-FEED-02, 05
- [x] T3. [desarrollador] `feedback_reports`, `ServiceUnavailable`, módulo `feedback` y su registro en `main.py` (core, feedback) → AC-FEED-02, 04, 05

**B · Formulario**
- [x] T4. [tester] Rojo: `Dialog.test.tsx`, `FeedbackDialog.test.tsx`, `feedback.spec.ts`, `iphone.spec.ts`, `a11y.spec.ts`; `SMTP_HOST: ''` en `playwright.config.ts` → AC-FEED-01, 03, 05, 06
- [x] T5. [desarrollador] `returnFocus` en `Dialog.tsx` (ui) → AC-FEED-06
- [x] T6. [desarrollador] `useSendFeedback`, `FeedbackDialog.tsx` y las tres entradas de `AppShell.tsx` (api, shell) → AC-FEED-01, 03, 05, 06

**C · Textos legales** (no empieza sin el texto y la fecha aprobados por el usuario)
- [x] T7. [tester] Rojo: `frontend/tests/legal.test.ts` y la fecha en `test_auth.py` → AC-FEED-02
- [x] T8. [desarrollador] Aplicar el texto aprobado en `privacidad.astro` y `terminos.astro`, sus fechas y `TERMS_VERSION` (legales, auth) → AC-FEED-02

## 4. Cierre

**ADR:** ADR-021 (reportes solo por correo, sin guardarse; la respuesta espera al SMTP).

**Desvíos del diseño**
- `Dialog` gana además `closeDisabled` («Cerrar» apagada mientras envía).
- `formatCount` queda en `lib/format.ts` y `admin/rules.ts` usa ese.
- Si el correo de la cuenta no es ASCII no se pone `Reply-To`; la dirección va en el cuerpo.
- El mensaje del tope de 50 no está en Figma.

**Riesgos**
- Sin probar en un iPhone ni con un lector de pantalla reales.
- El envío real solo se prueba tras publicar (deployment.md §0.5).
- Con una ficha o un diálogo abierto hay que cerrarlo para reportar.
- Quien no verificó su correo puede haber puesto uno ajeno: conviene no citar datos sensibles al responder.

**Pendiente**
- **Publicar (PR de `dev` a `main`) el 31 de diciembre de 2026** (usuario, 2026-12-30): es la fecha de la política, los términos y `TERMS_VERSION`. Si se mueve, cambian los tres. El aviso por correo a los usuarios lo envía el usuario antes de publicar.
- La página de estado (la otra mitad de la fila F1-10).

**Verificación:** 2026-12-30, PASS. Criterios cumplidos: AC-FEED-01 a 06 (6 de 6). Pasan 464 pruebas de backend, 317 de Vitest y 156 E2E; `ruff`, `mypy`, `astro check`, `prettier` y la compilación, sin errores. Sin migración ni variables nuevas. La skill `review-animations` no se pudo invocar desde el verificador. Las dos advertencias de documentación (`api-contracts.md` y ADR-021) quedaron corregidas.
