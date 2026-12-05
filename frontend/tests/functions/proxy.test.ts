// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/api/[[path]]';

const SECRET = 's'.repeat(40);
const env = { BACKEND_ORIGIN: 'https://horbit-api.onrender.com', PROXY_SECRET: SECRET };

type Call = [string, RequestInit & { headers: Headers }];
const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const call = (): Call => fetchMock.mock.calls[0] as Call;

describe('proxy /api', () => {
  it('reenvía método, ruta y query al backend', async () => {
    const req = new Request('https://horbit.pages.dev/api/v1/entries?from=2026-01-01&x=a%20b');
    const res = await onRequest({ request: req, env });
    expect(res.status).toBe(200);
    const [url, init] = call();
    expect(url).toBe('https://horbit-api.onrender.com/api/v1/entries?from=2026-01-01&x=a%20b');
    expect(init.method).toBe('GET');
    expect(init.redirect).toBe('manual');
    expect(init.body).toBeUndefined();
  });

  it('inyecta el secreto y la IP, y descarta x-horbit-* del cliente', async () => {
    const req = new Request('https://horbit.pages.dev/api/live', {
      headers: {
        'x-horbit-proxy-secret': 'falso',
        'X-Horbit-Client-IP': '6.6.6.6',
        'x-horbit-otro': '1',
        'cf-connecting-ip': '203.0.113.7',
        'x-forwarded-for': '1.2.3.4',
        cookie: 'horbit_session=abc',
        origin: 'https://horbit.pages.dev',
      },
    });
    await onRequest({ request: req, env });
    const h = call()[1].headers;
    expect(h.get('x-horbit-proxy-secret')).toBe(SECRET);
    expect(h.get('x-horbit-client-ip')).toBe('203.0.113.7');
    expect(h.get('x-horbit-otro')).toBeNull();
    expect(h.get('cookie')).toBe('horbit_session=abc');
    expect(h.get('origin')).toBe('https://horbit.pages.dev');
  });

  it('no envía la IP si Cloudflare no la aporta, ni siquiera la del cliente', async () => {
    const req = new Request('https://horbit.pages.dev/api/live', {
      headers: { 'x-horbit-client-ip': '6.6.6.6' },
    });
    await onRequest({ request: req, env });
    expect(call()[1].headers.get('x-horbit-client-ip')).toBeNull();
  });

  it('quita host y cabeceras de salto', async () => {
    const req = new Request('https://horbit.pages.dev/api/live', {
      headers: { connection: 'keep-alive', te: 'trailers', 'proxy-authorization': 'x' },
    });
    await onRequest({ request: req, env });
    const h = call()[1].headers;
    for (const n of ['host', 'connection', 'te', 'proxy-authorization']) {
      expect(h.get(n)).toBeNull();
    }
  });

  it('reenvía el cuerpo en métodos de escritura', async () => {
    const req = new Request('https://horbit.pages.dev/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.co' }),
    });
    await onRequest({ request: req, env });
    const [, init] = call();
    expect(init.method).toBe('POST');
    expect(init.body).toBeTruthy();
    expect(await new Response(init.body as ReadableStream).text()).toBe('{"email":"a@b.co"}');
  });

  it('devuelve la respuesta del backend sin cambios, con todos los Set-Cookie', async () => {
    const upstream = new Response('{"a":1}', {
      status: 201,
      headers: { 'content-type': 'application/json' },
    });
    upstream.headers.append('set-cookie', 'horbit_session=t; HttpOnly; Secure; SameSite=Lax; Path=/');
    upstream.headers.append('set-cookie', 'otra=1; Path=/');
    fetchMock.mockResolvedValue(upstream);
    const res = await onRequest({
      request: new Request('https://horbit.pages.dev/api/v1/auth/login', { method: 'POST', body: '{}' }),
      env,
    });
    expect(res.status).toBe(201);
    expect(res.headers.getSetCookie()).toEqual([
      'horbit_session=t; HttpOnly; Secure; SameSite=Lax; Path=/',
      'otra=1; Path=/',
    ]);
    expect(await res.json()).toEqual({ a: 1 });
  });

  it('no sigue redirecciones del backend', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302, headers: { location: '/x' } }));
    const res = await onRequest({ request: new Request('https://horbit.pages.dev/api/x'), env });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/x');
  });

  it('responde 502 en el formato de errores del backend si no hay red', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const res = await onRequest({ request: new Request('https://horbit.pages.dev/api/live'), env });
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error.code).toBe('bad_gateway');
    expect(body.error.details).toEqual([]);
    expect(body.error.message).toMatch(/servidor/);
  });

  it.each([
    ['sin BACKEND_ORIGIN', { PROXY_SECRET: SECRET }],
    ['sin PROXY_SECRET', { BACKEND_ORIGIN: env.BACKEND_ORIGIN }],
    ['PROXY_SECRET corto', { BACKEND_ORIGIN: env.BACKEND_ORIGIN, PROXY_SECRET: 'corto' }],
    ['BACKEND_ORIGIN inválido', { BACKEND_ORIGIN: 'no es url', PROXY_SECRET: SECRET }],
  ])('falla cerrado con 500 y sin detalle: %s', async (_n, badEnv) => {
    const res = await onRequest({ request: new Request('https://horbit.pages.dev/api/live'), env: badEnv });
    expect(res.status).toBe(500);
    expect(fetchMock).not.toHaveBeenCalled();
    const text = await res.text();
    expect(text).not.toMatch(/BACKEND_ORIGIN|PROXY_SECRET|onrender/);
  });
});
