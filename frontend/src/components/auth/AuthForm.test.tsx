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

const STRONG = 'Secreto-123';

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
    await userEvent.type(screen.getByLabelText('Contraseña'), STRONG);
    await userEvent.type(screen.getByLabelText('Repite la contraseña'), STRONG);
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

  describe('contraseña', () => {
    const rule = (name: RegExp) => screen.getByText(name).closest('li')!;

    it('la lista de requisitos refleja las reglas mientras se teclea', async () => {
      render(<AuthForm mode="register" />);
      const password = screen.getByLabelText('Contraseña');
      expect(password).toHaveAccessibleDescription(/Al menos 8 caracteres: pendiente/);
      expect(rule(/Una letra mayúscula/)).toHaveAttribute('data-met', 'false');
      await userEvent.type(password, 'abc');
      expect(rule(/Una letra minúscula/)).toHaveAttribute('data-met', 'true');
      expect(rule(/Una letra minúscula/)).toHaveTextContent('cumplido');
      expect(rule(/Una letra mayúscula/)).toHaveAttribute('data-met', 'false');
      await userEvent.type(password, 'DEF1!xyz');
      for (const name of [/Al menos 8/, /mayúscula/, /minúscula/, /Un número/, /Un símbolo/])
        expect(rule(name)).toHaveAttribute('data-met', 'true');
    });

    it('no envía si faltan requisitos y dice cuáles', async () => {
      render(<AuthForm mode="register" />);
      await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana');
      await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
      await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto123');
      await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'secreto123');
      await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
      expect(screen.getByLabelText('Contraseña')).toHaveAccessibleDescription(/Te falta: una mayúscula y un símbolo\./);
      expect(screen.getByLabelText('Contraseña')).toHaveFocus();
      expect(fetch).not.toHaveBeenCalled();
    });

    it('bloquea si la confirmación no coincide y lo avisa al salir del campo', async () => {
      render(<AuthForm mode="register" />);
      const confirm = screen.getByLabelText('Repite la contraseña');
      await userEvent.type(screen.getByLabelText('Contraseña'), STRONG);
      await userEvent.type(confirm, 'Otra-clave-1');
      expect(confirm).toHaveAttribute('aria-invalid', 'false');
      await userEvent.tab(); // pasa al botón de mostrar: el campo pierde el foco
      expect(confirm).toHaveAccessibleDescription('Las contraseñas no coinciden.');
      await userEvent.clear(confirm);
      await userEvent.type(confirm, STRONG);
      expect(confirm).toHaveAttribute('aria-invalid', 'false');
      await userEvent.clear(confirm);
      await userEvent.type(confirm, 'Otra-clave-1');
      await userEvent.type(screen.getByLabelText('Nombre completo'), 'Ana');
      await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
      await userEvent.click(screen.getByRole('checkbox', { name: /Acepto la Política/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
      expect(confirm).toHaveAccessibleDescription('Las contraseñas no coinciden.');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('no envía confirm_password a la API', async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response('{}', { status: 201, headers: { 'content-type': 'application/json' } }),
      );
      render(<AuthForm mode="register" />);
      await fillRegister();
      await userEvent.click(screen.getByRole('checkbox', { name: /Acepto la Política/ }));
      await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
      const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit;
      const body = JSON.parse(init.body as string);
      expect(body).toMatchObject({ password: STRONG });
      expect(body).not.toHaveProperty('confirm_password');
    });

    it('el botón alterna el tipo del campo y su nombre accesible', async () => {
      render(<AuthForm mode="login" />);
      const password = screen.getByLabelText('Contraseña');
      expect(password).toHaveAttribute('type', 'password');
      const toggle = screen.getByRole('button', { name: 'Mostrar contraseña' });
      expect(toggle).toHaveAttribute('aria-controls', password.id);
      await userEvent.click(toggle);
      expect(password).toHaveAttribute('type', 'text');
      expect(toggle).toHaveAccessibleName('Ocultar contraseña');
      await userEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
      expect(password).toHaveAttribute('type', 'password');
    });

    it('el inicio de sesión no muestra requisitos ni valida reglas', async () => {
      vi.mocked(fetch).mockResolvedValue(
        new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
      );
      render(<AuthForm mode="login" />);
      expect(screen.queryByText(/Una letra mayúscula/)).not.toBeInTheDocument();
      await userEvent.type(screen.getByLabelText('Correo'), 'ana@example.com');
      await userEvent.type(screen.getByLabelText('Contraseña'), 'antigua');
      await userEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });
});
