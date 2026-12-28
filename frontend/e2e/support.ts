import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type APIRequestContext } from '@playwright/test';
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

export async function registerUser(api: APIRequestContext, fullName = 'Ana Prueba'): Promise<TestUser> {
  const email = `e2e-${randomUUID()}@example.com`;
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
  data: { name?: string; rate?: string; currency?: 'COP' | 'USD' | 'EUR' } = {},
): Promise<{ id: string; name: string }> {
  return post(api, '/companies', {
    name: data.name ?? `Empresa ${randomUUID().slice(0, 8)}`,
    default_hourly_rate: data.rate ?? '90000',
    currency: data.currency ?? 'COP',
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
