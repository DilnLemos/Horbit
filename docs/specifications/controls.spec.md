# Spec — Controles de selección

**Estado:** Implementada (F1-22), sin publicar en producción · **Requisitos:** F1-22 · **Dependencias:** settings (zona horaria, formato de hora, inicio de semana) · **Dueño:** Frontend

## Comportamiento

- **Desplegables**: todos los de la app abren una lista con el diseño de Horbit, igual en cualquier navegador; nunca la lista del sistema. Las opciones y el efecto de elegir una son los de cada pantalla.
  - Los estados y las prioridades llevan su color, su icono y su texto (`tasks.spec.md`); las empresas, su color y su nombre, con «(archivada)» cuando lo están.
  - Las listas de empresa, actividad y zona horaria con más de 8 opciones tienen un campo para buscar.
  - Escribir con la lista abierta lleva a la opción que empieza por ese texto.
- **Fechas**: calendario propio. La semana empieza el día elegido en Configuración y «hoy» es el de la zona horaria del usuario. Una fecha opcional se puede quitar. En un rango, «Desde» no puede quedar después de «Hasta».
- **Horas**: no se eligen en una lista vertical de textos. Se eligen de cinco en cinco minutos o se escriben a mano con cualquier minuto, en el formato de 24 h o 12 h del usuario. Al registrar horas hay además «Ahora» y duraciones de 30 min, 1 h, 2 h y 4 h, que completan la hora de fin.
- **Error de carga**: si no cargan las empresas o las actividades, el formulario lo dice junto al control y ofrece «Reintentar»; no se queda en «Cargando» ni se confunde con no tener ninguna.
- **Valores**: el control solo cambia cómo se elige. Lo que se guarda, los enlaces con filtros y lo que se envía a la API no cambian.
- Los controles segmentados, las casillas y los botones de opción no son desplegables y no entran aquí.
- La elección de actividad (primero la empresa) está en `time-tracking.spec.md`.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-CTRL-01 | (E2E) Cuando se abre un desplegable de empresa, actividad, estado, prioridad, período, moneda, zona horaria o de administración (rol, orden y autor), entonces aparece una lista con el diseño de Horbit y la opción actual marcada, también en Firefox y en el motor de Safari, y no queda en la app ningún desplegable del sistema; los estados y las prioridades muestran color, icono y texto, y las empresas su color y su nombre; elegir una opción filtra o guarda lo mismo que antes, y los enlaces con filtros siguen funcionando; y las listas de empresa, actividad y zona horaria con más de 8 opciones tienen un campo para buscar que ignora mayúsculas y tildes y avisa si no hay resultados |
| AC-CTRL-02 | (E2E) Cuando se elige una fecha en registrar horas, actividad, planificar bloque, corregir la hora de fin o período personalizado, entonces se abre un calendario propio con la semana según el inicio elegido en Configuración y «hoy» según la zona horaria del usuario, aunque el navegador esté en otra; se puede cambiar de mes y de año, y quitar la fecha límite; en el período, los días que dejarían «Desde» después de «Hasta» no se pueden elegir; y a la API llega la misma fecha que antes para ese día |
| AC-CTRL-03 | (E2E) Cuando se indica una hora en registrar horas, actividad, planificar bloque, corregir la hora de fin o el correo diario de Configuración, entonces se puede elegir sin recorrer una lista vertical de textos, de cinco en cinco minutos, y también escribir a mano con cualquier minuto (por ejemplo, 09:07); se muestra en 24 h o 12 h según Configuración; una hora incompleta o imposible se marca en su campo y no se guarda; al registrar horas, también al crear una actividad con horas, «Ahora» pone en inicio o en fin la hora actual de la zona del usuario, y las duraciones de 30 min, 1 h, 2 h y 4 h completan el fin a partir del inicio, aunque termine el día siguiente; y a la API llega el mismo valor que antes para esa hora |
| AC-CTRL-04 | (E2E) Cuando se usa cualquiera de estos controles, entonces se abre, se recorre, se elige y se cierra solo con el teclado, y el foco vuelve al control; un lector de pantalla recibe su etiqueta, su valor, si está abierto y su error; dentro de un diálogo se ve completo y se puede usar, y Esc o tocar fuera cierra solo el control, sin cerrar el diálogo ni perder lo escrito; a 375 px no se sale de la pantalla y en táctil cada opción, día y botón mide al menos 44 × 44 px; con `prefers-reduced-motion: reduce` abre y cierra sin desplazamiento ni escala; y axe no encuentra fallos WCAG 2.2 AA con el control abierto |
