import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type APIRequestContext } from '@playwright/test';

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
  await post(api, '/auth/register', { email, password: PASSWORD, full_name: fullName, accept_terms: true });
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
): Promise<{ id: string; title: string }> {
  return post(api, '/tasks', { company_id: companyId, title, status: 'in_progress' });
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
