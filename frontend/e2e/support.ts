import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type APIRequestContext, type Locator } from '@playwright/test';
import resetLimiters from './global-setup';

/**
 * Preparación de datos por la API real. Cada prueba crea su propio usuario, así que las pruebas
 * son independientes y pueden correr en paralelo sobre la misma base de datos.
 *
 * Con `page.request` la cookie de sesión queda en el contexto del navegador: la página ya entra
 * con la sesión iniciada. Con el fixture `request` (contexto aparte) el navegador sigue sin sesión.
 */
export const PASSWORD = 'Horbit-e2e-2026';

export interface TestUser {
  email: string;
  fullName: string;
}

async function post<T>(api: APIRequestContext, path: string, data: unknown): Promise<T> {
  const response = await api.post(`/api/v1${path}`, { data });
  expect(response.ok(), `${path} → ${response.status()} ${await response.text()}`).toBeTruthy();
  return (await response.json()) as T;
}

export async function registerUser(
  api: APIRequestContext,
  fullName = 'Ana Prueba',
  email = `e2e-${randomUUID()}@example.com`,
): Promise<TestUser> {
  const data = { email, password: PASSWORD, full_name: fullName, accept_terms: true };
  // La suite entera registra más cuentas que las permitidas por hora e IP: se vacía el limitador y se reintenta.
  let response = await api.post('/api/v1/auth/register', { data });
  if (response.status() === 429) {
    resetLimiters();
    response = await api.post('/api/v1/auth/register', { data });
  }
  expect(response.ok(), `/auth/register → ${response.status()} ${await response.text()}`).toBeTruthy();
  return { email, fullName };
}

export async function createCompany(
  api: APIRequestContext,
  data: { name?: string; rate?: string; currency?: 'COP' | 'USD' | 'EUR'; color?: string } = {},
): Promise<{ id: string; name: string }> {
  return post(api, '/companies', {
    name: data.name ?? `Empresa ${randomUUID().slice(0, 8)}`,
    default_hourly_rate: data.rate ?? '90000',
    currency: data.currency ?? 'COP',
    color: data.color,
  });
}

export async function createTask(
  api: APIRequestContext,
  companyId: string,
  title = `Actividad ${randomUUID().slice(0, 8)}`,
  extra: { status?: string; priority?: 'high' | 'medium' | 'low' } = {},
): Promise<{ id: string; title: string }> {
  return post(api, '/tasks', { company_id: companyId, title, status: 'in_progress', ...extra });
}

export async function createEntry(
  api: APIRequestContext,
  taskId: string,
  startedAt: string,
  endedAt: string,
): Promise<{ id: string }> {
  return post(api, '/time-entries', { task_id: taskId, started_at: startedAt, ended_at: endedAt });
}

export async function createPlanned(
  api: APIRequestContext,
  data: { title: string; startsAt: string; endsAt: string; companyId?: string },
): Promise<{ id: string }> {
  return post(api, '/planned-events', {
    title: data.title,
    starts_at: data.startsAt,
    ends_at: data.endsAt,
    company_id: data.companyId ?? null,
  });
}

/**
 * Cronómetro en marcha que empezó hace `elapsedSeconds`: se inicia por la API y se corrige el inicio,
 * como haría la persona. Con el umbral por defecto (7200 s), lo que falte vence con la web abierta.
 */
export async function startTimerSince(api: APIRequestContext, taskId: string, elapsedSeconds: number): Promise<void> {
  const entry = await post<{ id: string }>(api, '/timer/start', { task_id: taskId });
  const response = await api.patch(`/api/v1/time-entries/${entry.id}`, {
    data: { started_at: new Date(Date.now() - elapsedSeconds * 1000).toISOString() },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
}

/** Hora de pared en Bogotá (UTC-5 todo el año) como instante ISO. */
export function bogota(date: string, time: string): string {
  return `${date}T${time}:00-05:00`;
}

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Nombra administrador a un usuario con la CLI del backend (`python -m app.cli grant-admin`), la
 * misma vía que en producción. Usa el entorno del backend que arranca Playwright: la base de datos
 * de las pruebas (en CI, DATABASE_URL del job e2e; en local, backend/.env).
 */
export function grantAdmin(email: string): void {
  execFileSync('uv', ['run', '--directory', '../backend', 'python', '-m', 'app.cli', 'grant-admin', email], {
    cwd: frontendDir,
    stdio: 'pipe',
  });
}

/** Texto de un PDF descargado, extraído con `pypdf` (dependencia de desarrollo del backend). */
export function pdfText(file: string): string {
  const script = [
    'import sys',
    'from pypdf import PdfReader',
    'print("\\n".join(page.extract_text() for page in PdfReader(sys.argv[1]).pages))',
  ].join('\n');
  return execFileSync('uv', ['run', '--directory', '../backend', 'python', '-c', script, file], {
    cwd: frontendDir,
    stdio: 'pipe',
  }).toString();
}

/**
 * Emite un enlace de verificación del correo con el servicio del backend (`uv run python -c`), la
 * misma vía que `grantAdmin`: el E2E no lee el correo (el contenido lo cubre pytest). Invalida los
 * enlaces anteriores y devuelve la ruta relativa `/verify-email?token=…`.
 */
export function verificationLink(email: string): string {
  const script = [
    'from sqlalchemy import select',
    'from app.core.db import SessionLocal',
    'from app.modules.auth.service import issue_email_verification',
    'from app.modules.users.models import User',
    'db = SessionLocal()',
    `user = db.scalars(select(User).where(User.email == ${JSON.stringify(email.toLowerCase())})).one()`,
    'link = issue_email_verification(db, user)',
    'db.commit()',
    'print(link)',
  ].join('\n');
  const out = execFileSync('uv', ['run', '--directory', '../backend', 'python', '-c', script], {
    cwd: frontendDir,
    stdio: 'pipe',
  })
    .toString()
    .trim()
    .split('\n')
    .pop() as string;
  return new URL(out).pathname + new URL(out).search;
}

export async function setPreferences(api: APIRequestContext, data: Record<string, unknown>): Promise<void> {
  const response = await api.patch('/api/v1/me', { data });
  expect(response.ok(), await response.text()).toBeTruthy();
}

/** Abre el desplegable propio (si no está ya abierto) y elige la opción. */
export async function pick(control: Locator, option: string | RegExp): Promise<void> {
  if ((await control.getAttribute('aria-expanded')) !== 'true') await control.click();
  await control.page().getByRole('option', { name: option }).click();
}

/** Empresa y después actividad (obligatoria: al elegir la empresa su lista se abre sola). */
export async function pickActivity(scope: Locator, company: string, title: string): Promise<void> {
  await pick(scope.getByRole('combobox', { name: /^Empresa/ }), company);
  const activity = scope.getByRole('combobox', { name: /^Actividad/ });
  await expect(activity).toHaveAttribute('aria-expanded', 'true');
  await pick(activity, title);
}

const MONTHS = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const HEADER = new RegExp(`^(${MONTHS.join('|')}) (de )?\\d{4}`, 'i');

/** Nombre accesible del día en el calendario propio: «… 9 de diciembre de 2026». */
export function dayName(date: string): RegExp {
  const [y, m, d] = date.split('-').map(Number);
  return new RegExp(`(^|\\s)${d} de ${MONTHS[m - 1]} de ${y}`, 'i');
}

/** Abre el calendario del campo, va al mes de `date` (AAAA-MM-DD) y elige el día. */
export async function pickDate(control: Locator, date: string): Promise<void> {
  const page = control.page();
  await control.click();
  const header = page.getByRole('button', { name: HEADER });
  const [month, year] = (await header.innerText()).toLowerCase().split(/\s+(?:de\s+)?(?=\d)/);
  const [y, m] = date.split('-').map(Number);
  const delta = (y - Number(year)) * 12 + (m - 1 - MONTHS.indexOf(month.trim()));
  const arrow = page.getByRole('button', { name: delta > 0 ? 'Mes siguiente' : 'Mes anterior' }).last();
  for (let i = 0; i < Math.abs(delta); i++) await arrow.click();
  await page.getByRole('button', { name: dayName(date) }).click();
}
