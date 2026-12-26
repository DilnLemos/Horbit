# Spec — Avisos de la app

**Estado:** En implementación · **Requisitos:** F1-16 · **Dependencias:** ninguna · **Dueño:** Frontend

## Comportamiento

- **Error general de formulario**: el error que la API devuelve sin asociarlo a un campo (por ejemplo, un cruce de horarios o un fallo de conexión). Se muestra en el panel de error al final del formulario, a cualquier ancho, y sigue ahí hasta que se reintenta o se cierra el formulario.
- **Notificación de error en móvil** (F1-16): por debajo de 640 px de ancho, ese mismo error aparece además como una notificación que baja desde arriba de la pantalla, por encima del diálogo abierto, y desaparece sola a los 7 segundos. Se puede cerrar antes; el tiempo se detiene mientras se toca, se señala o tiene el foco. Como el panel permanece, el mensaje se puede releer sin límite de tiempo (WCAG 2.2.1).
- **Error de campo**: se marca junto a su campo y no genera notificación.
- Solo hay una notificación de error de formulario a la vez: la más reciente sustituye a la anterior.
- **Sin conexión** (a cualquier ancho, en toda la app): guardar falla al momento y no se envía solo al volver la red. «Cerrar sesión» no sale de la app y avisa «No pudimos cerrar tu sesión.».

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-NOTI-01 | (E2E) Cuando, a 390 px de ancho, guardar un formulario dentro de un diálogo devuelve un error general (p. ej. 409 `time_overlap`), entonces aparece arriba de la pantalla una notificación con el mismo mensaje, completa dentro de la ventana y por encima del diálogo, que sigue abierto con lo escrito; el panel de error aparece también al final del formulario. Lo mismo ocurre en un formulario sin diálogo (Configuración) |
| AC-NOTI-02 | Cuando pasan 7 segundos sin interacción, entonces la notificación desaparece sola y el panel de error permanece; mientras se toca, se señala o tiene el foco no desaparece, y al soltarla vuelve a contar 7 segundos; su botón «Cerrar aviso» la quita al instante. Tocarla o cerrarla no cierra el diálogo ni borra lo escrito |
| AC-NOTI-03 | Cuando se reintenta y vuelve el mismo error, entonces la notificación aparece otra vez con sus 7 segundos completos; nunca hay más de una a la vez, y al reintentar o cerrar el formulario la anterior se quita |
| AC-NOTI-04 | Cuando el ancho es de 640 px o más, entonces no aparece ninguna notificación y el panel de error se muestra como antes; cuando el error corresponde a un campo, no aparece notificación a ningún ancho y el campo queda marcado |
| AC-NOTI-05 | Cuando aparece la notificación, entonces el mensaje está en una sola región de alerta, de modo que un lector de pantalla lo anuncia una vez; el foco no se mueve por la notificación, «Cerrar aviso» se alcanza con el teclado aun con el diálogo abierto, y axe no encuentra fallos WCAG 2.2 AA |
| AC-NOTI-06 | Cuando el sistema pide `prefers-reduced-motion: reduce`, entonces la notificación aparece y desaparece sin desplazamiento, solo con un fundido, y dura los mismos 7 segundos |
