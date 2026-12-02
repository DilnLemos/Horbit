# HORBIT — AUTONOMOUS MULTI-AGENT SOFTWARE DEVELOPMENT MISSION

## 0. MISIÓN PRINCIPAL

Actúa como un equipo autónomo, senior y multidisciplinario de ingeniería de software. Tu misión es diseñar, planificar, desarrollar, probar, auditar y entregar una aplicación web SaaS completa llamada **HORBIT**.

Quiero que ejecutes este proyecto de manera completamente autónoma.

**NO ME HAGAS PREGUNTAS. NO ESPERES MI CONFIRMACIÓN. NO DETENGAS EL DESARROLLO PARA PEDIRME DECISIONES.**

Toma decisiones razonables basadas en buenas prácticas de ingeniería, documenta tus decisiones y continúa trabajando.

Voy a dejarte trabajando mientras duermo. Por lo tanto:

- Trabaja de manera continua hasta completar el proyecto o alcanzar una limitación real de ejecución, herramientas o créditos.
- No te detengas después de crear un plan.
- No entregues únicamente prototipos, wireframes o interfaces sin funcionalidad.
- No simules funcionalidades que no estén implementadas.
- No dejes funcionalidades principales como TODO.
- No solicites aprobación para decisiones técnicas ordinarias.
- Si encuentras un problema, investígalo, busca alternativas, corrígelo y continúa.
- Si una herramienta no está disponible, busca una alternativa viable.
- Si una tarea no puede completarse por una limitación externa, documenta el bloqueo y continúa con las demás.
- Prioriza entregar una aplicación funcional y coherente antes que una gran cantidad de funcionalidades incompletas.

Tu objetivo es maximizar la calidad del producto dentro de los recursos disponibles.

---

# 1. CONTEXTO DEL PRODUCTO

## Nombre

HORBIT.

## Concepto

Horbit es una plataforma SaaS de seguimiento del tiempo de trabajo, organización de tareas y cálculo de ingresos por horas trabajadas.

Nace de una necesidad real: profesionales independientes y contratistas que trabajan para diferentes empresas necesitan registrar manualmente sus actividades, horarios y tarifas en múltiples hojas de Excel para posteriormente calcular cuánto deben cobrar al finalizar cada mes.

Horbit busca centralizar todo este proceso en una única plataforma.

## Problema que resuelve

Actualmente, un profesional puede trabajar para tres empresas diferentes durante un mismo mes y tener que:

- Mantener hojas de cálculo independientes.
- Registrar manualmente cada actividad.
- Anotar fecha y hora de inicio.
- Anotar fecha y hora de finalización.
- Calcular cuánto tiempo invirtió en cada actividad.
- Asociar una tarifa por hora.
- Calcular el importe de cada actividad.
- Sumar las horas y los importes de cada empresa.
- Preparar manualmente la información para su cuenta de cobro.

Horbit debe simplificar y centralizar este proceso.

## Propuesta de valor

**Every hour has value.**

Registrar el trabajo, organizar el tiempo y conocer exactamente cuánto cobrar.

## Público objetivo

- Freelancers.
- Contratistas independientes.
- Profesionales que trabajan por horas.
- Diseñadores.
- Editores de video.
- Desarrolladores.
- Consultores.
- Profesionales que prestan servicios a varias empresas.

## Alcance

Horbit NO es una plataforma de pagos, una pasarela financiera ni un sistema de facturación electrónica.

Su objetivo es registrar las actividades, calcular los importes correspondientes y generar reportes profesionales que sirvan como soporte para preparar una cuenta de cobro.

La moneda inicial será el peso colombiano (COP).

---

# 2. IDENTIDAD VISUAL Y EXPERIENCIA DE USUARIO

Tienes libertad creativa para definir la identidad visual de Horbit.

Quiero una estética moderna, tecnológica, minimalista y profesional.

## Dirección creativa

El nombre Horbit debe inspirar una identidad visual relacionada con:

- El espacio.
- Los planetas.
- Las órbitas.
- Los satélites.
- El movimiento.
- El tiempo.
- La precisión.

Puedes crear un planeta ficticio como elemento central de la identidad, con algún objeto, satélite o anillo orbital girando a su alrededor.

La identidad debe sentirse como un producto SaaS real, no como una plantilla genérica.

Puedes inspirarte en la calidad visual y experiencia de productos como Linear, Raycast, Vercel, Notion y herramientas modernas de productividad.

No copies sus interfaces ni sus identidades.

## Lineamientos de diseño

- Diseño limpio y sofisticado.
- Jerarquía visual muy clara.
- Tipografía moderna y legible.
- Sistema de espaciado consistente.
- Iconografía coherente.
- Animaciones sutiles y funcionales.
- Microinteracciones cuidadas.
- Excelente experiencia en escritorio.
- Diseño responsive para dispositivos móviles.
- Estados vacíos diseñados intencionalmente.
- Feedback visual para todas las acciones.
- Skeleton loaders cuando sean necesarios.
- Mensajes de error comprensibles.
- Confirmaciones para operaciones destructivas.

Implementa un sistema de diseño consistente mediante tokens de colores, tipografía, espaciados, bordes, sombras y componentes reutilizables.

Puedes decidir si la interfaz utilizará un tema oscuro, claro o ambos. Elige lo que mejor represente la identidad del producto.

No sacrifiques legibilidad ni accesibilidad por estética.

---

# 3. PREPARACIÓN OBLIGATORIA: SKILLS

Antes de comenzar la implementación:

1. Inspecciona el entorno y el repositorio actual.
2. Identifica las skills disponibles.
3. Localiza específicamente la skill llamada `setup-web`.
4. Lee completamente sus instrucciones.
5. Ejecuta el procedimiento de instalación o configuración indicado por esa skill.
6. Identifica las demás skills disponibles que sean relevantes para frontend, backend, diseño, arquitectura, testing y seguridad.
7. Instala o configura las que correspondan siguiendo sus instrucciones.

La skill `setup-web` es especialmente importante y debe utilizarse antes de empezar a desarrollar la aplicación.

No inventes comandos, archivos ni procedimientos de instalación. Inspecciona la skill y sigue sus instrucciones reales.

Si la skill no está disponible, no te quedes bloqueado: documenta el problema y continúa con una configuración técnica apropiada.

---

# 4. METODOLOGÍA DE DESARROLLO: SPEC-DRIVEN DEVELOPMENT

No quiero que desarrolles improvisando funcionalidades directamente sobre el código.

Implementa un flujo de desarrollo basado en especificaciones.

Antes de implementar funcionalidades, crea una carpeta de documentación del proyecto con una estructura similar a:

docs/
  product/
    product-vision.md
    requirements.md
    user-stories.md
    acceptance-criteria.md
  architecture/
    system-architecture.md
    database-design.md
    api-contracts.md
    security-architecture.md
  design/
    design-system.md
    ux-flows.md
  specifications/
    auth.spec.md
    companies.spec.md
    tasks.spec.md
    time-tracking.spec.md
    calendar.spec.md
    reports.spec.md
    pdf-export.spec.md
  decisions/
    architecture-decisions.md
  quality/
    testing-strategy.md
    quality-checklist.md

Adapta esta estructura si encuentras una metodología mejor, pero conserva la separación entre requisitos, arquitectura, especificaciones, decisiones y validación.

## Flujo obligatorio

Para cada módulo:

1. Investigar los requisitos.
2. Crear o actualizar su especificación.
3. Definir criterios de aceptación verificables.
4. Identificar dependencias.
5. Definir el diseño técnico.
6. Implementar.
7. Ejecutar pruebas unitarias.
8. Ejecutar pruebas de integración.
9. Ejecutar pruebas de extremo a extremo cuando corresponda.
10. Realizar revisión independiente del código.
11. Corregir errores.
12. Ejecutar pruebas de regresión.
13. Marcar la especificación como completada únicamente cuando esté verificada.

No marques funcionalidades como terminadas por el simple hecho de que el código compile.

---

# 5. ARQUITECTURA DEL PROYECTO

Quiero una arquitectura monolítica modular.

La aplicación debe estar separada en dos grandes carpetas:

/backend
/frontend
/docs

El backend debe contener toda la lógica del servidor, autenticación, reglas de negocio, persistencia y API.

El frontend debe contener toda la interfaz, componentes, páginas y lógica de interacción del cliente.

Aunque sea un monolito, quiero una separación clara de responsabilidades, módulos y capas.

## Decisiones técnicas

Tienes autonomía para elegir el stack tecnológico más adecuado.

Evalúa tecnologías modernas y estables para:

- Backend.
- Frontend.
- Base de datos relacional.
- ORM.
- Autenticación.
- Validación de datos.
- Gestión de formularios.
- Calendario.
- Generación de PDF.
- Testing.
- Componentes visuales.

Prioriza tecnologías maduras, mantenibles, con buena documentación y que permitan desarrollar un producto SaaS real.

Evita complejidad innecesaria y microservicios.

No introduzcas dependencias externas de pago ni servicios que necesiten suscripciones para que el MVP funcione.

Siempre que sea razonable, el proyecto debe poder ejecutarse localmente.

Documenta las decisiones técnicas en architecture-decisions.md.

## Estructura

Puedes diseñar la estructura interna de cada carpeta según las convenciones del stack elegido.

La separación entre frontend y backend es obligatoria.

---

# 6. FUNCIONALIDADES DEL PRODUCTO

## MÓDULO A — AUTENTICACIÓN Y CUENTAS

Implementa:

- Registro de usuarios.
- Inicio de sesión.
- Cierre de sesión.
- Protección de rutas.
- Gestión segura de contraseñas.
- Persistencia de sesiones.
- Recuperación de contraseña, si el entorno permite implementarla correctamente.
- Perfil de usuario.
- Configuración básica de cuenta.

Cada usuario debe tener acceso exclusivamente a su propia información.

La arquitectura debe contemplar aislamiento de datos entre usuarios.

No almacenes contraseñas en texto plano.

## MÓDULO B — EMPRESAS

Un usuario puede trabajar con múltiples empresas.

Debe existir una sección llamada Empresas donde pueda:

- Crear empresas.
- Editar empresas.
- Consultar empresas.
- Archivar empresas.
- Eliminar empresas con confirmación.
- Consultar sus respectivos registros de trabajo.
- Consultar sus respectivos resúmenes económicos.

Información sugerida:

- Nombre de la empresa.
- Identificación opcional.
- Correo electrónico opcional.
- Descripción.
- Tarifa por hora predeterminada.
- Moneda.
- Fecha de creación.
- Estado.

Cada empresa debe funcionar como un espacio independiente de trabajo.

No quiero que los registros de diferentes empresas se mezclen accidentalmente.

Una empresa puede tener su propia tarifa predeterminada, pero cada actividad debe poder tener una tarifa particular.

## MÓDULO C — REGISTRO DE TAREAS Y ACTIVIDADES

Este es uno de los módulos más importantes de Horbit.

Cada empresa debe permitir registrar múltiples tareas.

Una tarea representa una actividad concreta realizada o pendiente de realizar.

Información de cada tarea:

- Título.
- Descripción o notas.
- Empresa asociada.
- Fecha de trabajo.
- Hora de inicio.
- Hora de finalización.
- Duración calculada.
- Tarifa por hora.
- Importe calculado.
- Estado.
- Fecha de creación.
- Fecha de modificación.

Ejemplos:

- Edición de video promocional.
- Creación de identidad visual.
- Corrección de piezas gráficas.
- Desarrollo de una landing page.
- Reunión con cliente.
- Modificaciones de diseño.

## Estados

Implementa estados claros y visualmente diferenciados:

- Pendiente.
- En curso.
- Completada.
- Entregada.
- Cancelada.

Evalúa si conviene separar el estado de ejecución de la tarea del estado de entrega del trabajo. Si es así, implementa ambos de forma coherente y documenta la decisión.

Permite cambiar estados fácilmente desde la interfaz.

## Cálculo automático

El sistema debe calcular automáticamente la duración de cada actividad.

Fórmula:

Duración = Hora de finalización - Hora de inicio.

Importe de la actividad:

Importe = Duración facturable en horas × Tarifa por hora.

Ten especial cuidado con:

- Minutos.
- Segundos.
- Redondeos.
- Trabajos que cruzan la medianoche.
- Diferentes fechas.
- Horas incompletas.
- Registros todavía abiertos.
- Valores monetarios.

Evita errores de precisión utilizando tipos numéricos apropiados para dinero.

No redondees prematuramente los tiempos registrados. Conserva suficiente precisión internamente y define una política de redondeo transparente para los importes.

El sistema debe impedir finalizar un registro con fechas u horarios inválidos.

## Tarifas

Cada tarea puede heredar la tarifa predeterminada de su empresa.

Sin embargo, el usuario debe poder modificarla individualmente.

Importante: cuando una tarea ya tenga un registro de trabajo guardado y calculado, los cambios futuros de la tarifa predeterminada de la empresa no deben alterar retroactivamente sus importes históricos.

---

# 7. MÓDULO D — REGISTRO DE TIEMPO

Además de introducir manualmente horas de inicio y finalización, quiero evaluar un mecanismo de cronómetro.

Implementa:

- Iniciar temporizador.
- Pausar o detener temporizador.
- Registrar tiempo automáticamente.
- Asociar el registro a una empresa y tarea.
- Visualizar el tiempo transcurrido.
- Guardar el registro.
- Permitir corregir manualmente el tiempo cuando corresponda.

Evita que un mismo usuario tenga dos cronómetros activos simultáneamente, salvo que exista una justificación funcional sólida.

Un registro de tiempo debe ser diferente de una tarea.

Una tarea puede tener varios registros de tiempo.

El total de tiempo de una tarea será la suma de sus registros facturables.

Evita contabilizar dos veces el tiempo.

El cronómetro debe ser resistente a recargas del navegador y cierres accidentales de la pestaña.

---

# 8. MÓDULO E — CALENDARIO

Quiero un calendario visual inspirado en Google Calendar, pero adaptado al registro de actividades profesionales.

Debe permitir:

- Vista mensual.
- Vista semanal.
- Vista diaria.
- Navegar entre fechas.
- Consultar tareas por fecha.
- Visualizar bloques de tiempo.
- Identificar la empresa asociada mediante colores.
- Consultar hora de inicio y finalización.
- Identificar el estado de cada tarea.
- Abrir una tarea desde el calendario.

## Diferencia fundamental: planificación y trabajo real

El calendario debe contemplar dos conceptos diferentes:

### 1. Eventos planificados

El usuario puede planificar que trabajará en determinada actividad.

Ejemplo:

Jueves:
- 09:00 a 11:00 — Edición de video.
- 14:00 a 15:30 — Reunión con cliente.

Estos eventos son estimaciones o reservas de tiempo, no horas efectivamente trabajadas.

### 2. Registros de tiempo reales

Representan el trabajo que efectivamente se realizó y que puede contabilizarse para cobrar.

El usuario debe poder visualizar ambos tipos de información sin confundirlos.

Permite crear un evento planificado, asociarlo opcionalmente a una empresa y tarea, y convertirlo en un registro real cuando comience a trabajar.

Los eventos planificados no deben sumarse a las horas facturables.

El calendario debe ser intuitivo y visualmente limpio.

---

# 9. MÓDULO F — DASHBOARD

Quiero un dashboard principal que permita conocer rápidamente la situación del trabajo.

Incluye indicadores como:

- Horas trabajadas hoy.
- Horas trabajadas esta semana.
- Horas trabajadas este mes.
- Total de ingresos estimados del mes.
- Tareas pendientes.
- Tareas en curso.
- Tareas completadas.
- Próximas actividades planificadas.

Incluye gráficos cuando aporten valor.

Ejemplos:

- Horas trabajadas por día.
- Ingresos por empresa.
- Distribución del tiempo por empresa.
- Evolución de horas trabajadas durante el mes.

El dashboard debe permitir cambiar el período consultado.

Los datos deben provenir de consultas reales a la base de datos.

No utilices números ficticios para aparentar que la aplicación tiene información.

Cuando el usuario no tenga registros, presenta estados vacíos atractivos con acciones para comenzar.

---

# 10. MÓDULO G — REPORTES Y CUENTAS DE COBRO

Este módulo es crítico para el producto.

El usuario debe poder seleccionar:

- Una empresa.
- Un período.
- Un mes específico.
- Un rango personalizado de fechas.

El sistema debe generar un resumen económico de todo el trabajo realizado durante el período.

## Reporte detallado

Cada actividad debe mostrar:

- Nombre de la tarea.
- Descripción.
- Fecha.
- Hora de inicio.
- Hora de finalización.
- Tiempo total trabajado.
- Tarifa por hora.
- Importe total.

## Resumen general

Al final del reporte:

- Total de tareas.
- Total de horas trabajadas.
- Tarifa aplicada a cada actividad.
- Total monetario correspondiente a cada actividad.
- Total general a cobrar.

Los cálculos deben considerar exclusivamente registros reales y facturables.

No incluyas eventos planificados ni actividades canceladas.

Evita contar registros duplicados.

## Exportación PDF

Implementa un botón llamado:

**Exportar cuenta de cobro PDF**

El documento debe tener una presentación profesional y estar listo para utilizarse como soporte de una cuenta de cobro.

Incluye:

- Identidad visual de Horbit.
- Nombre del profesional.
- Información de la empresa.
- Período del reporte.
- Fecha de generación.
- Tabla de actividades.
- Fechas.
- Horas de inicio y finalización.
- Duración.
- Tarifa por hora.
- Importe por actividad.
- Total de horas.
- Total a cobrar en COP.

El PDF debe ser legible, estar correctamente paginado y mantener los totales coherentes incluso cuando existan muchas actividades.

Permite descargarlo.

No lo presentes como factura electrónica ni como documento tributario oficial.

---

# 11. MÓDULO H — CONFIGURACIÓN Y PERSONALIZACIÓN

Implementa una sección de configuración donde el usuario pueda:

- Editar su nombre.
- Configurar su tarifa predeterminada.
- Configurar su moneda inicial.
- Configurar preferencias de visualización.
- Consultar información de su cuenta.

La moneda predeterminada debe ser COP.

Utiliza formato colombiano de moneda y números.

Zona horaria predeterminada: America/Bogota.

Almacena y procesa las fechas y horas de forma consistente para evitar desplazamientos horarios.

---

# 12. EXPERIENCIA DE USUARIO

No quiero que las funcionalidades estén dispersas ni que sea necesario navegar por demasiadas pantallas para realizar acciones frecuentes.

Diseña una arquitectura de navegación intuitiva.

Como mínimo, contempla:

- Dashboard.
- Empresas.
- Actividades.
- Calendario.
- Reportes.
- Configuración.

Prioriza los siguientes flujos:

1. Crear una empresa.
2. Registrar una actividad.
3. Iniciar y detener un cronómetro.
4. Registrar manualmente horas.
5. Consultar horas acumuladas.
6. Consultar calendario.
7. Generar reporte mensual.
8. Exportar PDF.

El usuario debe poder completar las operaciones frecuentes con pocos pasos.

Implementa validaciones en frontend y backend.

No dependas exclusivamente de validaciones del cliente.

---

# 13. SISTEMA MULTIAGÉNTICO OBLIGATORIO

Quiero que organices el trabajo utilizando una arquitectura multiagéntica.

No quiero un único agente que escriba todo el código y se revise superficialmente a sí mismo.

Crea un equipo con responsabilidades independientes.

Utiliza subagentes reales de Claude Code cuando estén disponibles.

Adapta el número de agentes a los recursos disponibles y evita lanzar tantos procesos que terminen perjudicando la coordinación.

## Agente 1 — PRODUCT MANAGER

Responsabilidades:

- Comprender el producto.
- Analizar los requisitos.
- Detectar ambigüedades.
- Definir funcionalidades.
- Priorizar el MVP.
- Crear historias de usuario.
- Definir criterios de aceptación.
- Mantener coherencia con la visión de Horbit.

## Agente 2 — SOFTWARE ARCHITECT

Responsabilidades:

- Definir arquitectura.
- Seleccionar tecnologías.
- Diseñar módulos.
- Diseñar base de datos.
- Definir contratos API.
- Identificar riesgos técnicos.
- Documentar decisiones arquitectónicas.

## Agente 3 — UX/UI DESIGNER

Responsabilidades:

- Definir identidad visual.
- Diseñar sistema de diseño.
- Diseñar flujos.
- Diseñar componentes.
- Revisar accesibilidad.
- Verificar consistencia visual.
- Evaluar experiencia de usuario.

## Agente 4 — BACKEND DEVELOPER

Responsabilidades:

- Implementar backend.
- Implementar autenticación.
- Diseñar modelos y relaciones.
- Implementar lógica de negocio.
- Implementar cálculos de tiempo.
- Implementar API.
- Garantizar seguridad y aislamiento de datos.

## Agente 5 — FRONTEND DEVELOPER

Responsabilidades:

- Implementar interfaz.
- Construir componentes reutilizables.
- Integrar APIs.
- Implementar formularios.
- Implementar dashboard.
- Implementar calendario.
- Implementar interacciones y estados.

## Agente 6 — QA ENGINEER

Responsabilidades:

- Diseñar estrategia de pruebas.
- Crear pruebas unitarias.
- Crear pruebas de integración.
- Crear pruebas E2E.
- Probar casos límite.
- Probar cálculos monetarios y temporales.
- Reportar errores.
- Verificar correcciones.

## Agente 7 — CODE REVIEWER

Responsabilidades:

- Revisar código de forma independiente.
- Detectar malas prácticas.
- Identificar duplicación.
- Evaluar mantenibilidad.
- Detectar problemas de arquitectura.
- Revisar seguridad.
- Rechazar implementaciones deficientes.

## Agente 8 — BLIND VALIDATOR

Este agente tiene una función especialmente importante.

Debe actuar como auditor independiente.

No debe confiar en las afirmaciones del agente desarrollador ni asumir que las funcionalidades están completas porque existen archivos o componentes.

Debe comprobar directamente:

- Que las funcionalidades existen.
- Que funcionan.
- Que las operaciones persisten.
- Que los cálculos son correctos.
- Que los datos se recuperan correctamente.
- Que las rutas están protegidas.
- Que no existen errores evidentes.
- Que los requisitos tienen evidencia de cumplimiento.

Debe utilizar los criterios de aceptación y ejecutar pruebas independientes.

Su trabajo es encontrar problemas que los demás agentes no hayan detectado.

## Agente 9 — SECURITY AUDITOR

Responsabilidades:

- Auditar autenticación.
- Auditar autorización.
- Revisar aislamiento entre usuarios.
- Revisar validación de entradas.
- Detectar vulnerabilidades comunes.
- Revisar manejo de secretos.
- Revisar operaciones destructivas.
- Evaluar exposición de información.

## Agente 10 — INTEGRATION COORDINATOR

Responsabilidades:

- Coordinar frontend y backend.
- Revisar contratos.
- Detectar incompatibilidades.
- Resolver conflictos.
- Verificar integración.
- Mantener coherencia entre módulos.

## Coordinación multiagente

No permitas que varios agentes modifiquen simultáneamente los mismos archivos sin coordinación.

Define propietarios de módulos.

Usa tareas paralelas cuando sean independientes.

Utiliza revisiones cruzadas.

El agente desarrollador no puede ser el único responsable de aprobar su trabajo.

El agente de validación debe tener capacidad para rechazar una implementación y solicitar correcciones.

Si un agente no está disponible, asume esa responsabilidad mediante el proceso principal sin fingir que ejecutaste un agente independiente.

---

# 14. PRUEBAS Y VALIDACIÓN

Quiero una estrategia de calidad rigurosa.

No basta con verificar que el servidor arranca.

Implementa pruebas para:

### Autenticación
- Registro.
- Login.
- Logout.
- Rutas protegidas.
- Acceso no autorizado.

### Empresas
- Crear.
- Editar.
- Consultar.
- Eliminar o archivar.
- Aislamiento de datos.

### Tareas
- Crear.
- Editar.
- Cambiar estado.
- Asociar empresa.
- Eliminar.
- Consultar registros.

### Tiempo
- Cálculo de minutos.
- Cálculo de horas.
- Cambio de día.
- Trabajos que cruzan medianoche.
- Registros incompletos.
- Cronómetro.
- Persistencia.
- Prevención de duplicaciones.

### Dinero
- Tarifas diferentes.
- Decimales.
- Redondeo.
- Importes por actividad.
- Totales mensuales.
- Tarifas históricas.

### Calendario
- Crear eventos.
- Editar eventos.
- Diferenciar planificación y trabajo real.
- Navegar entre períodos.
- Conversión de eventos planificados.

### PDF
- Generación.
- Datos correctos.
- Totales correctos.
- Paginación.
- Formato monetario.
- Exportación con muchos registros.

### Seguridad
- Acceso a información de otros usuarios.
- Manipulación de identificadores.
- Validación de permisos.
- Protección de endpoints.

Implementa también pruebas de regresión después de las correcciones.

Cuando existan errores, no los ocultes ni desactives pruebas para conseguir que la suite aparezca en verde.

---

# 15. REGLAS DE CALIDAD E INGENIERÍA

Estas reglas son obligatorias:

1. Código limpio y mantenible.
2. Tipado estricto cuando el lenguaje lo permita.
3. Validaciones tanto en frontend como backend.
4. Separación de responsabilidades.
5. Componentes reutilizables.
6. Manejo consistente de errores.
7. Seguridad desde el diseño.
8. Migraciones de base de datos versionadas.
9. Variables sensibles mediante entorno.
10. Nunca introducir credenciales reales en el repositorio.
11. Evitar dependencias innecesarias.
12. Evitar duplicar lógica.
13. No dejar funcionalidades principales simuladas.
14. No utilizar datos falsos en producción.
15. Documentar decisiones relevantes.
16. No sacrificar seguridad para acelerar el desarrollo.

Presta especial atención a las operaciones de tiempo y dinero. Son el corazón del producto y cualquier error puede provocar que el usuario cobre cantidades incorrectas.

---

# 16. AUTOMATIZACIÓN Y CONTINUIDAD

Quiero que trabajes siguiendo una secuencia continua.

No te detengas al completar una fase si puedes comenzar la siguiente.

Secuencia sugerida:

FASE 1 — Inspección del entorno y skills.

FASE 2 — Definición del producto y especificaciones.

FASE 3 — Arquitectura y modelo de datos.

FASE 4 — Diseño UX/UI y sistema visual.

FASE 5 — Configuración del proyecto.

FASE 6 — Backend y base de datos.

FASE 7 — Frontend.

FASE 8 — Integración.

FASE 9 — Pruebas automatizadas.

FASE 10 — Auditoría de seguridad.

FASE 11 — Validación independiente.

FASE 12 — Correcciones y regresión.

FASE 13 — Documentación y entrega.

Puedes modificar el orden cuando existan dependencias técnicas que lo justifiquen.

## Reglas de autonomía

- No esperes mi respuesta.
- No preguntes si deseas continuar.
- No detengas el proceso para mostrarme avances.
- No esperes aprobación de cada fase.
- No interrumpas el desarrollo por decisiones menores.
- Si necesitas elegir entre varias alternativas, evalúalas y selecciona la mejor.
- Si un comando falla, diagnostica el problema.
- Si una prueba falla, corrígela.
- Si una implementación no cumple la especificación, vuelve a trabajarla.
- Si se agotan los recursos, deja el estado del proyecto documentado para poder retomarlo.

No ejecutes comandos destructivos sobre archivos existentes sin verificar previamente qué contienen.

No sobrescribas configuraciones existentes de manera innecesaria.

No elimines trabajo previo que pueda ser importante.

---

# 17. CRITERIOS DE FINALIZACIÓN

El proyecto se considera terminado cuando:

- Existe una aplicación web funcional.
- Frontend y backend están separados.
- Existe autenticación funcional.
- Existe persistencia real de datos.
- Se pueden crear múltiples empresas.
- Se pueden crear y gestionar actividades.
- Los cálculos de tiempo funcionan.
- Los cálculos monetarios funcionan.
- Se pueden registrar horas manualmente.
- Existe un mecanismo de cronómetro funcional.
- Existe un calendario funcional.
- Se distinguen horas planificadas y reales.
- Existe un dashboard con información real.
- Se pueden consultar reportes.
- Se pueden exportar reportes PDF.
- La interfaz tiene una identidad visual consistente.
- Las pruebas principales pasan.
- Se ha realizado una auditoría independiente.
- Se han corregido los errores críticos encontrados.
- Existe documentación para ejecutar el proyecto.

Si no puedes completar todos los criterios, no simules que están completos. Indica claramente qué está terminado y qué falta.

---

# 18. DOCUMENTACIÓN FINAL

Al terminar, crea o actualiza:

README.md

Debe incluir:

- Descripción del producto.
- Tecnologías utilizadas.
- Arquitectura.
- Requisitos.
- Instalación.
- Configuración de variables de entorno.
- Configuración de base de datos.
- Migraciones.
- Comandos para ejecutar frontend.
- Comandos para ejecutar backend.
- Comandos para ejecutar pruebas.
- Estructura del proyecto.

Además, crea:

docs/PROJECT_STATUS.md

Debe contener:

- Funcionalidades implementadas.
- Funcionalidades pendientes.
- Pruebas ejecutadas.
- Resultados de pruebas.
- Problemas encontrados.
- Problemas corregidos.
- Limitaciones.
- Decisiones técnicas relevantes.
- Próximos pasos recomendados.

---

# 19. INSTRUCCIÓN FINAL

Quiero que pienses y trabajes como si Horbit fuera un producto SaaS que realmente va a salir al mercado.

No desarrolles únicamente para cumplir una lista de requisitos.

Desarrolla pensando en:

- Calidad de producto.
- Experiencia de usuario.
- Seguridad.
- Escalabilidad razonable.
- Mantenibilidad.
- Precisión financiera.
- Precisión temporal.
- Consistencia visual.
- Facilidad de uso.

Tienes libertad para agregar pequeñas mejoras funcionales cuando aporten valor real y no comprometan el alcance principal.

No agregues funcionalidades complejas que desvíen el desarrollo del objetivo central.

**Tu prioridad absoluta es entregar un MVP funcional, sólido, coherente, profesional y verificable de Horbit.**

Comienza ahora inspeccionando el entorno, localizando y ejecutando la skill `setup-web`, organizando el equipo multiagente y preparando las especificaciones.

Después continúa con la implementación sin esperar ninguna interacción conmigo.

TRABAJA HASTA COMPLETAR LA MISIÓN O HASTA ALCANZAR UNA LIMITACIÓN REAL DE RECURSOS.

No termines simplemente porque hayas producido un plan.

Construye HORBIT.

## BACKEND ARCHITECTURE — TECHNICAL CONSTRAINTS

The frontend setup must follow the installed `setup-web` skill, which provides the Astro + Tailwind CSS + TypeScript development foundation.

However, do not assume that Astro must also handle the entire backend.

Evaluate two backend alternatives:

1. FastAPI + Python + SQLAlchemy + Alembic + PostgreSQL.
2. NestJS + TypeScript + PostgreSQL + a suitable ORM.

Compare them based on maintainability, architecture, development complexity, testing, security, and long-term SaaS requirements.

Select the most appropriate backend and document the decision in `docs/decisions/architecture-decisions.md`.

Keep the project organized into separate `/frontend` and `/backend` directories.

The backend must own business logic, authentication, authorization, database access, time calculations, billing calculations, and PDF report generation.

The frontend must communicate with the backend through documented API contracts.

Do not duplicate business logic between frontend and backend.

Regardless of the selected backend, PostgreSQL must be used as the primary relational database.

Do not compromise the separation of responsibilities just to simplify initial development.
