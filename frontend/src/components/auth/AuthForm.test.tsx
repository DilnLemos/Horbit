import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AuthForm, { safeNext, TERMS_REQUIRED } from './AuthForm';

describe('safeNext', () => {
  it('solo permite rutas internas de la app', () => {
    expect(safeNext('/app/calendar?view=week')).toBe('/app/calendar?view=week');
    expect(safeNext('https://malicioso.example')).toBe('/app/dashboard');
    expect(safeNext('//malicioso.example/app')).toBe('/app/dashboard');
    expect(safeNext('/app\\..\\x')).toBe('/app/dashboard');
    expect(safeNext(null)).toBe('/app/dashboard');
  });

  it('no acepta rutas que solo empiezan como /app ni que salen de ella', () => {
    expect(safeNext('/app')).toBe('/app');
    expect(safeNext('/app?x=1')).toBe('/app?x=1');
    expect(safeNext('/application')).toBe('/app/dashboard');
    expect(safeNext('/appx')).toBe('/app/dashboard');
    expect(safeNext('/app/../..')).toBe('/app/dashboard');
    expect(safeNext('/app/../login')).toBe('/app/dashboard');
  });
});

describe('AuthForm', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('valida en el cliente y enlaza cada error con su campo', async () => {
    render(<AuthForm mode="register" />);
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    const email = screen.getByLabelText('Correo');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Escribe un correo válido.');
    expect(screen.getByLabelText('Nombre completo')).toHaveFocus();
  });

  async function fillRegister() {
    await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana Pérez');
    await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto-123');
  }

  it('exige aceptar la política y los términos antes de registrar', async () => {
    render(<AuthForm mode="register" />);
    await fillRegister();
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    const box = screen.getByRole('checkbox', { name: /Acepto la Política/ });
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription(TERMS_REQUIRED);
    expect(box).toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Política de tratamiento de datos' })).toHaveAttribute(
      'href',
      '/privacidad',
    );
    expect(screen.getByRole('link', { name: 'Términos de uso' })).toHaveAttribute('href', '/terminos');
  });

  it('envía accept_terms: true cuando se acepta', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('{}', { status: 201, headers: { 'content-type': 'application/json' } }),
    );
    render(<AuthForm mode="register" />);
    await fillRegister();
    await userEvent.click(screen.getByRole('checkbox', { name: /Acepto la Política/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(fetch).toHaveBeenCalledTimes(1);
    const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
    expect(JSON.parse(init.body as string)).toMatchObject({ email: 'ana@example.com', accept_terms: true });
  });

  it('muestra en la casilla el error 422 del servidor sobre accept_terms', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'validation_error',
            message: 'Datos inválidos',
            details: [{ field: 'accept_terms', message: 'Debes aceptar los términos.' }],
          },
        }),
        { status: 422, headers: { 'content-type': 'application/json' } },
      ),
    );
    render(<AuthForm mode="register" />);
    await fillRegister();
    await userEvent.click(screen.getByRole('checkbox', { name: /Acepto la Política/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    expect(await screen.findByText('Debes aceptar los términos.')).toBeInTheDocument();
  });

  it('pide un enlace nuevo si falta el token de restablecimiento', () => {
    render(<AuthForm mode="reset" />);
    expect(screen.getByRole('alert')).toHaveTextContent('El enlace no es válido');
  });
});
