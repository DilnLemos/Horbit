/**
 * Lógica pura del panel de administración: lectura de la URL, guardas de las acciones, forma del
 * gráfico de altas y textos derivados de los metadatos. Sin React: se prueba en rules.test.ts.
 */
import type { AdminUserFilters, AuditFilters } from '../../api/admin';
import {
  AUDIT_ACTIONS,
  type AdminUser,
  type AdminUserSort,
  type AdminUserStatus,
  type AuditAction,
  type AuditEntry,
  type Role,
  type SortOrder,
} from '../../api/types';
import { formatDate, formatDayMonth, formatDuration, plural } from '../../lib/format';
import { addDays, localDate, type DateStr } from '../../lib/zoned';

export const PAGE_SIZE = 25;

/* ── Parámetros de la URL (enlaces compartibles; «atrás» funciona) ── */

const STATUSES: AdminUserStatus[] = ['all', 'active', 'suspended'];
const ROLES: Role[] = ['user', 'admin'];
const SORTS: AdminUserSort[] = ['created_at', 'last_seen_at', 'email'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

/** Página ≥ 1; cualquier otra cosa en la URL vuelve a la primera. */
export function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : 1;
}

export function isUuid(value: string | null | undefined): value is string {
  return !!value && UUID.test(value);
}

export interface UsersParams extends Required<Pick<AdminUserFilters, 'status' | 'sort' | 'order' | 'page'>> {
  q: string;
  role?: Role;
}

/** Valores por defecto del backend: orden por alta, descendente. */
export function defaultOrder(sort: AdminUserSort): SortOrder {
  return sort === 'email' ? 'asc' : 'desc';
}

export function parseUsersParams(params: URLSearchParams): UsersParams {
  const sort = pick(params.get('sort'), SORTS) ?? 'created_at';
  return {
    q: (params.get('q') ?? '').slice(0, 100),
    status: pick(params.get('status'), STATUSES) ?? 'all',
    role: pick(params.get('role'), ROLES),
    sort,
    order: pick(params.get('order'), ['asc', 'desc'] as const) ?? defaultOrder(sort),
    page: parsePage(params.get('page')),
  };
}

/** Filtros para la API: sin los valores por defecto, para que la clave de caché sea estable. */
export function usersQuery(p: UsersParams): AdminUserFilters {
  return {
    q: p.q.trim() || undefined,
    status: p.status === 'all' ? undefined : p.status,
    role: p.role,
    sort: p.sort,
    order: p.order,
    page: p.page,
    page_size: PAGE_SIZE,
  };
}

/** Clic en la cabecera: la misma columna alterna asc/desc; otra empieza por su orden natural. */
export function nextSort(current: { sort: AdminUserSort; order: SortOrder }, column: AdminUserSort) {
  if (current.sort === column) return { sort: column, order: current.order === 'asc' ? 'desc' : 'asc' } as const;
  return { sort: column, order: defaultOrder(column) } as const;
}

export interface AuditParams {
  action?: AuditAction;
  actor?: string;
  target?: string;
  page: number;
}

export function parseAuditParams(params: URLSearchParams): AuditParams {
  const actor = params.get('actor');
  const target = params.get('target');
  return {
    action: pick(params.get('action'), AUDIT_ACTIONS),
    actor: isUuid(actor) ? actor : undefined,
    target: isUuid(target) ? target : undefined,
    page: parsePage(params.get('page')),
  };
}

export function auditQuery(p: AuditParams): AuditFilters {
  return { action: p.action, actor_id: p.actor, target_user_id: p.target, page: p.page, page_size: PAGE_SIZE };
}

export function pageCount(total: number, pageSize = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/* ── Acciones de la ficha y sus guardas (el backend las aplica igual: 409) ── */

export type ActionKey = 'reactivate' | 'password_reset' | 'revoke_sessions' | 'role' | 'suspend';

export interface AccountAction {
  key: ActionKey;
  title: string;
  description: string;
  button: string;
  /** `primary`: botón de tinta (Reactivar); `danger`: solo Suspender. */
  tone: 'normal' | 'primary' | 'danger';
  /** Motivo visible por el que no se puede (null = disponible). */
  blocked: string | null;
}

function sessionsPhrase(n: number): string {
  return n === 1 ? 'su sesión abierta' : `sus ${n} sesiones abiertas`;
}

/**
 * Qué acciones ofrece la ficha y cuáles quedan bloqueadas, con el motivo escrito. Reglas
 * (admin.spec.md, AC-ADM-04): nadie actúa sobre sí mismo salvo pedirse un enlace; un admin no se
 * suspende (quitarle el rol primero); una cuenta suspendida no recibe enlaces ni cambia de rol y
 * su acción principal pasa a ser Reactivar.
 */
export function accountActions(viewerId: string, target: AdminUser): AccountAction[] {
  const self = viewerId === target.id;
  const suspended = target.suspended_at !== null;
  const isAdmin = target.role === 'admin';
  const sessions = target.active_sessions;

  const reset: AccountAction = {
    key: 'password_reset',
    title: 'Enviar enlace de contraseña',
    description: self
      ? 'Te llega un correo para elegir una contraseña nueva.'
      : 'Le llega un correo para elegir una contraseña nueva. Tú no verás el enlace.',
    button: 'Enviar enlace',
    tone: 'normal',
    blocked: suspended ? 'No se envían enlaces a una cuenta suspendida. Reactívala primero.' : null,
  };

  const revoke: AccountAction = {
    key: 'revoke_sessions',
    title: 'Cerrar sesiones',
    description:
      self || sessions === 0
        ? self
          ? 'Cierra todas las sesiones abiertas.'
          : 'Cierra todas sus sesiones abiertas.'
        : sessions === 1
          ? 'Cierra su sesión abierta. Tendrá que volver a entrar.'
          : `Cierra ${sessionsPhrase(sessions)}. Tendrá que volver a entrar en cada dispositivo.`,
    button: 'Cerrar sesiones',
    tone: 'normal',
    blocked: self
      ? 'No puedes cerrar tus propias sesiones desde aquí. Usa «Cerrar sesión» junto a tu nombre.'
      : sessions === 0
        ? 'No tiene sesiones abiertas.'
        : null,
  };

  const role: AccountAction = {
    key: 'role',
    title: 'Cambiar rol',
    description: self
      ? 'Hoy eres Admin.'
      : isAdmin
        ? 'Hoy es Admin. Como Usuario dejará de ver este panel.'
        : suspended
          ? 'Hoy es Usuario.'
          : 'Hoy es Usuario. Como Admin vería este panel y podría actuar sobre otras cuentas.',
    button: isAdmin ? 'Quitar admin' : 'Hacer admin',
    tone: 'normal',
    blocked: self
      ? 'No puedes cambiar tu propio rol.'
      : suspended
        ? 'No se puede cambiar el rol de una cuenta suspendida. Reactívala primero.'
        : null,
  };

  if (suspended) {
    const reactivate: AccountAction = {
      key: 'reactivate',
      title: 'Reactivar cuenta',
      description: 'Vuelve a poder entrar con su contraseña de siempre. Queda registrado en Auditoría.',
      button: 'Reactivar cuenta',
      tone: 'primary',
      blocked: null,
    };
    return [reactivate, reset, revoke, role];
  }

  const suspend: AccountAction = {
    key: 'suspend',
    title: 'Suspender cuenta',
    description: self
      ? 'Bloquea el acceso y cierra todas las sesiones.'
      : isAdmin || sessions === 0
        ? isAdmin
          ? 'Bloquea el acceso y cierra todas sus sesiones.'
          : 'Bloquea el acceso. Sus datos se conservan y puedes reactivarla.'
        : `Bloquea el acceso y cierra ${sessions === 1 ? 'su sesión' : `sus ${sessions} sesiones`}. Sus datos se conservan y puedes reactivarla.`,
    button: 'Suspender cuenta',
    tone: 'danger',
    blocked: self
      ? 'No puedes suspender tu propia cuenta.'
      : isAdmin
        ? 'Una cuenta Admin no se puede suspender. Quítale el rol primero.'
        : null,
  };
  return [reset, revoke, role, suspend];
}

/* ── Gráfico de altas ── */

export interface SignupBar {
  date: DateStr;
  count: number;
  /** Etiqueta del eje (cada 7 días desde el primero; «Hoy» en el último). */
  label: string | null;
  isToday: boolean;
  /** Alto relativo al máximo del eje, 0–1. */
  ratio: number;
}

export interface SignupChart {
  bars: SignupBar[];
  total: number;
  /** Marcas del eje Y, de abajo arriba: [0, mitad, tope]. */
  ticks: number[];
}

/** Tope «redondo» del eje: el doble de un paso 1-2-5 × 10ⁿ que cubre la mitad del máximo. */
function niceTop(max: number): number {
  const half = Math.max(max, 1) / 2;
  const magnitude = 10 ** Math.floor(Math.log10(half));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= half) ?? 10 * magnitude;
  return Math.max(2, step * 2);
}

/** Da forma a `signups_last_30d` (30 días con ceros, del más antiguo a hoy). */
export function signupChart(days: { date: string; count: number }[]): SignupChart {
  const top = niceTop(Math.max(0, ...days.map((d) => d.count)));
  const last = days.length - 1;
  return {
    total: days.reduce((sum, d) => sum + d.count, 0),
    ticks: [0, top / 2, top],
    bars: days.map((d, i) => ({
      date: d.date,
      count: d.count,
      isToday: i === last,
      // Sin etiqueta semanal pegada a «Hoy»: se montarían.
      label: i === last ? 'Hoy' : i % 7 === 0 && last - i > 4 ? formatDayMonth(d.date) : null,
      ratio: d.count / top,
    })),
  };
}

/* ── Textos derivados de los metadatos ── */

const numberFormat = new Intl.NumberFormat('es-CO');

/** Cifras en es-CO: «9.364». */
export function formatCount(n: number): string {
  return numberFormat.format(n);
}

/** Total del resumen: horas enteras agrupadas, «4.812 h». */
export function formatHoursTotal(hours: number): string {
  return `${formatCount(Math.round(hours))} h`;
}

/** Horas de una cuenta: «312 h 30 min»; sin horas, «0 h». */
export function formatHours(hours: number): string {
  const seconds = Math.round(hours * 3600);
  return seconds < 60 ? '0 h' : formatDuration(seconds);
}

/** «24 %» de un total (sin decimales); sin cuentas, null. */
export function percentOf(part: number, total: number): string | null {
  return total > 0 ? `${Math.round((part / total) * 100)} %` : null;
}

export function roleLabel(role: unknown): string {
  return role === 'admin' ? 'Admin' : role === 'user' ? 'Usuario' : String(role);
}

/**
 * Actividad relativa: «Hace 20 min», «Hace 3 h», «Ayer», «Hace 12 días» y, pasado un mes, la
 * fecha. Los días se cuentan en la zona horaria de quien mira.
 */
export function relativeTime(instant: string, timeZone: string, now: Date = new Date()): string {
  const ms = now.getTime() - Date.parse(instant);
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return 'Hace un momento';
  if (minutes < 60) return `Hace ${minutes} min`;
  if (minutes < 24 * 60) return `Hace ${Math.floor(minutes / 60)} h`;
  const today = localDate(now, timeZone);
  const day = localDate(instant, timeZone);
  if (addDays(day, 1) === today) return 'Ayer';
  let days = 0;
  for (let d = day; d < today && days <= 31; d = addDays(d, 1)) days++;
  return days <= 30 ? `Hace ${days} días` : formatDate(day);
}

export function lastActivityText(user: Pick<AdminUser, 'last_seen_at'>, timeZone: string, now?: Date): string {
  return user.last_seen_at ? relativeTime(user.last_seen_at, timeZone, now) : 'Sin registro';
}

/** «Chrome en Windows» a partir del user agent guardado (solo metadato de la sesión). */
export function describeUserAgent(ua: string | null): { label: string; mobile: boolean } {
  if (!ua) return { label: 'Dispositivo desconocido', mobile: false };
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /CrOS/.test(ua)
              ? 'ChromeOS'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /Firefox\/|FxiOS/.test(ua)
        ? 'Firefox'
        : /Chrome\/|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : null;
  const mobile = /Mobile|iPhone|Android/.test(ua) && !/iPad/.test(ua);
  if (browser && os) return { label: `${browser} en ${os}`, mobile };
  return { label: browser ?? os ?? 'Navegador desconocido', mobile };
}

export const ACTION_LABELS: Record<AuditAction, string> = {
  suspend: 'Suspensión',
  reactivate: 'Reactivación',
  revoke_sessions: 'Cierre de sesiones',
  password_reset: 'Enlace de contraseña',
  role_change: 'Cambio de rol',
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action as AuditAction] ?? action;
}

function sessionsClosed(n: unknown): string | null {
  return typeof n === 'number' ? (n === 1 ? '1 sesión cerrada' : `${n} sesiones cerradas`) : null;
}

/**
 * Detalle de una entrada de la bitácora, solo con lo que trae `details` (motivo, sesiones
 * cerradas, rol anterior y nuevo). `long` añade la aclaración del enlace para las listas.
 */
export function auditDetail(entry: Pick<AuditEntry, 'action' | 'details'>, long = false): string | null {
  const d = entry.details;
  switch (entry.action) {
    case 'suspend': {
      const reason = typeof d.reason === 'string' ? `Motivo: «${d.reason}»` : null;
      const closed = long && typeof d.sessions_revoked === 'number' && d.sessions_revoked > 0;
      return [reason, closed ? sessionsClosed(d.sessions_revoked) : null].filter(Boolean).join(' · ') || null;
    }
    case 'revoke_sessions':
      return sessionsClosed(d.sessions_revoked);
    case 'password_reset':
      return long ? 'Correo enviado. El enlace no se muestra.' : 'Correo enviado';
    case 'role_change':
      return d.from && d.to ? `${roleLabel(d.from)} → ${roleLabel(d.to)}` : null;
    default:
      return null;
  }
}

/** La última suspensión registrada en el historial de la ficha (para el aviso de cuenta suspendida). */
export function latestSuspension(audit: AuditEntry[]): AuditEntry | undefined {
  return audit.find((e) => e.action === 'suspend');
}

/** Resumen de uso para las tarjetas móviles: «3 empresas · 18 tareas · 246 registros · 312 h 30 min». */
export function usageSummary(u: AdminUser): string {
  if (u.companies_count === 0 && u.time_entries_count === 0) return 'Sin empresas ni registros todavía';
  return [
    plural(u.companies_count, 'empresa', 'empresas'),
    plural(u.tasks_count, 'tarea', 'tareas'),
    plural(u.time_entries_count, 'registro', 'registros'),
    formatHours(u.hours_tracked),
  ].join(' · ');
}
