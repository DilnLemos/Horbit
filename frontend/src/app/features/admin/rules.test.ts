import { describe, expect, it } from 'vitest';

import type { AdminUser, AuditEntry } from '../../api/types';
import { addDays } from '../../lib/zoned';
import { reasonError } from './ActionDialogs';
import {
  accountActions,
  auditDetail,
  auditQuery,
  describeUserAgent,
  formatCount,
  formatHours,
  formatHoursTotal,
  nextSort,
  pageCount,
  parseAuditParams,
  parsePage,
  parseUsersParams,
  percentOf,
  relativeTime,
  signupChart,
  usageSummary,
  usersQuery,
} from './rules';

const TZ = 'America/Bogota';
const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';

function user(patch: Partial<AdminUser> = {}): AdminUser {
  return {
    id: OTHER,
    email: 'camila@example.co',
    full_name: 'Camila Restrepo',
    role: 'user',
    created_at: '2026-11-03T15:22:00Z',
    last_seen_at: '2026-12-09T17:41:00Z',
    suspended_at: null,
    terms_version: '2026-11',
    terms_accepted_at: '2026-11-03T15:22:00Z',
    companies_count: 3,
    tasks_count: 18,
    time_entries_count: 246,
    hours_tracked: 312.5,
    active_sessions: 2,
    ...patch,
  };
}

const byKey = (actions: ReturnType<typeof accountActions>) => Object.fromEntries(actions.map((a) => [a.key, a]));

describe('accountActions (guardas de la ficha)', () => {
  it('una cuenta normal: todo disponible, Suspender en peligro al final', () => {
    const actions = accountActions(ME, user());
    expect(actions.map((a) => a.key)).toEqual(['password_reset', 'revoke_sessions', 'role', 'suspend']);
    expect(actions.every((a) => a.blocked === null)).toBe(true);
    expect(byKey(actions).suspend.tone).toBe('danger');
    expect(byKey(actions).role.button).toBe('Hacer admin');
    expect(byKey(actions).revoke_sessions.description).toContain('sus 2 sesiones');
  });

  it('sobre uno mismo: solo el enlace; sesiones, rol y suspender bloqueados con motivo', () => {
    const a = byKey(accountActions(ME, user({ id: ME, role: 'admin' })));
    expect(a.password_reset.blocked).toBeNull();
    expect(a.revoke_sessions.blocked).toMatch(/tus propias sesiones/);
    expect(a.role.blocked).toBe('No puedes cambiar tu propio rol.');
    expect(a.suspend.blocked).toBe('No puedes suspender tu propia cuenta.');
  });

  it('otra cuenta admin: no se suspende (quitar el rol primero), lo demás sí', () => {
    const a = byKey(accountActions(ME, user({ role: 'admin' })));
    expect(a.suspend.blocked).toMatch(/Quítale el rol primero/);
    expect(a.role.blocked).toBeNull();
    expect(a.role.button).toBe('Quitar admin');
    expect(a.revoke_sessions.blocked).toBeNull();
  });

  it('cuenta suspendida: Reactivar es la principal; sin enlace ni cambio de rol; no hay Suspender', () => {
    const actions = accountActions(ME, user({ suspended_at: '2026-11-28T14:14:00Z', active_sessions: 0 }));
    expect(actions.map((a) => a.key)).toEqual(['reactivate', 'password_reset', 'revoke_sessions', 'role']);
    const a = byKey(actions);
    expect(a.reactivate.tone).toBe('primary');
    expect(a.password_reset.blocked).toMatch(/Reactívala primero/);
    expect(a.role.blocked).toMatch(/cuenta suspendida/);
    expect(a.revoke_sessions.blocked).toBe('No tiene sesiones abiertas.');
  });

  it('sin sesiones abiertas no se ofrece cerrarlas', () => {
    expect(byKey(accountActions(ME, user({ active_sessions: 0 }))).revoke_sessions.blocked).toBe(
      'No tiene sesiones abiertas.',
    );
  });
});

describe('parámetros de la URL', () => {
  it('usuarios: valores por defecto y valores inválidos ignorados', () => {
    expect(parseUsersParams(new URLSearchParams(''))).toEqual({
      q: '',
      status: 'all',
      role: undefined,
      sort: 'created_at',
      order: 'desc',
      page: 1,
    });
    const p = parseUsersParams(new URLSearchParams('status=nope&role=root&sort=x&order=up&page=-3'));
    expect(p).toMatchObject({ status: 'all', role: undefined, sort: 'created_at', order: 'desc', page: 1 });
  });

  it('usuarios: el correo ordena ascendente por defecto y la consulta omite «todos»', () => {
    const p = parseUsersParams(new URLSearchParams('q=%20ana%20&status=suspended&role=admin&sort=email&page=3'));
    expect(p.order).toBe('asc');
    expect(usersQuery(p)).toEqual({
      q: 'ana',
      status: 'suspended',
      role: 'admin',
      sort: 'email',
      order: 'asc',
      page: 3,
      page_size: 25,
    });
    expect(usersQuery(parseUsersParams(new URLSearchParams())).status).toBeUndefined();
  });

  it('la búsqueda se corta a 100 caracteres (límite de la API)', () => {
    expect(parseUsersParams(new URLSearchParams(`q=${'a'.repeat(150)}`)).q).toHaveLength(100);
  });

  it('auditoría: solo acciones conocidas y uuids válidos', () => {
    const ok = parseAuditParams(new URLSearchParams(`action=suspend&target=${OTHER}&actor=${ME}&page=2`));
    expect(auditQuery(ok)).toEqual({ action: 'suspend', target_user_id: OTHER, actor_id: ME, page: 2, page_size: 25 });
    const bad = parseAuditParams(new URLSearchParams('action=delete&target=123&actor=x'));
    expect(bad).toEqual({ action: undefined, target: undefined, actor: undefined, page: 1 });
  });

  it('página y número de páginas', () => {
    expect(parsePage('4')).toBe(4);
    expect(parsePage('1.5')).toBe(1);
    expect(parsePage(null)).toBe(1);
    expect(pageCount(0)).toBe(1);
    expect(pageCount(128)).toBe(6);
  });

  it('orden por cabecera: la misma columna alterna; otra empieza por su orden natural', () => {
    expect(nextSort({ sort: 'created_at', order: 'desc' }, 'created_at')).toEqual({ sort: 'created_at', order: 'asc' });
    expect(nextSort({ sort: 'created_at', order: 'asc' }, 'email')).toEqual({ sort: 'email', order: 'asc' });
    expect(nextSort({ sort: 'email', order: 'asc' }, 'last_seen_at')).toEqual({ sort: 'last_seen_at', order: 'desc' });
  });
});

describe('signupChart', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: addDays('2026-11-10', i),
    count: [1, 4, 6, 11, 16, 19, 22, 26].includes(i) ? (i === 11 ? 3 : 1) : 0,
  }));

  it('suma las altas, marca hoy y pone etiquetas semanales sin montar «Hoy»', () => {
    const chart = signupChart(days);
    expect(chart.total).toBe(10);
    expect(chart.ticks).toEqual([0, 2, 4]);
    expect(chart.bars).toHaveLength(30);
    expect(chart.bars[29]).toMatchObject({ isToday: true, label: 'Hoy' });
    expect(chart.bars.filter((b) => b.label && !b.isToday).map((b) => b.date)).toEqual([
      days[0].date,
      days[7].date,
      days[14].date,
      days[21].date,
    ]);
    expect(chart.bars[11].ratio).toBe(0.75);
  });

  it('sin altas: eje mínimo de 0 a 2 y barras a cero', () => {
    const chart = signupChart(days.map((d) => ({ ...d, count: 0 })));
    expect(chart.ticks).toEqual([0, 1, 2]);
    expect(chart.bars.every((b) => b.ratio === 0)).toBe(true);
  });

  it('tope redondo para máximos grandes', () => {
    expect(signupChart([{ date: '2026-12-09', count: 7 }]).ticks).toEqual([0, 5, 10]);
    expect(signupChart([{ date: '2026-12-09', count: 23 }]).ticks).toEqual([0, 20, 40]);
  });
});

describe('textos', () => {
  const now = new Date('2026-12-09T20:00:00Z'); // 15:00 en Bogotá

  it('actividad relativa en la zona de quien mira', () => {
    expect(relativeTime('2026-12-09T19:59:40Z', TZ, now)).toBe('Hace un momento');
    expect(relativeTime('2026-12-09T19:40:00Z', TZ, now)).toBe('Hace 20 min');
    expect(relativeTime('2026-12-09T17:00:00Z', TZ, now)).toBe('Hace 3 h');
    expect(relativeTime('2026-12-08T14:00:00Z', TZ, now)).toBe('Ayer');
    expect(relativeTime('2026-11-27T14:00:00Z', TZ, now)).toBe('Hace 12 días');
    expect(relativeTime('2026-10-01T14:00:00Z', TZ, now)).toBe('01/10/2026');
  });

  it('cifras y horas', () => {
    expect(formatCount(9364)).toBe('9.364');
    expect(formatHoursTotal(4811.6)).toBe('4.812 h');
    expect(formatHours(312.5)).toBe('312 h 30 min');
    expect(formatHours(0)).toBe('0 h');
    expect(percentOf(46, 128)).toBe('36 %');
    expect(percentOf(1, 0)).toBeNull();
  });

  it('user agent → navegador y sistema', () => {
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toEqual({ label: 'Chrome en Windows', mobile: false });
    expect(
      describeUserAgent(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toEqual({ label: 'Safari en iPhone', mobile: true });
    expect(describeUserAgent(null).label).toBe('Dispositivo desconocido');
    expect(describeUserAgent('curl/8.5').label).toBe('Navegador desconocido');
  });

  it('detalle de la bitácora solo con lo que trae `details`', () => {
    const e = (action: string, details: Record<string, unknown>): Pick<AuditEntry, 'action' | 'details'> => ({
      action,
      details,
    });
    expect(auditDetail(e('suspend', { reason: 'Spam', sessions_revoked: 2 }))).toBe('Motivo: «Spam»');
    expect(auditDetail(e('suspend', { reason: 'Spam', sessions_revoked: 2 }), true)).toBe(
      'Motivo: «Spam» · 2 sesiones cerradas',
    );
    expect(auditDetail(e('revoke_sessions', { sessions_revoked: 1 }))).toBe('1 sesión cerrada');
    expect(auditDetail(e('password_reset', {}))).toBe('Correo enviado');
    expect(auditDetail(e('role_change', { from: 'user', to: 'admin' }))).toBe('Usuario → Admin');
    expect(auditDetail(e('reactivate', {}))).toBeNull();
  });

  it('resumen de uso de la tarjeta móvil', () => {
    expect(usageSummary(user())).toBe('3 empresas · 18 tareas · 246 registros · 312 h 30 min');
    expect(usageSummary(user({ companies_count: 1, tasks_count: 1, time_entries_count: 1, hours_tracked: 1 }))).toBe(
      '1 empresa · 1 tarea · 1 registro · 1 h',
    );
    expect(usageSummary(user({ companies_count: 0, time_entries_count: 0 }))).toBe('Sin empresas ni registros todavía');
  });

  it('motivo de suspensión: 3–500 caracteres tras recortar', () => {
    expect(reasonError('  ok ')).toBe('Escribe al menos 3 caracteres.');
    expect(reasonError('Spam')).toBeNull();
    expect(reasonError('x'.repeat(501))).toBe('Usa como máximo 500 caracteres.');
  });
});
