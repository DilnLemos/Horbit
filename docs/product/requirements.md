# Requisitos

Prioridad: **M** = MVP obligatorio · **S** = deseable en MVP · **C** = posterior.
Cada requisito se detalla en su especificación (`docs/specifications/`) y se verifica con los criterios de `acceptance-criteria.md`.

## Funcionales

### A. Autenticación y cuentas — `auth.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-A1 | Registro con nombre, correo y contraseña | M |
| RF-A2 | Inicio y cierre de sesión | M |
| RF-A3 | Sesión persistente (cookie HttpOnly, 30 días) | M |
| RF-A4 | Rutas de la app y endpoints protegidos | M |
| RF-A5 | Contraseñas con hash Argon2id, nunca en texto plano | M |
| RF-A6 | Recuperación de contraseña por correo con token de un solo uso | M |
| RF-A7 | Perfil (nombre, documento) y cambio de contraseña | M |
| RF-A8 | Aislamiento total de datos entre usuarios | M |

### B. Empresas — `companies.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-B1 | Crear, consultar, editar empresas | M |
| RF-B2 | Archivar / reactivar empresas | M |
| RF-B3 | Eliminar con confirmación explícita | M |
| RF-B4 | Tarifa por hora y moneda predeterminadas por empresa | M |
| RF-B5 | Ver actividades, registros y resumen económico de la empresa | M |
| RF-B6 | Color identificador por empresa (calendario y gráficos) | M |

### C. Actividades — `tasks.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-C1 | Crear, editar, consultar y eliminar actividades | M |
| RF-C2 | Estados: Pendiente, En curso, En aprobación, Entregada, Cancelada | M |
| RF-C3 | Cambio de estado rápido desde la interfaz | M |
| RF-C4 | Tarifa propia opcional; si no, hereda la de la empresa | M |
| RF-C5 | Duración e importe totales = suma de sus registros facturables | M |

### D. Registro de tiempo — `time-tracking.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-D1 | Registro manual con fecha/hora de inicio y fin | M |
| RF-D2 | Cronómetro: iniciar, detener, corregir | M |
| RF-D3 | Máximo un cronómetro activo por usuario | M |
| RF-D4 | Cronómetro resistente a recargas y cierres de pestaña | M |
| RF-D5 | Cálculo exacto de duración (segundos) e importe (decimal) | M |
| RF-D6 | Soporte para trabajos que cruzan la medianoche | M |
| RF-D7 | Prohibir registros inválidos (fin ≤ inicio, futuro, > 24 h, solapados) | M |
| RF-D8 | Tarifa congelada por registro (sin cambios retroactivos) | M |

### E. Calendario — `calendar.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-E1 | Vistas mes, semana y día con navegación | M |
| RF-E2 | Bloques de tiempo coloreados por empresa | M |
| RF-E3 | Eventos planificados distinguibles de registros reales | M |
| RF-E4 | Crear/editar/eliminar eventos planificados | M |
| RF-E5 | Convertir un evento planificado en registro real o cronómetro | M |
| RF-E6 | Abrir la actividad desde el calendario | M |

### F. Dashboard — `dashboard.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-F1 | Horas hoy / semana / mes | M |
| RF-F2 | Ingresos del período | M |
| RF-F3 | Conteo de actividades por estado | M |
| RF-F4 | Próximos eventos planificados | M |
| RF-F5 | Gráficos: horas por día, distribución e ingresos por empresa | M |
| RF-F6 | Selector de período | M |

### G. Reportes y PDF — `reports.spec.md`, `pdf-export.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-G1 | Reporte por empresa y período (mes o rango) | M |
| RF-G2 | Detalle por registro y resumen por actividad | M |
| RF-G3 | Solo registros reales, facturables, terminados y de actividades no canceladas | M |
| RF-G4 | Botón **Exportar cuenta de cobro PDF** con paginación y totales coherentes | M |

### H. Configuración — `settings.spec.md`
| ID | Requisito | Prio |
|---|---|---|
| RF-H1 | Editar nombre y documento | M |
| RF-H2 | Tarifa y moneda predeterminadas (COP por defecto) | M |
| RF-H3 | Zona horaria (America/Bogota por defecto) | M |
| RF-H4 | Preferencias de visualización (formato de hora, inicio de semana, vista de calendario) | M |
| RF-H5 | Información de la cuenta | M |

## No funcionales

| ID | Requisito |
|---|---|
| RNF-1 | Separación estricta `/frontend` y `/backend`; la lógica de negocio vive solo en el backend |
| RNF-2 | PostgreSQL como base de datos; migraciones versionadas con Alembic |
| RNF-3 | Validación en frontend **y** backend |
| RNF-4 | Dinero con `Decimal`/`NUMERIC`, nunca `float` |
| RNF-5 | Instantes en UTC (`timestamptz`); límites de día calculados en la zona del usuario |
| RNF-6 | Accesibilidad WCAG 2.2 AA en contraste, foco visible, teclado y `prefers-reduced-motion` |
| RNF-7 | Responsive desde 360 px |
| RNF-8 | Secretos solo por variables de entorno; nada sensible en el repositorio |
| RNF-9 | Ejecutable 100 % en local sin servicios de pago |
| RNF-10 | Pruebas automatizadas de backend (unitarias + integración) y E2E de los flujos principales |

## Ambigüedades detectadas y cómo se resolvieron

| Ambigüedad | Decisión |
|---|---|
| ¿Estado de ejecución y de entrega separados? | Un único ciclo de vida con 5 estados; `Entregada` registra `delivered_at`. Ver ADR-008 |
| ¿A qué día pertenece un registro que cruza la medianoche? | Al día en que **inició**, en la zona del usuario. Ver ADR-007 |
| ¿Redondeo de importes? | Por registro, a la unidad mínima de la moneda (COP = 0 decimales), `ROUND_HALF_UP`; los totales suman importes ya redondeados. Ver ADR-006 |
| ¿Registros solapados? | Prohibidos por usuario (restricción de exclusión en PostgreSQL) para no contar dos veces el tiempo. Ver ADR-009 |
| ¿Recuperación de contraseña sin proveedor de correo? | SMTP configurable; en local se usa Mailpit (Docker). Ver ADR-010 |
| ¿Monedas múltiples? | COP, USD y EUR; sin conversión. Los totales del dashboard se agrupan por moneda |
