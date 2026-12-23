# Spec — Configuración y perfil

**Estado:** En implementación · **Requisitos:** RF-H1…H5, RF-A7, L-09 · **Dependencias:** auth · **Dueño:** Backend (`/me`) + Frontend

## Comportamiento

- **Perfil**: nombre (1–120), documento (≤ 40, opcional; aparece en el PDF).
- **Facturación**: tarifa predeterminada (≥ 0) y moneda (COP por defecto; USD, EUR). Las empresas nuevas las heredan; las existentes no cambian.
- **Región**: zona horaria IANA (America/Bogota por defecto). Cambiarla no altera los instantes guardados, solo cómo se agrupan por día.
- **Visualización**: formato de hora (24 h / 12 h), inicio de semana (lunes/domingo), vista inicial del calendario.
- **Recordatorios** (F1-05): aviso de cronómetro encendido (activado, 2 h; de 30 min a 23 h en minutos enteros, o desactivado), campana (activada; se silencia aparte) y correo diario de bloques sin registrar (desactivado; hora inicial 18:00, en la zona del usuario). Los correos exigen el correo verificado: sin verificar se puede configurar todo, y la sección lo advierte. El comportamiento de cada aviso está en `time-tracking.spec.md` y `calendar.spec.md`.
- **Cuenta**: correo, fecha de creación, cambio de contraseña, cerrar sesión.
- **Tus datos** (L-09): «Descargar mis datos» genera un ZIP con un CSV por tabla (perfil, empresas, actividades, registros, planificados). Formato en `api-contracts.md`.
- **Zona de peligro** (L-09, Ley 1581 — derecho de supresión): «Eliminar cuenta» pide escribir el correo y la contraseña actual. Borra de forma irreversible la cuenta, sus sesiones, empresas, actividades, registros y bloques planificados en una sola transacción (cascadas de la base de datos), borra la cookie y lleva a `/`. Los fallos de contraseña cuentan en el mismo límite que el cambio de contraseña (10 en 15 min → 429).
- Formato numérico y monetario `es-CO` en toda la app.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-SET-01 | `PATCH /me` actualiza y persiste cada campo |
| AC-SET-02 | Zona horaria inválida, tarifa negativa o moneda no soportada → 422 |
| AC-SET-03 | Cambiar la tarifa del usuario no altera empresas existentes |
| AC-SET-04 | Cambiar la zona horaria cambia la agrupación por día del dashboard |
| AC-SET-05 | (E2E) Cambiar el nombre en Configuración se refleja en la barra lateral tras recargar |
| AC-SET-06 | `DELETE /me` con la contraseña correcta responde 204, borra la cookie y elimina la cuenta con sus sesiones, tokens, empresas, actividades, registros y bloques planificados; la sesión deja de autenticar y el correo ya no inicia sesión |
| AC-SET-07 | Contraseña incorrecta → 422 `invalid_current_password` en el campo `password`, sin borrar nada y contando como fallo; tras 10 fallos (compartidos con el cambio de contraseña) → 429 |
| AC-SET-08 | Eliminar una cuenta no toca los datos de otros usuarios |
| AC-SET-09 | `GET /me/export` devuelve `horbit-datos-AAAA-MM-DD.zip` con los cinco CSV en UTF-8 con BOM, encabezados en español, dinero con punto decimal, instantes en UTC y en la zona del usuario, y referencias por id y nombre |
| AC-SET-10 | La exportación solo contiene datos del usuario y nunca el hash de la contraseña ni tokens de sesión o de restablecimiento |
| AC-SET-11 | (E2E) «Descargar mis datos» en Configuración descarga el ZIP |
| AC-SET-12 | (E2E) Eliminar la cuenta desde Configuración termina sin sesión en `/` y el correo ya no puede iniciar sesión |
| AC-SET-13 | Cuando una cuenta, nueva o anterior a F1-05, no ha tocado sus recordatorios, entonces `GET /auth/me` los devuelve con el aviso de cronómetro activado a 120 minutos, la campana activada, el correo diario desactivado y las 18:00 como hora; `PATCH /me` guarda cada uno sin alterar las demás preferencias; un umbral menor de 30 o mayor de 1380 minutos, o una hora no válida → 422 `validation_error` |
| AC-SET-14 | (E2E) Cuando en Configuración → Recordatorios se cambia el umbral, se silencia la campana o se activa el correo diario con otra hora, entonces los valores siguen ahí tras recargar; con el correo sin verificar, la sección advierte que los correos no llegarán hasta confirmarlo |
