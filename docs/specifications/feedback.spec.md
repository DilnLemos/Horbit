# Spec — Reportes de errores y sugerencias

**Estado:** Implementada (F1-10), sin publicar en producción · **Requisitos:** F1-10 · **Dependencias:** auth, notifications · **Dueño:** Backend + Frontend

## Comportamiento

- **Quién y dónde:** cualquier persona con sesión, desde el menú de la app, sin salir de la pantalla en la que está.
- **Qué escribe:** el tipo (error o sugerencia) y un mensaje de 1 a 2000 caracteres.
- **A dónde llega:** a `horbitdigital.info@gmail.com`, el único correo de contacto de Horbit, publicado en la política, los términos y el aviso de cuenta suspendida. Responder ese correo le escribe a la persona. Dentro de la app no hay respuestas ni estado del reporte.
- **Qué se agrega solo:** nombre y correo de la cuenta, la sección de la app desde la que se abrió el formulario (sin los filtros ni identificadores de la dirección), el identificador del navegador y la fecha y hora. El formulario lo dice antes de enviar.
- **Qué no se agrega nunca:** empresas, actividades, notas, horas, tarifas, importes ni documento. Solo llegan si la persona los escribe, y el formulario pide no hacerlo.
- **Dónde queda:** solo en el correo. Horbit no guarda el reporte en su base ni en los registros del servidor, y nunca lo publica (el repositorio es público).
- **Límite:** 10 envíos por cuenta cada 24 horas, y 50 entre todas las cuentas. Cuenta todo mensaje válido que se intenta enviar, aunque el correo falle.
- **Si el correo no sale:** la persona ve el error y conserva lo escrito para reintentar. Nunca se confirma un envío que el servidor de correo no aceptó.

## Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-FEED-01 | (E2E) Cuando una persona con sesión abre «Reportar o sugerir» desde el menú, a 375, 768 o 1280 px, elige error o sugerencia, escribe un mensaje y lo envía, entonces ve la confirmación y sigue en la misma pantalla, con los mismos filtros |
| AC-FEED-02 | Cuando se envía un reporte válido, entonces la API responde 204 y sale un solo correo a `horbitdigital.info@gmail.com`, con respuesta dirigida al correo de la cuenta, que contiene el tipo, el mensaje, el nombre, el correo, la sección, el navegador y la fecha y hora, y ningún otro dato de la cuenta ni de sus registros; el asunto no incluye texto escrito por la persona; y los términos, la política de privacidad y el aviso de cuenta suspendida publican esa misma dirección de contacto |
| AC-FEED-03 | (E2E) Cuando se abre el formulario, entonces, antes de enviar, enumera los datos que se agregan solos (nombre, correo, sección, navegador, y fecha y hora) y pide no escribir datos de clientes, importes ni contraseñas; la sección enviada no lleva los filtros ni los identificadores de la dirección |
| AC-FEED-04 | Cuando no hay sesión, entonces 401 `not_authenticated`; cuando el mensaje está vacío, solo tiene espacios o pasa de 2000 caracteres, el tipo no existe o la sección no es de la app, entonces 422 `validation_error` en ese campo; cuando la cuenta ya hizo 10 envíos en 24 horas, o entre todas las cuentas ya se hicieron 50, entonces 429 `rate_limited`; en ningún caso sale un correo, y el límite de una cuenta no afecta a otra |
| AC-FEED-05 | Cuando el servidor de correo falla o no está configurado en producción, entonces la API responde 503 `feedback_not_sent`, el formulario sigue abierto con el tipo y el mensaje intactos y permite reintentar; lo mismo ocurre sin conexión; el registro del servidor no contiene el mensaje ni el correo de la persona |
| AC-FEED-06 | (E2E) Cuando se usa solo el teclado, entonces se puede abrir, completar, enviar y cerrar el formulario, y al cerrarlo el foco vuelve a la app; a 375 px no hay desplazamiento horizontal y axe no encuentra fallos WCAG 2.2 AA |
