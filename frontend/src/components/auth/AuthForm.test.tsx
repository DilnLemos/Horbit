import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AuthForm, { safeNext } from './AuthForm';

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

  it('pide un enlace nuevo si falta el token de restablecimiento', () => {
    render(<AuthForm mode="reset" />);
    expect(screen.getByRole('alert')).toHaveTextContent('El enlace no es válido');
  });
});
