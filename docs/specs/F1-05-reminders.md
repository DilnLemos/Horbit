# F1-05 · Aviso de cronómetro encendido y correo diario de bloques sin registrar

- **Estado:** verificada
- **Unidad:** Fase 1 · F1-05 — Recordatorios por correo de bloques planificados y aviso de cronómetro encendido
- **Issue:** #9
- **Rama:** feat/reminders
- **Spec viva:** docs/specifications/time-tracking.spec.md (AC-TIME-13…15), docs/specifications/calendar.spec.md (AC-CAL-09), docs/specifications/settings.spec.md (AC-SET-13 y 14)

## 1. Spec

### Contexto
Un cronómetro olvidado o un bloque planificado que nunca se registró dejan mal las horas, «el error
más caro» según la hoja de ruta. Esta unidad avisa en los dos casos: con un aviso en pantalla y una
campana suave si la web está abierta, y por correo si no lo está o nadie responde. La persona decide
en Configuración cuándo y cómo se le avisa. Se apoya en el correo verificado de F1-04.

### Referencias
| Id | Qué dice (resumen de una línea) |
|---|---|
| roadmap F1-05 | Recordatorios por correo de bloques planificados y aviso de cronómetro encendido más de X horas. Evita registros olvidados |
| Usuario (chat) | Decisiones listadas en «Decidido por el usuario» |
| time-tracking.spec.md · Cronómetro | El cronómetro vive en el servidor; al superar 24 h, detener exige corregir el fin |
| calendar.spec.md · Comportamiento, AC-CAL-04 | Un bloque terminado se convierte con «Registrar como trabajado»; el convertido enlaza `converted_entry_id` |
| time-tracking.spec.md · Validaciones | Solape → 409 `time_overlap`; actividad cancelada → 422 `task_cancelled`; empresa archivada → 422 `company_archived` |
| ADR-007 | Los días y horas del usuario se calculan en su zona horaria |
| ADR-010, ADR-016 | Correo por SMTP configurable; `email_verified_at` indica si el correo está verificado |
| ADR-004, ADR-015 | Sesión por cookie; el panel de administración nunca muestra preferencias |
| admin.spec.md · suspensión | Una cuenta suspendida no puede usar la app |
| deployment.md §0.2 | Neon gratis: 100 CU-h al mes; un sondeo frecuente la mantiene despierta y las gasta |
| deployment.md §0.5; perfil · Producción | Migración aditiva, API compatible, reinicio en cada despliegue, textos legales, presupuesto 0 |
| api-contracts.md · Errores | 401 `not_authenticated`, 422 `validation_error`; `no_running_timer` (404) ya existe en el código, sin listar en el contrato |
| PRODUCT.md · Principios 1, 2 y 4; Accessibility | Precisión; lo planificado nunca se cobra; acciones a un clic; WCAG 2.2 AA |

### Alcance
Cambios en las specs vivas:
- `time-tracking.spec.md`: **agregados** «Aviso de cronómetro encendido» y AC-TIME-13, 14 y 15.
- `calendar.spec.md`: **agregados** «Correo diario de bloques sin registrar» y AC-CAL-09.
- `settings.spec.md`: **agregados** «Recordatorios» y AC-SET-13 y 14.

Requisitos del cambio:
- R1. Cuando el cronómetro lleva el umbral completo en marcha con la web abierta, el sistema debe mostrar un aviso con «Detener» y «Sigo trabajando» y hacer sonar una campana suave, una sola vez y en una sola pestaña. (roadmap F1-05; usuario)
- R2. Cuando se pulsa «Detener», el cronómetro se detiene igual que desde el widget; si supera 24 h, se pide la hora real de fin. (time-tracking.spec.md · Cronómetro)
- R3. Cuando se pulsa «Sigo trabajando», la cuenta se reinicia y vuelve a avisar tras otro umbral completo, sin cambiar el registro. (usuario; PRODUCT.md, principio 1)
- R4. Cuando pasan 10 minutos desde el umbral y nadie respondió, el sistema debe enviar un único correo por cuenta atrás, esté la web abierta o no. (usuario)
- R5. Cuando llega la hora diaria elegida, en la zona del usuario, el sistema debe enviar un único correo con los bloques terminados sin registrar, si los hay. (roadmap F1-05; usuario; ADR-007)
- R6. Los correos deben ir solo a cuentas verificadas y no suspendidas, llevar a la app, y decir dónde se desactivan. Nunca registran horas ni detienen el cronómetro por sí solos. (ADR-016; admin.spec.md; ADR-004; usuario)
- R7. Cada recordatorio debe configurarse en Configuración → Recordatorios, con los valores por defecto de AC-SET-13. (usuario)
- R8. Ningún correo debe duplicarse por un reinicio ni por dos instancias activas durante un despliegue; lo que venció con el servicio caído se envía al arrancar. (deployment.md §0.5.3)
- R9. Sin ningún aviso por vencer, los recordatorios no deben consultar la base de datos de forma periódica. (deployment.md §0.2; perfil · Producción 8)
- R10. El aviso debe cumplir WCAG 2.2 AA: se anuncia a lectores de pantalla, no roba el foco, se usa con el teclado y respeta `prefers-reduced-motion`. El sonido nunca es la única señal. (PRODUCT.md · Accessibility)
- R11. La política de privacidad debe mencionar los correos de recordatorio y los datos que llevan, con el texto que apruebe el usuario. (usuario, D1)

### Escenarios
| # | Dado | Cuando | Entonces |
|---|---|---|---|
| E1 | Umbral de 2 h, cronómetro iniciado a las 08:00, web abierta | Son las 10:00 | Aviso en pantalla y una campana |
| E2 | E1 sin respuesta | Son las 10:10 | Un correo; ninguno más aunque siga encendido hasta la noche |
| E3 | E1 | «Sigo trabajando» a las 10:05 | No hay correo a las 10:10; nuevo aviso a las 12:05 y, sin respuesta, correo a las 12:15 |
| E4 | E2, con el correo ya enviado | «Sigo trabajando» a las 11:00 | Nuevo aviso a las 13:00: empieza otra cuenta |
| E5 | Web cerrada y cronómetro iniciado a las 08:00 | Son las 10:10 | Correo. Al abrir la web a las 10:30, el aviso está visible |
| E6 | Dos pestañas abiertas | Se cumple el umbral | Aviso en ambas, campana en una; al responder en una, desaparece en la otra |
| E7 | Campana silenciada, o sonido bloqueado por el navegador | Se cumple el umbral | Aviso en pantalla, sin sonido ni error visible |
| E8 | Cronómetro detenido en otro dispositivo | «Sigo trabajando» en una pestaña vieja | 404 `no_running_timer`; el aviso se quita |
| E9 | Sin sesión | Se pide «Sigo trabajando» | 401 `not_authenticated` |
| E10 | Servicio caído de 10:05 a 10:20 | Arranca con el cronómetro aún encendido y sin respuesta | Un correo al arrancar |
| E11 | Correo sin verificar | Se cumple el umbral con la web abierta | Aviso y campana; ningún correo |
| E12 | Correo diario a las 18:00; bloque de 09:00 a 10:00 sin registro | Son las 18:00 en la zona del usuario | Un correo con ese bloque |
| E13 | Bloque de 09:00 a 10:00 y registro manual de 09:30 a 11:00 | Son las 18:00 | El bloque no aparece; si era el único, no hay correo |
| E14 | Bloque de 17:30 a 18:30 | Son las 18:00 | No aparece hoy; aparece mañana si sigue sin registrar |
| E15 | Correo de hoy ya enviado a las 18:00 | A las 19:00 se cambia la hora a las 20:00 | Hoy no hay otro; el siguiente, mañana a las 20:00 |
| E16 | Umbral de 29 o de 1381 minutos, u hora «25:00» | `PATCH /me` | 422 `validation_error`; no se guarda nada |

### Fuera de alcance
- **Avisos con la web cerrada distintos del correo** (notificaciones push): F1-07 (PWA).
- **Aviso antes de que empiece un bloque:** el usuario eligió avisar solo después.
- **Confirmar horas o detener el cronómetro desde el correo:** exige sesión; el enlace lleva a la app.
- **Encender o apagar por separado el correo y el aviso en pantalla del cronómetro:** hay un solo interruptor, más el silencio de la campana. Nadie lo pidió.
- **Darse de baja con un clic sin sesión:** se desactiva en Configuración, y el correo lo dice.
- **Diferencias entre planes** (roadmap: «Básicos» y «Personalizables»): Fase 2, pendiente de P-01.
- **Preferencias de recordatorios en el panel de administración:** ADR-015 lo prohíbe.
- **Cambios en `terminos.astro`:** no se tocan. En `privacidad.astro` solo entra la mención de D1.

### Decidido por el usuario
- Cronómetro: activado por defecto a las 2 h; umbral manual o desactivado, en Configuración.
- Web abierta: campana suave y aviso con «Detener» y «Sigo trabajando».
- Correo unos 10 minutos después del umbral si nadie respondió. «Sigo trabajando» reinicia la cuenta. Sin respuesta, un solo correo.
- Bloques: aviso solo después, en un correo diario a una hora configurable. Desactivado por defecto.

### Supuestos
Propuestos al usuario en el chat y no objetados:
- S1. Umbral entre 30 min y 23 h (1380 min).
- S2. La campana se silencia aparte.
- S3. No se avisa de un bloque convertido o solapado con un registro real. Sin bloques, no hay correo.
- S4. 18:00 como hora inicial del correo diario.
- S5. Correos solo a cuentas verificadas y no suspendidas; la campana, para todas.
- S6. El enlace del correo lleva a la app y no registra horas.
- S7. Con varias pestañas suena una. Si el navegador bloquea el sonido, queda el aviso visual.
- S8. El disparador vive en el backend y no sondea la base de datos.

Agregados al escribir la spec, **aún no vistos por el usuario**:
- S9. (**Confirmado por el usuario**) El aviso del cronómetro queda activado también en las cuentas que ya existen. Al publicar, quien tenga un cronómetro encendido más de 2 h 10 min y el correo verificado recibe un correo.
- S10. Tampoco se avisa de bloques con actividad cancelada o empresa archivada: «Registrar como trabajado» los rechazaría.
- S11. Si el proveedor rechaza un correo, queda en el log y no se reintenta: se prefiere perder un aviso a duplicarlo.
- S12. Cambiar el umbral se aplica al cronómetro en marcha. Activar el correo diario pasada la hora de hoy empieza mañana. (**Decidido por el usuario**, 2026-12-23) Cambiar la hora, con el correo ya activado, a una que hoy ya pasó también empieza mañana.
- S13. «Una sola pestaña» vale por navegador: en dos dispositivos con la web abierta suena en ambos.
- S14. Las preferencias nuevas se incluyen en `perfil.csv` al descargar los datos, como las que ya existen.

### Decisiones abiertas
- D1. **¿Hay que tocar la política de privacidad?** Hoy dice «correos transaccionales, como la recuperación de contraseña», y que Brevo recibe «tu correo electrónico y el contenido del mensaje». Lo nuevo es que ese contenido incluiría nombres de actividades, bloques y empresas, que pueden ser clientes de la persona.
  - a) **No se toca**, y los correos llevan esos nombres.
  - b) **No se toca**, y los correos van sin nombres: solo cuántos bloques hay, sus horas y el enlace.
  - c) **Se agrega una mención** a los recordatorios en las finalidades y en el párrafo de Brevo. Implica decidir si es un cambio sustancial, que exige avisar antes a los usuarios (sección 11 de la política).
  - **Recomendación: c).** El texto actual cubre el envío en términos generales, pero estos correos salen sin que la persona los pida en ese momento y llevan datos de su trabajo. Una frase lo deja claro. No es una opinión legal. Si prefieres no tocar el texto, b) es la opción más prudente.
  — **Respuesta:** c). Los correos llevan los nombres y se agrega la mención en `privacidad.astro`. El usuario aprueba el texto exacto en el GATE 1 y decide ahí si el cambio es sustancial (aviso previo, sección 11).
- D2. **¿Un bloque sin registrar se avisa una vez o cada día hasta resolverlo?**
  - a) **Una sola vez**, en el primer correo diario después de terminar.
  - b) **Cada día**, durante un máximo de 7 días, hasta registrarlo o eliminarlo.
  - **Recomendación: a).** Coincide con «un solo correo y no insiste» del cronómetro, y un bloque que no se trabajó no obliga a borrarlo para dejar de recibir correos. AC-CAL-09 está escrito con a): con b) cambia «ni los ya avisados».
  — **Respuesta:** a). Una sola vez.

### Restricciones técnicas
- Los recordatorios no consultan la base de datos de forma periódica cuando no hay nada por vencer (R9). Se comprueba con una prueba que avance el reloj sin avisos pendientes y cuente cero consultas. (deployment.md §0.2)
- Antes de enviar se comprueba el estado vigente: cronómetro, respuesta, preferencia, verificación y suspensión. (AC-TIME-14, AC-CAL-09)
- Correcto con dos instancias a la vez durante un despliegue y tras un reinicio. (deployment.md §0.5.3)
- Migración, si hace falta, solo aditiva y en un paso. (CLAUDE.md · Producción)
- API compatible hacia atrás: solo se agregan campos y endpoints, y el frontend tolera que falten mientras Render despliega. (deployment.md §0.5.2)
- Hora actual con `clock.now()`, zona del usuario para la hora diaria. (ADR-007)
- Envío por el SMTP ya configurado; en local, Mailpit. (ADR-010)
- Una petición que modifica verifica `Origin`; todo se filtra por la cuenta de la sesión. (ADR-004; security-architecture.md)
- Sin servicios de pago nuevos. (perfil · Producción 8)

### Criterios del cambio (copia textual de las specs vivas)
- AC-TIME-13. Cuando el cronómetro sigue en marcha y nadie responde, entonces sale un solo correo al cumplirse el umbral más 10 minutos (con 2 h: a las 2 h 9 min no hay correo y a las 2 h 10 min sí); no sale un segundo aunque el servicio se reinicie o dos instancias procesen el mismo aviso a la vez, y si el servicio estaba caído a esa hora el correo sale al arrancar. Una cuenta sin verificar o suspendida no lo recibe
- AC-TIME-14. Cuando se responde «Sigo trabajando», entonces el siguiente aviso y su correo se cuentan desde esa respuesta y `started_at` no cambia; si el cronómetro se detiene o se descarta, o el aviso se desactiva, antes del envío, no sale correo; sin cronómetro en marcha → 404 `no_running_timer`; sin sesión → 401 `not_authenticated`
- AC-TIME-15. (E2E) Cuando el cronómetro llega al umbral con la web abierta, entonces aparece el aviso con «Detener» y «Sigo trabajando», utilizables con el teclado, y la campana suena una vez y en una sola de las pestañas abiertas; con la campana silenciada o el sonido bloqueado por el navegador el aviso aparece igual; responder en una pestaña lo quita de las demás
- AC-CAL-09. Cuando llega la hora elegida en la zona del usuario y el correo diario está activado, entonces sale un solo correo ese día con los bloques terminados desde el corte anterior y sin registrar; no incluye los convertidos, los que se solapan con un registro real, los de actividades canceladas o empresas archivadas, los que aún no terminan ni los ya avisados; sin bloques que incluir no sale correo; no se duplica tras un reinicio, con dos instancias a la vez ni al cambiar la hora el mismo día. Una cuenta sin verificar o suspendida no lo recibe
- AC-SET-13. Cuando una cuenta, nueva o anterior a F1-05, no ha tocado sus recordatorios, entonces `GET /auth/me` los devuelve con el aviso de cronómetro activado a 120 minutos, la campana activada, el correo diario desactivado y las 18:00 como hora; `PATCH /me` guarda cada uno sin alterar las demás preferencias; un umbral menor de 30 o mayor de 1380 minutos, o una hora no válida → 422 `validation_error`
- AC-SET-14. (E2E) Cuando en Configuración → Recordatorios se cambia el umbral, se silencia la campana o se activa el correo diario con otra hora, entonces los valores siguen ahí tras recargar; con el correo sin verificar, la sección advierte que los correos no llegarán hasta confirmarlo

## 2. Diseño

### Diseño visual
- **Figma:** [12 · Recordatorios](https://www.figma.com/design/LgsfKmELcmEVc6WxqhLR9D/?node-id=107-2629), `fileKey` `LgsfKmELcmEVc6WxqhLR9D`, página `107:2629`.
- **Aprobado:** 2026-12-23
- **Tamaños:** 1440 y 390. De 768 a 1279 vale el patrón de cada pieza.

| Pantalla (criterio) | Estado | Escritorio | Móvil |
|---|---|---|---|
| Configuración → Recordatorios (AC-SET-13, 14) | por defecto | `108:2673` | `108:3727` |
| | desactivado | `108:3498` | `108:3901` |
| | error de validación | `108:3548` | `108:4051` |
| | guardando | `108:3645` | `108:4248` |
| | correo sin verificar | `108:3068` | `108:4430` |
| Aviso de cronómetro (AC-TIME-15) | en reposo | `108:4790` | `108:5204` |
| | deteniendo | `108:5385` | `108:5800` |
| | error | `108:5982` | `108:6402` |

- **Reutilizado:** `Section`, `Choice`, `Field`, `Input`, `FormError`, `Button`, `ResendVerificationButton`, `LiveDot`, `CompanyDot`, toasts y todos los tokens.
- **Nuevo:** «Aviso de cronómetro» (`107:2754`; incluye «Continuando», `107:2692`) e icono Lucide `Bell` (`107:2634`) para el índice.

**Decisiones visuales**

| Decisión | Descartado | Por qué |
|---|---|---|
| Umbral en dos campos numéricos, «Horas en marcha» y «Minutos», con ayuda y error comunes; vale el total (0 h 90 min = 1 h 30 min) | Lista de opciones; campo de hora | La lista no es manual; «2:00» se lee como hora del día |
| Activar y silenciar con `Choice` | Interruptor nuevo | Ya es el control de esta página |
| Al desactivar, se ocultan los detalles y conservan su valor. Lo oculto no se valida ni bloquea el guardado | Campos deshabilitados | Solo se ve lo que tiene efecto |
| Sección tras «Tiempo y calendario», con formulario y «Guardar cambios» propios | Sumarla al formulario del perfil | Un error aquí no bloquea el perfil, y se oculta entera si el backend aún no envía los campos |
| Aviso en la columna de los toasts, debajo de ellos: abajo a la derecha; en móvil, sobre el dock | Franja superior; diálogo | No tapa navegación ni cronómetro, no empuja el contenido ni choca con los toasts |
| «Sigo trabajando» es la acción principal; no hay «Cerrar» | «Detener» principal | Pulsarla por error solo vuelve a preguntar; cerrar sin responder sería ambiguo |

**Comportamiento**
- «Lleva 2 h en marcha» cuenta desde `started_at` y cambia por minuto, sin anunciarse.
- Una petición en curso bloquea ambos botones. El error sale dentro del aviso, no como toast, y se reintenta con el mismo botón: «No pudimos detener el cronómetro…» o «No pudimos guardar tu respuesta. Revisa tu conexión e inténtalo de nuevo.»
- Más de 24 h: «Detener» abre «¿A qué hora terminaste?» y el aviso sigue hasta guardar.
- Toasts: «Recordatorios guardados.», «Registro guardado.» y «Te avisaremos de nuevo en 2 h.» (según el umbral).
- Con un diálogo abierto, el aviso queda detrás y se ve al cerrarlo.

**Movimiento**
- Entrada: la de los toasts (`translateY(100%)` y opacidad, 400 ms `ease`). Salida por abajo, 200 ms. Solo `transform` y `opacity`.
- Ya vencido al cargar la página: aparece sin animación.
- `prefers-reduced-motion`: solo opacidad (200 ms y 150 ms); punto Solar fijo.
- Mostrar u ocultar detalles en Configuración: sin animación.

**Campana:** un solo toque de cuenco pequeño con mazo de fieltro. Tono medio (unos 660 Hz) con un armónico tenue, ataque suave (10-20 ms), caída natural de 1,5 s y volumen bajo (pico cercano a −18 dBFS). Sin repetición, melodía ni golpe metálico.

**Accesibilidad**
- Contraste sobre el aviso: texto 16,7:1, secundario 8,9:1, error `#FF6B74` 6,6:1, borde 4,7:1, foco Solar 5,8:1. Sobre papel: ayuda 5,8:1, error 5,7:1, foco 3,1:1.
- El aviso es una región «Aviso del cronómetro». Una región viva `status` ya montada anuncia título y tiempo una vez; el error usa `alert`.
- No mueve el foco. Tabulación: tras el contenido, «Detener» y «Sigo trabajando». Si el foco estaba dentro al desaparecer, pasa a `#main`.
- Botones de 44 px, con `aria-disabled` durante la petición para no perder el foco. Mientras el aviso está visible, la hoja reserva su alto abajo para no tapar el foco.
- Umbral: `fieldset` con leyenda oculta «Avisarme cuando el cronómetro lleve»; el error se enlaza a ambos campos.

**Correos (texto plano).** El asunto nunca lleva nombres: se lee en la pantalla bloqueada. Horas según el formato de la persona.

Cronómetro. Asunto: `Tu cronómetro de Horbit sigue encendido`

```text
Hola,

Tu cronómetro lleva 2 h 10 min en marcha:

Sesión de fotos de catálogo · Pétalo Studio
Empezó el miércoles 2 de diciembre a las 08:00.

Si ya terminaste, abre Horbit para detenerlo. Si sigues trabajando, responde «Sigo trabajando» en el aviso:

{sitio}/app/dashboard

Mientras no respondas, no te enviaremos otro correo por este cronómetro.

Puedes cambiar o desactivar este aviso en Configuración → Recordatorios:
{sitio}/app/settings#recordatorios

— Horbit · Every hour has value.
```

Bloques. Asunto: `Tienes 2 bloques planificados sin registrar` (singular: `Tienes 1 bloque planificado sin registrar`)

```text
Hola,

Estos bloques ya terminaron y no tienen horas registradas:

- Miércoles 2 de diciembre, 09:00 a 10:00 · Revisión de contratos · Andes Legal
- Miércoles 2 de diciembre, 14:00 a 16:00 · Maquetar el formulario de pago · Estudio Norte

Si los trabajaste, ábrelos en el calendario y elige «Registrar como trabajado»:

{sitio}/app/calendar

Si no los trabajaste, no tienes que hacer nada: lo planificado nunca se cobra y no volveremos a avisarte de estos bloques.

Puedes cambiar la hora o desactivar este correo en Configuración → Recordatorios:
{sitio}/app/settings#recordatorios

— Horbit · Every hour has value.
```

Un bloque sin empresa omite el último « · ».

### Decisiones
| Decisión | Elegida | Alternativa descartada | Por qué |
|---|---|---|---|
| Disparador | Un hilo del backend (arranca y para con `lifespan`) que duerme hasta el próximo vencimiento | Tarea asyncio; cron externo; sondeo | BD y SMTP son síncronos: un hilo no bloquea el event loop. Sin servicios ni sondeo (R9) |
| Enterarse de los cambios | Eventos `after_flush` y `after_commit` de `SessionLocal`: si cambió un `TimeEntry` o un `User`, despiertan el hilo | Llamar al hilo desde cada servicio | Cubre todas las vías. Detener, descartar o borrar no necesitan aviso: despertar de más cuesta una consulta y no envía nada |
| No duplicar | Bloquear la fila (`FOR UPDATE`), releer el estado, marcar, `commit` y después enviar | Enviar y luego marcar | Dos instancias se serializan: la segunda ve la marca. Un fallo tras el `commit` pierde el correo, no lo duplica (S11) |
| Solape de instancias | Cada arranque vuelve a consultar **una vez** a los 10 min | `LISTEN/NOTIFY` | Recoge lo que atendió la instancia vieja. Una conexión de escucha mantendría Neon despierta |
| Preferencias | Claves nuevas en el JSONB `users.preferences` | Cinco columnas | Las cuentas anteriores reciben los valores por defecto sin `UPDATE`; el código viejo conserva las claves que no conoce |
| Corte diario | `users.blocks_reminder_cut_at`: último corte cubierto. El siguiente cae en un **día local posterior** | Fecha del último envío | Un solo dato resuelve E15, S12, «desde el corte anterior» y el cambio de zona |
| Bloques | Cada corte se procesa haya o no bloques | Programar según los bloques | Crear o editar bloques no exige avisos. Cuesta un despertar diario por hora distinta activada |
| Vencimiento en la web | La API da `reminder_at` | Calcularlo en el frontend | La regla vive en un solo sitio |
| Una campana | Web Locks: suena la pestaña que toma el candado, y lo retiene mientras el aviso siga visible | Marca en `localStorage` | Una pestaña frenada en segundo plano llega tarde y lo encuentra ocupado. No guarda nada (política, sección 7) |
| Entre pestañas | `BroadcastChannel` que invalida `me` y `timer` | Esperar al refresco de 60 s | Ese refresco se detiene en pestañas ocultas |

**Por qué el solape es correcto.** La memoria solo decide *cuándo mirar*; la BD decide *si se envía*. Si una instancia despierta por algo ya respondido, relee y no envía. Si la vieja atendió un cambio y se apagó, la nueva lo ve en la consulta de los 10 min: como mucho, un correo sale con ese retraso.

### Archivos por área
| Área | Archivo | Acción | Criterio |
|---|---|---|---|
| domain | `backend/app/domain/timecalc.py`, `periods.py` | modificar | TIME-13, 14; CAL-09 |
| users | `models.py`, `schemas.py`, `service.py`, `export.py` | modificar | SET-13; S14 |
| time_entries | `models.py`, `schemas.py`, `service.py`, `router.py` | modificar | TIME-13…15 |
| planning | `models.py` | modificar | CAL-09 |
| reminders (nuevo, sin router) | `backend/app/modules/reminders/{__init__,service,emails,scheduler}.py` | crear | TIME-13, 14; CAL-09 |
| arranque | `backend/app/main.py` | modificar | TIME-13 |
| migración | `backend/alembic/versions/0006_reminders.py` | crear | TIME-13, 14; CAL-09 |
| dashboard | `service.py`: quitar el `type: ignore` que sobra | modificar | SET-13 |
| api | `frontend/src/app/api/{types,hooks}.ts`, `lib/tabs.ts` (crear) | modificar | TIME-15; SET-14 |
| timer | `features/timer/{reminder.ts,chime.ts,TimerReminder.tsx}` | crear | TIME-15 |
| timer, ui, shell | `TimerProvider.tsx`, `TimerViews.tsx` (exportar `LiveDot`), `ui/Toast.tsx`, `App.tsx`, `AppShell.tsx`, `styles/global.css` | modificar | TIME-15 |
| settings | `features/settings/reminders.ts` (crear), `SettingsPage.tsx` | modificar | SET-14 |
| sesión | `session.tsx`: `next` conserva el `#` | modificar | SET-14 |
| legal | `frontend/src/pages/privacidad.astro`, solo con el texto aprobado | modificar | R11 |

### Interfaces
**Preferencias** (`Preferences`; opcionales en `PreferencesUpdate`): `timer_reminder_enabled: bool = True`, `timer_reminder_minutes: int = 120` (30–1380), `timer_chime_enabled: bool = True`, `blocks_reminder_enabled: bool = False`, `blocks_reminder_time: str = "18:00"` (patrón `^([01][0-9]|2[0-3]):[0-5][0-9]$`). `DEFAULT_PREFERENCES` y `effective_preferences` pasan a `dict[str, Any]`. `perfil.csv` agrega cinco columnas al final.

**Dominio:**
- `timecalc.timer_reminder_at(started_at, confirmed_at: datetime | None, minutes) -> datetime`: el mayor de los dos instantes más el umbral.
- `periods.last_cut(now, at: time, zone) -> datetime`: último corte ≤ `now`.
- `periods.next_cut(after, at: time, zone) -> datetime`: el del día local siguiente al de `after`.

**`users.update_profile`:** al pasar el correo diario de desactivado a activado, `blocks_reminder_cut_at = max(valor previo, last_cut(now, …))`. Así el primer correo cubre las 24 h previas y, si la hora de hoy ya pasó, empieza mañana. Al cambiar la hora con el correo ya activado, el corte avanza de la misma forma solo si `next_cut(corte, nueva hora, zona) ≤ now`: la hora nueva empieza mañana y lo terminado antes de ese corte no se avisa; en otro caso no se mueve y lo pendiente sale hoy a la hora nueva.

**HTTP:**
- `TimerState` agrega `reminder_at: datetime | None` (`null` sin cronómetro o con el aviso desactivado).
- `POST /api/v1/timer/continue`, sin cuerpo → `200 TimerState`. Fija `timer_confirmed_at = now` y `timer_reminded_at = NULL`. `401 not_authenticated`, `404 no_running_timer`.

**`reminders/service.py`:** `run_due() -> datetime | None` procesa lo vencido y devuelve el próximo vencimiento.
- Cronómetro: vence en `reminder_at` + 10 min; solo cuentas verificadas y no suspendidas.
- Bloques: corte `C = last_cut(now)`; bloques con `ends_at` en `(corte anterior, C]`, sin `converted_entry_id`, `reminded_at` ni solape con registros (incluido el cronómetro en marcha), y sin actividad cancelada ni empresa archivada (la del bloque o la de su actividad). En la misma transacción avanza el corte y marca los bloques. Una cuenta sin verificar o suspendida avanza el corte sin correo ni marcas: al verificarse no recibe lo atrasado.
- Repite la consulta hasta que no quede nada vencido. Un error de BD sube al hilo; uno al redactar o enviar se registra y sigue con el siguiente.

**`reminders/scheduler.py`:** `ReminderScheduler.start()`, `stop()` (`join` de 12 s), `wake()`; espera con `self._wake: threading.Event`. Cada vuelta: limpia el evento, comprueba la parada, llama a `run_due()` y espera (mínimo 1 s; sin límite si no hay nada). Ante un error reintenta a 1 min y duplica hasta 1 h. Los eventos de SQLAlchemy se registran en `start()` y se quitan en `stop()`: importar la app no activa nada.

**Frontend:**
- `useContinueTimer()`. `useStartTimer`, `useStopTimer`, `useDiscardTimer`, `useContinueTimer` y `useUpdateProfile` llaman a `notifyTabs()`.
- `TimerApi.stopWith(onError)`: el aviso recibe el error y no sale toast; `stop` no cambia.
- `useToastDock()`: nodo bajo los toasts donde `TimerReminder` se monta con un portal. Se renderiza en `App.tsx`, dentro de `TimerProvider`.
- Al llegar `reminder_at` (corregido con `skew_ms`) se vuelve a pedir `/timer`; el aviso aparece si sigue vencido, o si la petición falla. Ya vencido al cargar: sin animación ni campana.
- `ringOnce(key): () => void` devuelve la función que libera el candado. Exige `navigator.userActivation.hasBeenActive`, crea **un** `AudioContext` por toque y nunca lanza. Sin Web Locks, suena.
- Con un `<dialog>` modal abierto el resto es inerte: el anuncio a lectores espera a su evento `close`.
- El alto del aviso va en `--timer-reminder-h`, para el relleno de `#main` y `scroll-padding-bottom`.
- `reminders.ts`: horas y minutos ↔ total, y validación. Sin `timer_reminder_minutes` en la respuesta, no hay sección ni entrada de índice. `SettingsPage` se desplaza al `#` al montarse.

**Movimiento** (aviso ocasional; indica estado): transiciones CSS. Entrada `.toast-in`; salida `.toast-out`, `transform` y `opacity` 200 ms `ease`. Se desmonta con `transitionend` o a los 320 ms. Movimiento reducido: solo opacidad, 200 y 150 ms.

### Texto para `privacidad.astro` (aprobado el 2026-12-23)

**Decisión del usuario:** el cambio es **sustancial**. En esta unidad entra solo el texto; «Vigente desde», «rige desde», `TERMS_VERSION` y su prueba se fijan antes del PR de `dev` a `main`, junto con el aviso previo a los usuarios. **Bloquea la publicación en `main`.**

Sección 3, sustituye el punto de correos transaccionales:

> Enviarte correos transaccionales, como la recuperación de contraseña, y recordatorios sobre tu trabajo: el aviso de un cronómetro que sigue encendido (activado por defecto) y el correo diario de bloques planificados sin registrar (solo si lo activas). Puedes cambiarlos o desactivarlos en Configuración → Recordatorios.

Sección 10, sustituye el punto de Brevo:

> **Brevo**, empresa con sede en Francia, envía los correos transaccionales, como la recuperación de contraseña, y los recordatorios. Recibe tu correo electrónico y el contenido del mensaje; en los recordatorios, ese contenido incluye los nombres de tus actividades, bloques planificados y empresas, con sus fechas y horas.

| Dato | Hoy | Si **no** es sustancial | Si es sustancial |
|---|---|---|---|
| «Vigente desde» (cabecera) | 7 de diciembre | Fecha de publicación | Fecha de vigencia |
| «Rige desde» (sección 11) | 3 de diciembre | Igual | Fecha de vigencia |
| `TERMS_VERSION` y su prueba en `test_auth.py` | `2026-12-03` | Igual, como en el cambio del 7 de diciembre | Fecha de vigencia |
| Aviso previo a los usuarios | — | No | Sí, antes de publicar en `main` |

`TERMS_VERSION` solo se guarda al registrarse: cambiarla no pide una nueva aceptación a las cuentas existentes.

### Migración
`0006`, aditiva en un paso, sin `UPDATE`, índices ni restricciones. Cuatro columnas `timestamptz NULL`: `users.blocks_reminder_cut_at`, `time_entries.timer_confirmed_at`, `time_entries.timer_reminded_at`, `planned_events.reminded_at`. El `downgrade` las quita. No es riesgosa.

### Dependencias nuevas
Ninguna. Tampoco variables de entorno.

### Estrategia de pruebas
El reloj se mueve con `freeze_now` y se llama a `run_due()`: sin esperas reales. La suite no arranca el hilo, porque `TestClient(app)` sin `with` no ejecuta `lifespan`.

| Criterio | Prueba (archivo) | Qué afirma | Tipo |
|---|---|---|---|
| AC-TIME-13 | `backend/tests/integration/test_reminders.py` | 2 h 9 min: 0 correos; 2 h 10 min: 1; otra llamada: sigue 1. Dos hilos con `Barrier`: 1. Caído de 10:05 a 10:20: 1. Sin verificar o suspendida: 0 | integración |
| AC-TIME-13, R9 | `test_reminder_scheduler.py` | `_wake` falso que anota la espera y adelanta el reloj: sin avisos, consulta al arrancar y a los 10 min, y después espera sin límite con cero consultas (`before_cursor_execute`). Un cambio sin aviso de otra instancia se recoge a los 10 min | integración |
| AC-TIME-13, 14 | ídem | Iniciar, convertir en cronómetro, editar el inicio, «Sigo trabajando», preferencias, zona, verificar y reactivar despiertan el hilo. `with TestClient(app)` lo arranca y lo para | integración |
| AC-TIME-14 | `test_timer.py`, `test_reminders.py`, `test_security.py` (`PROTECTED`) | `reminder_at` nuevo y `started_at` igual; E3 y E4; detenido, descartado o desactivado: 0 correos; 404 y 401 con su código; no afecta al cronómetro de otra cuenta | integración |
| AC-CAL-09 | `test_reminders.py`, `tests/unit/test_periods.py` | E12–E15, cada exclusión, primer correo con 24 h, activación pasada la hora, cambio de zona sin segundo correo, dos instancias, texto y asunto sin nombres | integración, unitaria |
| AC-SET-13 | `test_users.py` (ampliar la igualdad exacta actual), `test_account.py` | Valores por defecto también con `preferences` antiguas; guardado parcial; 29, 1381 y «25:00» → 422; columnas del CSV | integración |
| AC-TIME-15 | `reminder.test.ts`, `chime.test.ts`, `TimerReminder.test.tsx` | Vencimiento con desfase; candado ocupado o sin gesto: no suena; error dentro sin toast; 404 lo quita; foco a `#main` | Vitest |
| AC-TIME-15 | `frontend/e2e/timer.spec.ts`, `a11y.spec.ts` | `PATCH /time-entries/{id}` pone el inicio 120 min atrás menos 15 s y después se abren las pestañas: vence con la web ya cargada. Dos pestañas con un clic previo: un `AudioContext` en total; responder con el teclado lo quita de ambas; silenciada o sin gesto, aparece igual | E2E |
| AC-SET-14 | `reminders.test.ts`, `e2e/settings.spec.ts` | 0 h 90 min = 90; límites; persiste tras recargar; aviso de correo sin verificar | Vitest, E2E |

### ADR candidatos
**ADR-017 — Recordatorios: hilo en el backend, próximo vencimiento en memoria y marca en la BD antes de enviar** (a lo sumo una vez, sin sondeo). Aprobado el 2026-12-23.

### Conceptos que se aprenden
- **Dormir hasta la próxima hora** en vez de preguntar cada minuto: por qué ahorra cómputo en Neon.
- **A lo sumo una vez:** marcar antes de enviar prefiere perder un aviso a duplicarlo.
- **`FOR UPDATE`:** cómo la BD ordena a dos instancias que no comparten memoria.
- **Candado entre pestañas:** el mismo problema, resuelto en el navegador.

## 3. Tareas
- [x] T1. [tester] Pruebas en rojo de backend: AC-TIME-13, AC-TIME-14, AC-CAL-09 y AC-SET-13 → `backend/tests/integration/{test_reminders,test_reminder_scheduler,test_timer,test_users,test_account,test_security}.py`, `tests/unit/test_periods.py`
- [x] T2. [tester] Pruebas en rojo de frontend: AC-TIME-15 y AC-SET-14 → `frontend/src/app/features/{timer,settings}/*.test.ts(x)`, `frontend/e2e/{timer,settings,a11y}.spec.ts`
- [x] T3. [desarrollador] Modelos y migración `0006` (área: users, time_entries, planning, alembic) → AC-TIME-13, AC-TIME-14, AC-CAL-09
- [x] T4. [desarrollador] Preferencias, activación del corte y exportación (área: users, dashboard, `domain/periods.py`) → AC-SET-13, AC-CAL-09
- [x] T5. [desarrollador] `reminder_at` y `POST /timer/continue` (área: time_entries, `domain/timecalc.py`) → AC-TIME-14
- [x] T6. [desarrollador] Selección, marca, correos e hilo; `lifespan` (área: reminders, `main.py`) → AC-TIME-13, AC-TIME-14, AC-CAL-09
- [x] T7. [desarrollador] Tipos, hooks, `lib/tabs.ts` y `stopWith` (área: frontend api, timer) → AC-TIME-15
- [x] T8. [desarrollador] Aviso, campana, hueco bajo los toasts, foco y movimiento (área: frontend timer, ui, shell, estilos) → AC-TIME-15
- [x] T9. [desarrollador] Sección Recordatorios, ancla y `next` con `#` (área: frontend settings, `session.tsx`) → AC-SET-14
- [x] T10. [desarrollador] `privacidad.astro` con el texto aprobado en el GATE 1, sin tocar fechas ni `TERMS_VERSION` (se fijan al publicar) → R11 (AC-TIME-13, AC-CAL-09)

## 4. Cierre

**ADR:** ADR-017 (hilo en el backend, próximo vencimiento en memoria y marca en la BD antes de enviar), en `docs/decisions/architecture-decisions.md`.

**Publicación (PR de `dev` a `main`): el 28 de diciembre de 2026, no antes.**
- «Vigente desde» y «rige desde» en `privacidad.astro`, y `TERMS_VERSION` con su prueba, quedan en esa fecha. Si la publicación se mueve, cambian con ella.
- Aviso previo: el usuario confirma (2026-12-23) que la única persona activa ya conoce los cambios. Mantiene S9 y no pide una nueva autorización a las cuentas existentes; asume ese riesgo legal.

**Pendiente, sin bloquear el PR a `dev`:**
- El aviso y la sección Recordatorios no se compararon con Figma (aviso: nodo `107:2754`); el título y los textos de ayuda son propios.
- El movimiento no se revisó con `review-animations` (solo la puede lanzar el usuario).
- La campana no se probó en Safari/iOS; si no suena, queda el aviso visual (S7).
- El E2E usa la base de desarrollo, que necesita la migración `0006`.
- `system-architecture.md` (tabla de módulos) aún no nombra `reminders`: lo decide el usuario.
- Notificaciones push: F1-07. Diferencias entre planes: Fase 2 (P-01).

**Verificación (2026-12-23): PASS CON ADVERTENCIAS.**
- Criterios: 6 de 6 cumplidos (AC-TIME-13, 14 y 15, AC-CAL-09, AC-SET-13 y 14).
- Pruebas: backend 343 pasan; frontend 155 pasan; E2E completo 28 pasan; `ruff`, `mypy`, `astro check`, `prettier` y la compilación en verde; ida y vuelta de la migración `0006` correcta.
- El fallo anterior del E2E (429 al registrar) está corregido en `frontend/e2e/support.ts`.
- Vista a 375, 768, 1280 y 1920 px: sin desbordes, foco visible y consola sin errores.
