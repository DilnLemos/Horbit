# Horbit — Visión de producto

> **Every hour has value.** Registrar el trabajo, organizar el tiempo y conocer exactamente cuánto cobrar.

## Problema

Un profesional independiente que trabaja para varias empresas a la vez lleva hoy una hoja de cálculo por cliente: anota fecha, hora de inicio, hora de fin, calcula a mano la duración, multiplica por la tarifa, suma por empresa y, a fin de mes, arma la cuenta de cobro. El proceso es lento, propenso a errores (medianoche, minutos sueltos, tarifas que cambian) y no da visibilidad de cuánto se lleva ganado.

## Solución

Horbit centraliza en un solo lugar:

1. **Empresas** como espacios de trabajo independientes, cada una con su tarifa por hora.
2. **Actividades (tareas)** con estado, tarifa propia opcional y notas.
3. **Registros de tiempo** manuales o por **cronómetro**, que son la única fuente de horas facturables.
4. **Calendario** que separa visualmente lo *planificado* de lo *trabajado*.
5. **Dashboard** con horas e ingresos reales del período.
6. **Reportes** por empresa y período, exportables como **PDF de soporte de cuenta de cobro**.

## Público objetivo

Freelancers, contratistas, diseñadores, editores de video, desarrolladores y consultores que cobran por hora a una o varias empresas. Mercado inicial: Colombia (COP, zona horaria `America/Bogota`, formato numérico `es-CO`).

## Alcance (MVP)

| Dentro | Fuera |
|---|---|
| Cuentas de usuario aisladas | Pasarela de pagos |
| Empresas, actividades, registros de tiempo | Facturación electrónica DIAN |
| Cronómetro persistente en servidor | Equipos / multiusuario por empresa |
| Calendario planificado vs. real | Integraciones con calendarios externos |
| Dashboard con datos reales | Apps móviles nativas |
| Reporte y PDF de cuenta de cobro | Conversión entre monedas |

El PDF es un **soporte** para preparar una cuenta de cobro; no es una factura electrónica ni un documento tributario oficial, y lo dice explícitamente.

## Principios de producto

1. **Precisión antes que adornos.** El tiempo y el dinero son el corazón del producto: segundos exactos, dinero en decimales exactos, una política de redondeo pública.
2. **Lo planificado nunca se cobra.** Solo los registros de tiempo reales y facturables suman horas e importes.
3. **El historial no cambia solo.** Cada registro guarda la tarifa con la que se calculó; cambiar la tarifa de la empresa no reescribe el pasado.
4. **Pocos pasos para lo frecuente.** Iniciar/detener el cronómetro y registrar horas debe estar a un clic desde cualquier pantalla.
5. **Datos reales o nada.** Sin números ficticios: los estados vacíos invitan a empezar.

## Métricas de éxito del MVP

- Un usuario nuevo crea su primera empresa y registra su primera hora en menos de 2 minutos.
- El total del PDF coincide al peso con la suma de sus filas.
- Cero fugas de datos entre usuarios (verificado por pruebas de aislamiento).
