/** Cliente HTTP de la API: mismo origen (`/api/v1`), cookie de sesión y errores tipados. */

export const API_BASE = '/api/v1';

export interface ErrorDetail {
  field?: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Mensaje de un campo concreto (p. ej. `ended_at`), si el backend lo señaló. */
  fieldMessage(field: string): string | undefined {
    return this.details.find((d) => d.field === field)?.message;
  }
}

export const UNAUTHORIZED_EVENT = 'horbit:unauthorized';

let ended = false;

/**
 * La sesión terminó a propósito (cuenta eliminada) y la página ya navega a otra parte: un 401
 * tardío de una consulta en curso no debe redirigir al login.
 */
export function endSession(): void {
  ended = true;
}

export function sessionEnded(): boolean {
  return ended;
}

type Query = Record<string, string | number | boolean | null | undefined | string[]>;

export function buildQuery(query?: Query): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else params.append(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  /** No notificar 401 globalmente (login, comprobación de sesión). */
  quietUnauthorized?: boolean;
  signal?: AbortSignal;
}

async function send(path: string, options: RequestOptions, accept: string): Promise<Response> {
  const { method = 'GET', body, query, signal } = options;
  try {
    return await fetch(`${API_BASE}${path}${buildQuery(query)}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? { Accept: accept } : { Accept: accept, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'network_error', 'No pudimos conectar con el servidor. Revisa tu conexión.');
  }
}

async function fail(response: Response, quietUnauthorized = false): Promise<never> {
  const data: unknown = await response.json().catch(() => null);
  const err = (data as { error?: { code?: string; message?: string; details?: ErrorDetail[] } } | null)?.error;
  const apiError = new ApiError(
    response.status,
    err?.code ?? 'unknown_error',
    err?.message ?? 'Ocurrió un error inesperado. Inténtalo de nuevo.',
    err?.details ?? [],
  );
  if (response.status === 401 && !quietUnauthorized && !ended && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }
  throw apiError;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options, 'application/json');
  if (response.status === 204) return undefined as T;
  if (!response.ok) return fail(response, options.quietUnauthorized);
  return (await response.json().catch(() => null)) as T;
}

/** Descarga un archivo (p. ej. la cuenta de cobro en PDF) con los mismos errores tipados que `api`. */
export async function apiFile(
  path: string,
  options: RequestOptions = {},
): Promise<{ blob: Blob; filename: string | null }> {
  const response = await send(path, options, '*/*');
  if (!response.ok) return fail(response, options.quietUnauthorized);
  const disposition = response.headers.get('Content-Disposition') ?? '';
  return { blob: await response.blob(), filename: /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? null };
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'Ocurrió un error inesperado. Inténtalo de nuevo.';
}
