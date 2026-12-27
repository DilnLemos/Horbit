# Product

<!-- impeccable:product-schema 1 -->

> Contexto inferido del brief escrito por el usuario (`Tareas/Tarea.md`). El usuario pidió explícitamente trabajo autónomo sin preguntas, por lo que no hubo entrevista: cada dato marcado *(inferido)* sale de una deducción razonable del brief, no de una confirmación.

## Platform

web

## Stack

Fijado por el brief y la skill `setup-web`: Astro (salida estática) + React + TypeScript + Tailwind CSS v4 + GSAP en `/frontend`; FastAPI + PostgreSQL en `/backend`. Ver `docs/decisions/architecture-decisions.md`.

## Users

Profesionales independientes que cobran por hora a una o varias empresas a la vez: freelancers, contratistas, diseñadores, editores de video, desarrolladores y consultores. Mercado inicial: Colombia. Hoy llevan una hoja de cálculo por cliente y a fin de mes calculan a mano cuánto cobrar. Usan la herramienta a diario en escritorio mientras trabajan *(inferido)*, y en el móvil para consultar o arrancar el cronómetro *(inferido)*.

## Product Purpose

Centralizar el registro del trabajo por empresa (actividades, horarios, tarifas), calcular duraciones e importes sin errores y producir un PDF de soporte para la cuenta de cobro. Éxito: el usuario sabe exactamente cuánto cobrar a cada empresa al cierre del mes, sin hojas de cálculo.

## Positioning

"Every hour has value." Separación estricta entre lo **planificado** y lo **trabajado**, tarifas congeladas por registro (el historial no cambia solo) y cálculo exacto al peso con una política de redondeo pública. No es pasarela de pagos ni facturación electrónica.

## Operating Context

- Cronómetro que se inicia/detiene a lo largo de la jornada; registros manuales de horas olvidadas.
- Calendario semanal para planificar bloques de trabajo.
- Cierre de mes: reporte por empresa → PDF adjunto a la cuenta de cobro que se envía al cliente.
- Moneda COP, formato numérico `es-CO`, zona `America/Bogota`, idioma español.

## Capabilities and Constraints

Autenticación, empresas, actividades con estados (Pendiente, En curso, En aprobación, Entregada, Cancelada), registros de tiempo, cronómetro persistente, calendario mes/semana/día, dashboard con datos reales, reportes y PDF, configuración. El PDF nunca se presenta como factura electrónica ni documento tributario.

## Brand Commitments

- Nombre: **Horbit**. Lema: **"Every hour has value."**
- Identidad ligada al espacio, planetas, órbitas, satélites, movimiento, tiempo y precisión; se permite un planeta ficticio con anillo o satélite orbitando.
- Estética moderna, tecnológica, minimalista y profesional, con la calidad de herramientas como Linear, Raycast, Vercel o Notion **sin copiar** sus interfaces ni identidades. Debe sentirse un SaaS real, no una plantilla.
- Animaciones sutiles y funcionales; tema claro/oscuro a elección del equipo.

## Evidence on Hand

No hay clientes, testimonios, métricas, precios ni capturas reales. No se deben inventar testimonios, logos de clientes, cifras de usuarios ni planes de precios.

## Product Principles

1. Precisión antes que adornos: el tiempo y el dinero son el corazón del producto.
2. Lo planificado nunca se cobra.
3. El historial no cambia solo.
4. Las acciones frecuentes (cronómetro, registrar horas) a un clic desde cualquier pantalla.
5. Datos reales o nada: estados vacíos que invitan a empezar.

## Accessibility & Inclusion

WCAG 2.2 AA: contraste, foco visible, uso completo por teclado, etiquetas en formularios y respeto de `prefers-reduced-motion` (exigido en el brief y en CLAUDE.md). Legibilidad por encima de la estética.
