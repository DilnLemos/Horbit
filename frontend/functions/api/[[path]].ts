// Pages Function: proxy de /api/* hacia el backend (Render). El navegador ve un solo origen
// (cookie de sesión SameSite=Lax, comprobación de Origin contra ALLOWED_ORIGINS).
// Variables en Cloudflare Pages: BACKEND_ORIGIN (p. ej. https://horbit-api.onrender.com) y
// PROXY_SECRET (cifrada; el mismo valor que en Render). Guía: docs/deployment.md, sección 0.
//
// Tipos mínimos locales para no depender de @cloudflare/workers-types.

interface Env {
  BACKEND_ORIGIN?: string;
  PROXY_SECRET?: string;
}

interface Context {
  request: Request;
  env: Env;
}

// Cabeceras de salto (RFC 9110) y `host`: no se reenvían.
const HOP_BY_HOP = [
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
];

function errorResponse(status: number, code: string, message: string): Response {
  // Mismo formato que el backend (app/core/errors.py).
  return new Response(JSON.stringify({ error: { code, message, details: [] } }), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function backendBase(env: Env): URL | null {
  if (!env.BACKEND_ORIGIN || !env.PROXY_SECRET || env.PROXY_SECRET.length < 32) return null;
  try {
    const url = new URL(env.BACKEND_ORIGIN);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

export const onRequest = async ({ request, env }: Context): Promise<Response> => {
  const base = backendBase(env);
  if (!base || !env.PROXY_SECRET) {
    // Falla cerrado y sin detalle: no revela qué variable falta.
    return errorResponse(500, 'internal_error', 'Ocurrió un error inesperado. Inténtalo de nuevo.');
  }

  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, base);

  const headers = new Headers(request.headers);
  for (const name of HOP_BY_HOP) headers.delete(name);
  // El cliente no puede fijar cabeceras internas: se borran todas las x-horbit-* y se reponen.
  for (const name of [...headers.keys()]) {
    if (name.toLowerCase().startsWith('x-horbit-')) headers.delete(name);
  }
  headers.set('x-horbit-proxy-secret', env.PROXY_SECRET);
  const clientIp = request.headers.get('cf-connecting-ip');
  if (clientIp) headers.set('x-horbit-client-ip', clientIp);

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (hasBody && request.body) {
    init.body = request.body; // en streaming, sin cargarlo en memoria
    init.duplex = 'half';
  }

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), init);
  } catch {
    return errorResponse(502, 'bad_gateway', 'No pudimos conectar con el servidor. Inténtalo de nuevo en un momento.');
  }
  // Respuesta tal cual (incluidos varios Set-Cookie y redirecciones sin seguir).
  return new Response(upstream.body, upstream);
};
