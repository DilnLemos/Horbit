# Spec — Dashboard

**Estado:** En implementación · **Requisitos:** RF-F1…F6 · **Dependencias:** time-tracking, tasks, planning · **Dueño:** Backend (agregación) + Frontend

## Comportamiento

- KPIs fijos: horas de **hoy**, **esta semana** (según inicio de semana del usuario) y **este mes**, en su zona horaria. Solo registros terminados y facturables de tareas no canceladas, atribuidos por inicio.
- Selector de período (Esta semana, Este mes, Mes anterior, Últimos 30 días, Personalizado) que gobierna: ingresos del período (agrupados por moneda), horas por día (barras), distribución del tiempo e ingresos por empresa.
- Conteo de actividades por estado (global).
- Próximos 5 eventos planificados desde ahora.
- Cronómetro activo, si existe.
- Estados vacíos: sin empresas → "Crea tu primera empresa"; sin registros en el período → invitación a registrar tiempo. Nunca datos ficticios.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-DASH-01 | Los KPIs coinciden con la suma de registros sembrados en la prueba (hoy, semana, mes) |
| AC-DASH-02 | Los ingresos del período coinciden con el total del reporte de cada empresa en ese período |
| AC-DASH-03 | Eventos planificados, registros en curso, no facturables y de tareas canceladas no suman |
| AC-DASH-04 | `daily` tiene una entrada por día del período, incluidos los días en cero |
| AC-DASH-05 | Período > 366 días o `from > to` → 422 |
| AC-DASH-06 | Usuario sin datos recibe ceros y listas vacías (no error) |
