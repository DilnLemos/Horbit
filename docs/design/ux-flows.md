# Flujos de experiencia — Horbit

Pantallas de referencia en Figma: `https://www.figma.com/design/4W5aGOZD31VzC9GcG2zSXP` (página **App** y **Portada**).

## Mapa de navegación

```
/                      Portada (pública, indexable)
/login  /register      Autenticación
/forgot-password  /reset-password?token=…
/app                   → /app/dashboard
/app/dashboard         Resumen: KPI, efemérides de la semana, horas por día, por empresa, próximos bloques
/app/activities        Actividades (lista con filtros) · ?id=… detalle con registros
/app/calendar          Calendario mes / semana / día (?view=&date=)
/app/companies         Empresas · ?id=… detalle
/app/reports           Reportes y «Exportar cuenta de cobro PDF»
/app/settings          Perfil, preferencias, contraseña
```

Shell de la app en escritorio (≥ 1024 px): barra lateral fija con logotipo, **bloque del cronómetro** (siempre visible), navegación y cuenta. En móvil (< 1024 px): barra superior y pestañas inferiores (Inicio, Cronómetro, Calendario, Más). El cronómetro en curso aparece como barra fija sobre las pestañas.

## Flujos principales

### 1. Primer uso
Registro → dashboard vacío con **tres pasos** (crear empresa, crear actividad, iniciar cronómetro). Cada paso enlaza a su formulario. Los estados vacíos nunca muestran datos de ejemplo.

### 2. Cronometrar (acción más frecuente)
Bloque del cronómetro → «Iniciar» → selector de actividad, o empresa más título para crear una al vuelo → corre. Se puede recargar o cerrar la pestaña: el tiempo se recupera del servidor (`GET /timer`). Al terminar: «Detener y guardar» crea el registro con la tarifa congelada; «Descartar» pide confirmación. Si ya hay un cronómetro en otro dispositivo, el servidor responde 409 y la UI muestra el que está activo.

### 3. Registrar horas olvidadas
«Registrar horas» (botón primario del dashboard y de actividades) → diálogo: actividad, fecha, inicio, fin (o duración), notas, facturable. Mientras se escribe, una **vista previa** calcula duración e importe con `POST /time-entries/quote`: el frontend nunca calcula dinero. Los errores de solape (409) se muestran junto al campo con el registro con el que choca.

### 4. Planificar y convertir
Calendario semana → arrastrar sobre la rejilla o pulsar «Planificar bloque» → bloque discontinuo. Al pulsar un bloque se abre un popover con dos opciones: «Iniciar cronómetro», si el bloque está en curso o pendiente, o «Registrar hecho», si ya terminó. Después de convertirlo, el bloque pasa a pista sólida y desaparece de «Próximos bloques».

### 5. Cierre de mes
Reportes → empresa y período (por defecto el mes anterior) → tabla de detalle y resumen por actividad → «Exportar cuenta de cobro PDF» descarga `cuenta-de-cobro-<empresa>-<periodo>.pdf`. El aviso «No es una factura electrónica» aparece en la pantalla y en el PDF.

### 6. Seguridad de la cuenta
Configuración → contraseña: la actual incorrecta muestra el error en el campo (422) y la sesión sigue abierta. El cambio correcto cierra las demás sesiones. Si se olvida la contraseña, llega un correo con un enlace de 60 minutos; tras restablecerla, todas las sesiones se cierran y se va al login.

## Reglas transversales

- **Confirmación** en toda eliminación. Para borrar una empresa hay que escribir su nombre exacto.
- **Errores** con el mensaje en español del backend (`error.message`), junto al campo cuando `details[].field` existe y como aviso en otro caso. Un 401 global lleva a `/login?next=…`.
- **Carga** con esqueletos del mismo tamaño que el contenido, sin saltos de diseño. Las acciones muestran estado de carga en el propio botón.
- **Formato**: dinero `$ 1.234.567` (COP), `US$`, `€`; duración `2 h 30 min` en resúmenes y `2:30:00` en tablas; fechas `dd/mm/aaaa`; hora en 24 h o 12 h según preferencia.
- **Teclado**: toda acción es alcanzable con el teclado, con foco visible. `Esc` cierra diálogos y popovers, y el foco vuelve al disparador.
