# Spec — Configuración y perfil

**Estado:** En implementación · **Requisitos:** RF-H1…H5, RF-A7 · **Dependencias:** auth · **Dueño:** Backend (`/me`) + Frontend

## Comportamiento

- **Perfil**: nombre (1–120), documento (≤ 40, opcional; aparece en el PDF).
- **Facturación**: tarifa predeterminada (≥ 0) y moneda (COP por defecto; USD, EUR). Las empresas nuevas las heredan; las existentes no cambian.
- **Región**: zona horaria IANA (America/Bogota por defecto). Cambiarla no altera los instantes guardados, solo cómo se agrupan por día.
- **Visualización**: formato de hora (24 h / 12 h), inicio de semana (lunes/domingo), vista inicial del calendario.
- **Cuenta**: correo, fecha de creación, cambio de contraseña, cerrar sesión.
- Formato numérico y monetario `es-CO` en toda la app.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-SET-01 | `PATCH /me` actualiza y persiste cada campo |
| AC-SET-02 | Zona horaria inválida, tarifa negativa o moneda no soportada → 422 |
| AC-SET-03 | Cambiar la tarifa del usuario no altera empresas existentes |
| AC-SET-04 | Cambiar la zona horaria cambia la agrupación por día del dashboard |
| AC-SET-05 | (E2E) Cambiar el nombre en Configuración se refleja en la barra lateral tras recargar |
